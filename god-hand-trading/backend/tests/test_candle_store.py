"""Focused tests for unified CandleStore (MinIO Parquet + NeonDB)."""

import unittest
from datetime import datetime

from app.core.database import init_db_pool
from app.services.candle_store import (
    CandleArchiveError,
    CandleStore,
    archive_object_path,
    iter_months,
)


class TestCandleStore(unittest.TestCase):
    def test_iter_months_cross_year_and_boundaries(self):
        self.assertEqual(
            iter_months(datetime(2026, 11, 28), datetime(2026, 12, 3)),
            [(2026, 11), (2026, 12)],
        )
        self.assertEqual(
            iter_months(datetime(2026, 12, 15), datetime(2027, 2, 1)),
            [(2026, 12), (2027, 1)],
        )
        self.assertEqual(iter_months(datetime(2026, 12, 1), datetime(2026, 12, 1)), [])
        self.assertEqual(
            archive_object_path("marketdata", "m1", 2026, 11),
            "marketdata/candles/symbol=XAUUSD/timeframe=M1/year=2026/month=11/candles.parquet",
        )

    def test_minio_down_active_month_still_served_and_history_raises(self):
        init_db_pool()

        class BrokenS3:
            def get_file_info(self, *_args, **_kwargs):
                raise OSError("Connection refused")

        store = CandleStore(
            s3_factory=lambda: BrokenS3(),
            now_fn=lambda: datetime(2026, 12, 5, 1, 0, 0),
        )

        # Active month (Dec 2026) must succeed without touching MinIO
        dec_rows = store.fetch_candles("M1", datetime(2026, 12, 1), datetime(2026, 12, 3))
        self.assertGreater(len(dec_rows), 0)
        self.assertTrue(all(r["time"] >= datetime(2026, 12, 1) for r in dec_rows))

        # Closed month (Nov 2026) must raise explicit CandleArchiveError when MinIO is down
        with self.assertRaises(CandleArchiveError):
            store.fetch_candles("M1", datetime(2026, 11, 28), datetime(2026, 12, 3))

    def test_live_parity_cross_month_nov_dec_2026(self):
        """Verify hybrid MinIO (Nov 2026) + NeonDB (Dec 2026) matches Neon-only baseline 100%."""
        init_db_pool()

        hybrid_store = CandleStore(now_fn=lambda: datetime(2026, 12, 5, 1, 0, 0))
        if not hybrid_store.minio_configured:
            self.skipTest("MinIO not configured in backend/.env")

        start = datetime(2026, 11, 28, 0, 0, 0)
        end_excl = datetime(2026, 12, 3, 0, 0, 0)

        hybrid_rows = hybrid_store.fetch_candles("M1", start, end_excl)
        neon_rows = hybrid_store._read_neon_range("M1", start, end_excl)

        self.assertEqual(len(hybrid_rows), 3960)
        self.assertEqual(hybrid_rows, neon_rows)

    def test_late_csv_correction_merges_into_archive_and_fails_loudly_when_minio_down(self):
        import tempfile
        from pathlib import Path
        import pyarrow as pa
        import pyarrow.parquet as pq
        from pyarrow import fs as pafs

        with tempfile.TemporaryDirectory() as tmpdir:
            local_fs = pafs.LocalFileSystem()
            bucket_root = Path(tmpdir) / "marketdata"
            store = CandleStore(
                s3_factory=lambda: local_fs,
                bucket=str(bucket_root).replace("\\", "/"),
                now_fn=lambda: datetime(2026, 12, 5, 1, 0, 0),
            )
            # Seed 2 rows in Nov 2026 archive
            initial_path = archive_object_path(store.bucket, "M15", 2026, 11)
            Path(initial_path).parent.mkdir(parents=True, exist_ok=True)
            seed_rows = [
                {"time": datetime(2026, 11, 10, 1, 0), "open": 2600.0, "high": 2605.0, "low": 2599.0, "close": 2602.0, "volume": 100, "spread": 4, "ema200": 2590.0},
                {"time": datetime(2026, 11, 10, 1, 15), "open": 2602.0, "high": 2606.0, "low": 2601.0, "close": 2604.0, "volume": 110, "spread": 4, "ema200": 2590.5},
            ]
            pq.write_table(pa.Table.from_pylist(seed_rows), initial_path, filesystem=local_fs, compression="zstd")

            # Apply late CSV correction: revise 01:15 close + append 01:30
            corrections = [
                {"time": datetime(2026, 11, 10, 1, 15), "open": 2602.0, "high": 2607.0, "low": 2601.0, "close": 2605.5, "volume": 120, "spread": 4, "ema200": 2590.6},
                {"time": datetime(2026, 11, 10, 1, 30), "open": 2605.5, "high": 2608.0, "low": 2604.0, "close": 2607.0, "volume": 95, "spread": 4, "ema200": 2591.0},
            ]
            total = store.upsert_archived_month_rows("M15", 2026, 11, corrections)
            self.assertEqual(total, 3)

            reloaded = store._read_minio_month("M15", 2026, 11)
            self.assertEqual(len(reloaded), 3)
            self.assertEqual(reloaded[1]["close"], 2605.5)
            self.assertEqual(reloaded[2]["close"], 2607.0)
            self.assertFalse(Path(initial_path.replace("/candles.parquet", "/candles.staging.parquet")).exists())

        # Verify broken MinIO raises CandleArchiveError loudly
        class BrokenS3:
            def get_file_info(self, *_args, **_kwargs):
                raise OSError("MinIO offline")

        broken_store = CandleStore(s3_factory=lambda: BrokenS3(), now_fn=lambda: datetime(2026, 12, 5, 1, 0, 0))
        with self.assertRaises(CandleArchiveError):
            broken_store.upsert_archived_month_rows("M15", 2026, 11, corrections)

    def test_archiver_lock_and_idempotent_run_once(self):
        import threading
        import time
        from app.services.candle_archiver import CandleArchiverService, acquire_month_lock

        # 1. Verify per-month lock serializes concurrent workers on same (tf, year, month)
        order = []

        def worker_a():
            with acquire_month_lock("M15", 2026, 11):
                order.append("a_start")
                time.sleep(0.05)
                order.append("a_end")

        def worker_b():
            time.sleep(0.01)
            with acquire_month_lock("M15", 2026, 11):
                order.append("b_start")
                order.append("b_end")

        t1 = threading.Thread(target=worker_a)
        t2 = threading.Thread(target=worker_b)
        t1.start()
        t2.start()
        t1.join()
        t2.join()
        self.assertEqual(order, ["a_start", "a_end", "b_start", "b_end"])

        # 2. Verify run_once() skips already-verified H4 months (idempotent)
        init_db_pool()
        archiver = CandleArchiverService()
        summary = archiver.run_once(before_dt=datetime(2026, 12, 1), timeframes=("H4",))
        self.assertEqual(summary["errors"], 0)
        self.assertEqual(summary["archived"], 0)
        self.assertEqual(summary["skipped"], 95)

    def test_eurusd_minio_only_precision_and_active_month(self):
        import tempfile
        from pathlib import Path
        import pyarrow as pa
        import pyarrow.parquet as pq
        from pyarrow import fs as pafs

        with tempfile.TemporaryDirectory() as tmpdir:
            local_fs = pafs.LocalFileSystem()
            bucket_root = Path(tmpdir) / "marketdata"
            store = CandleStore(
                s3_factory=lambda: local_fs,
                bucket=str(bucket_root).replace("\\", "/"),
                now_fn=lambda: datetime(2026, 12, 5, 1, 0, 0),
            )
            dec_path = archive_object_path(store.bucket, "M15", 2026, 12, "EURUSD")
            Path(dec_path).parent.mkdir(parents=True, exist_ok=True)
            rows = [
                {"time": datetime(2026, 12, 1, 0, 0), "open": 1.08828, "high": 1.08851, "low": 1.08819, "close": 1.08829, "volume": 109, "spread": 27, "ema200": 1.09221},
            ]
            pq.write_table(pa.Table.from_pylist(rows), dec_path, filesystem=local_fs, compression="zstd")

            fetched = store.fetch_candles("M15", datetime(2026, 12, 1), datetime(2026, 12, 2), symbol="EURUSD.sml")
            self.assertEqual(len(fetched), 1)
            self.assertEqual(fetched[0]["open"], 1.08828)
            self.assertEqual(fetched[0]["ema200"], 1.09221)

            latest = store.fetch_latest_candles("M15", 1, symbol="EURUSD")
            self.assertEqual(len(latest), 1)
            self.assertEqual(latest[0]["close"], 1.08829)


if __name__ == "__main__":
    unittest.main()
