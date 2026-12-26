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
        """Verify hybrid MinIO (Nov 2026) + NeonDB (Dec 2026) stitches both sources cleanly."""
        init_db_pool()

        hybrid_store = CandleStore(now_fn=lambda: datetime(2026, 12, 5, 1, 0, 0))
        if not hybrid_store.minio_configured:
            self.skipTest("MinIO not configured in backend/.env")

        start = datetime(2026, 11, 28, 0, 0, 0)
        dec_start = datetime(2026, 12, 1, 0, 0, 0)
        end_excl = datetime(2026, 12, 3, 0, 0, 0)

        hybrid_rows = hybrid_store.fetch_candles("M1", start, end_excl)
        nov_minio = hybrid_store._read_minio_month("M1", 2026, 11, start, dec_start)
        dec_neon = hybrid_store._read_neon_range("M1", dec_start, end_excl)

        self.assertEqual(len(hybrid_rows), 3960)
        self.assertGreater(len(nov_minio), 0)
        self.assertGreater(len(dec_neon), 0)
        self.assertEqual(hybrid_rows, nov_minio + dec_neon)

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

        # 2. Verify run_once() is idempotent for already-archived/purged H4 months
        init_db_pool()
        archiver = CandleArchiverService()
        summary = archiver.run_once(before_dt=datetime(2026, 12, 1), timeframes=("H4",))
        self.assertEqual(summary["errors"], 0)
        self.assertEqual(summary["archived"], 0)
        self.assertGreaterEqual(summary["skipped"], 0)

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


    def test_read_minio_parquet_caches_invalidates_and_isolates_mutation(self):
        import tempfile
        from pathlib import Path
        from unittest.mock import patch
        import pyarrow as pa
        import pyarrow.parquet as pq
        from pyarrow import fs as pafs

        with tempfile.TemporaryDirectory() as tmpdir:
            local_fs = pafs.LocalFileSystem()
            bucket_root = Path(tmpdir) / "marketdata"
            target_dir = bucket_root / "backtest_results/symbol=XAUUSD/dataset=dev_bot_v1"
            target_dir.mkdir(parents=True, exist_ok=True)
            rel_path = "backtest_results/symbol=XAUUSD/dataset=dev_bot_v1/backtest_results.parquet"
            full_path = str(bucket_root / rel_path).replace("\\", "/")

            df_v1 = pa.Table.from_pylist([{"Ticket": 1, "Net_Profit": 10.0}])
            pq.write_table(df_v1, full_path, filesystem=local_fs)

            store = CandleStore(
                s3_factory=lambda: local_fs,
                bucket=str(bucket_root).replace("\\", "/"),
            )

            with patch("app.services.candle_store.pq.read_table", wraps=pq.read_table) as mock_read:
                first = store._read_minio_parquet(rel_path)
                self.assertEqual(mock_read.call_count, 1)
                self.assertEqual(first.iloc[0]["Net_Profit"], 10.0)

                first.loc[0, "Net_Profit"] = -999.0

                second = store._read_minio_parquet(rel_path)
                self.assertEqual(mock_read.call_count, 1)
                self.assertEqual(second.iloc[0]["Net_Profit"], 10.0)

                df_v2 = pa.Table.from_pylist([
                    {"Ticket": 1, "Net_Profit": 10.0},
                    {"Ticket": 2, "Net_Profit": 25.5},
                ])
                pq.write_table(df_v2, full_path, filesystem=local_fs)
                third = store._read_minio_parquet(rel_path)
                self.assertEqual(mock_read.call_count, 2)
                self.assertEqual(len(third), 2)

    def test_vectorized_normalize_matches_legacy_normalize_row(self):
        import pandas as pd
        from app.services.candle_store import CANDLE_COLUMNS, _df_to_normalized_rows, _normalize_row

        df = pd.DataFrame([
            {
                "time": pd.Timestamp("2026-03-01 10:00:00", tz="UTC"),
                "open": 2600.126,
                "high": 2605.994,
                "low": 2599.001,
                "close": 2602.555,
                "volume": 120,
                "spread": 4,
                "ema200": 2590.1234,
            },
            {
                "time": pd.Timestamp("2026-03-01 10:01:00"),
                "open": 1.088284,
                "high": 1.088516,
                "low": 1.088191,
                "close": 1.088295,
                "volume": None,
                "spread": None,
                "ema200": None,
            },
        ])
        for decimals in (2, 5):
            expected = [
                _normalize_row(*r, decimals=decimals)
                for r in df[list(CANDLE_COLUMNS)].itertuples(index=False, name=None)
            ]
            actual = _df_to_normalized_rows(df, decimals=decimals)
            self.assertEqual(actual, expected)

    def test_read_minio_month_caches_full_month_and_invalidates_on_upsert(self):
        import tempfile
        from pathlib import Path
        from unittest.mock import patch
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
            initial_path = archive_object_path(store.bucket, "M15", 2026, 11)
            Path(initial_path).parent.mkdir(parents=True, exist_ok=True)
            seed_rows = [
                {"time": datetime(2026, 11, 10, 1, 0), "open": 2600.0, "high": 2605.0, "low": 2599.0, "close": 2602.0, "volume": 100, "spread": 4, "ema200": 2590.0},
                {"time": datetime(2026, 11, 10, 2, 0), "open": 2602.0, "high": 2606.0, "low": 2601.0, "close": 2604.0, "volume": 110, "spread": 4, "ema200": 2590.5},
            ]
            pq.write_table(pa.Table.from_pylist(seed_rows), initial_path, filesystem=local_fs, compression="zstd")

            with patch("app.services.candle_store.pq.read_table", wraps=pq.read_table) as mock_read:
                r1 = store._read_minio_month("M15", 2026, 11, datetime(2026, 11, 10, 1, 0), datetime(2026, 11, 10, 1, 30))
                self.assertEqual(len(r1), 1)
                self.assertEqual(mock_read.call_count, 1)

                r2 = store._read_minio_month("M15", 2026, 11, datetime(2026, 11, 10, 2, 0), datetime(2026, 11, 10, 2, 30))
                self.assertEqual(len(r2), 1)
                self.assertEqual(r2[0]["close"], 2604.0)
                self.assertEqual(mock_read.call_count, 1)

            store.upsert_archived_month_rows("M15", 2026, 11, [
                {"time": datetime(2026, 11, 10, 3, 0), "open": 2604.0, "high": 2609.0, "low": 2603.0, "close": 2608.0, "volume": 90, "spread": 4, "ema200": 2591.0},
            ])
            r3 = store._read_minio_month("M15", 2026, 11)
            self.assertEqual(len(r3), 3)
            self.assertEqual(r3[-1]["close"], 2608.0)

    def test_fetch_candles_parallel_multi_month_preserves_order_and_data(self):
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
            for m, close_val in ((1, 2610.0), (2, 2620.0), (3, 2630.0)):
                p = archive_object_path(store.bucket, "M15", 2026, m)
                Path(p).parent.mkdir(parents=True, exist_ok=True)
                pq.write_table(
                    pa.Table.from_pylist([
                        {"time": datetime(2026, m, 10, 1, 0), "open": close_val - 1, "high": close_val + 1, "low": close_val - 2, "close": close_val, "volume": 100, "spread": 4, "ema200": close_val - 5},
                    ]),
                    p,
                    filesystem=local_fs,
                    compression="zstd",
                )

            rows = store.fetch_candles("M15", datetime(2026, 1, 1), datetime(2026, 4, 1))
            self.assertEqual([r["time"] for r in rows], [
                datetime(2026, 1, 10, 1, 0),
                datetime(2026, 2, 10, 1, 0),
                datetime(2026, 3, 10, 1, 0),
            ])
            self.assertEqual([r["close"] for r in rows], [2610.0, 2620.0, 2630.0])


if __name__ == "__main__":
    unittest.main()
