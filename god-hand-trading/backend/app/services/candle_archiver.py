"""Automated monthly candle archiver (NeonDB -> MinIO Parquet ZSTD) with per-month locking and manifest tracking."""

from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Iterator, List, Optional, Tuple

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from pyarrow import fs as pafs

from app.core.database import get_db_conn, is_pool_ready
from app.services.candle_store import (
    CANDLE_COLUMNS,
    TIMEFRAME_TABLES,
    CandleStore,
    archive_object_path,
    get_candle_store,
    next_month_start,
)

logger = logging.getLogger(__name__)

DEFAULT_TIMEFRAMES = ("H4", "H1", "M30", "M15", "M5", "M1")
DEFAULT_BACKUP_DIR = Path(__file__).resolve().parents[4] / "Backtest_result" / "minio_parquet_backup"

# Process-wide per-(timeframe, year, month) lock map to prevent concurrent archive/CSV-correction races.
_LOCKS_GUARD = threading.Lock()
_MONTH_LOCKS: Dict[Tuple[str, int, int], threading.Lock] = {}


@contextmanager
def acquire_month_lock(timeframe: str, year: int, month: int) -> Iterator[None]:
    key = (timeframe.upper(), year, month)
    with _LOCKS_GUARD:
        lock = _MONTH_LOCKS.setdefault(key, threading.Lock())
    lock.acquire()
    try:
        yield
    finally:
        lock.release()


def _normalize_df(df: pd.DataFrame) -> pd.DataFrame:
    out = df[list(CANDLE_COLUMNS)].copy()
    out["time"] = pd.to_datetime(out["time"]).dt.tz_localize(None)
    for col in ("open", "high", "low", "close", "ema200"):
        out[col] = pd.to_numeric(out[col], errors="coerce").round(2)
    for col in ("volume", "spread"):
        out[col] = pd.to_numeric(out[col], errors="coerce").astype("Int64")
    return out.sort_values("time").drop_duplicates(subset=["time"]).reset_index(drop=True)


def _checksum(df: pd.DataFrame) -> str:
    h = hashlib.sha256()
    for row in df.itertuples(index=False, name=None):
        h.update(repr(row).encode("utf-8"))
    return h.hexdigest()


class CandleArchiverService:
    """Background worker that automatically archives closed months from NeonDB to MinIO Parquet (ZSTD)."""

    def __init__(
        self,
        check_interval_seconds: int = 6 * 3600,
        startup_delay_seconds: int = 15,
        backup_dir: Optional[Path] = None,
        candle_store: Optional[CandleStore] = None,
    ):
        self.check_interval = check_interval_seconds
        self.startup_delay = startup_delay_seconds
        self.backup_dir = backup_dir or DEFAULT_BACKUP_DIR
        self.manifest_path = self.backup_dir / "archive_manifest.json"
        self._store = candle_store
        self._running = False
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None

    def _get_store(self) -> CandleStore:
        return self._store or get_candle_store()

    def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._run_loop,
            name="candle-archiver-thread",
            daemon=True,
        )
        self._thread.start()
        logger.info("[Archiver] Monthly candle archiver started.")

    def stop(self) -> None:
        self._running = False
        self._stop_event.set()
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            logger.info("[Archiver] Monthly candle archiver stopped.")

    def _run_loop(self) -> None:
        if self._stop_event.wait(self.startup_delay):
            return
        while self._running:
            if is_pool_ready():
                try:
                    summary = self.run_once()
                    if summary["archived"] > 0:
                        logger.info(f"[Archiver] Auto-archive cycle complete: {summary}")
                except Exception as exc:
                    logger.error(f"[Archiver] Auto-archive cycle failed: {exc}")
            if self._stop_event.wait(self.check_interval):
                break

    def _load_manifest(self) -> Dict[str, Dict]:
        if not self.manifest_path.exists():
            return {}
        try:
            return json.loads(self.manifest_path.read_text(encoding="utf-8"))
        except Exception:
            return {}

    def _save_manifest(self, manifest: Dict[str, Dict]) -> None:
        self.manifest_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.manifest_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        tmp.replace(self.manifest_path)

    def _archive_single_month(
        self,
        store: CandleStore,
        tf: str,
        year: int,
        month: int,
    ) -> Dict:
        t0 = time.perf_counter()
        table = TIMEFRAME_TABLES[tf]
        start_dt = datetime(year, month, 1)
        end_dt = next_month_start(year, month)

        with get_db_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"""
                    SELECT time, open, high, low, close, volume, spread, ema200
                    FROM {table}
                    WHERE time >= %s AND time < %s
                    ORDER BY time ASC
                    """,
                    (start_dt, end_dt),
                )
                rows = cur.fetchall()

        if not rows:
            return {"timeframe": tf, "year": year, "month": month, "rows": 0, "status": "empty"}

        df_src = _normalize_df(pd.DataFrame(rows, columns=list(CANDLE_COLUMNS)))
        src_sha = _checksum(df_src)
        final_path = archive_object_path(store.bucket, tf, year, month)
        staging_path = final_path.replace("/candles.parquet", "/candles.staging.parquet")

        s3 = store._get_s3()
        pq.write_table(pa.Table.from_pandas(df_src, preserve_index=False), staging_path, filesystem=s3, compression="zstd")

        df_ver = _normalize_df(pq.read_table(staging_path, filesystem=s3, columns=list(CANDLE_COLUMNS)).to_pandas())
        if len(df_ver) != len(df_src) or _checksum(df_ver) != src_sha:
            try:
                s3.delete_file(staging_path)
            except Exception:
                pass
            raise RuntimeError(f"Checksum mismatch archiving {tf} {year}-{month:02d}")

        s3.copy_file(staging_path, final_path)
        s3.delete_file(staging_path)
        size_bytes = s3.get_file_info(final_path).size

        rel_key = final_path[len(store.bucket) + 1:]
        local_backup = self.backup_dir / rel_key
        local_backup.parent.mkdir(parents=True, exist_ok=True)
        with s3.open_input_stream(final_path) as src_stream, open(local_backup, "wb") as dst_file:
            dst_file.write(src_stream.read())

        return {
            "timeframe": tf,
            "year": year,
            "month": month,
            "rows": len(df_src),
            "unique_times": int(df_src["time"].nunique()),
            "min_time": df_src["time"].min().isoformat(),
            "max_time": df_src["time"].max().isoformat(),
            "sha256": src_sha,
            "parquet_bytes": int(size_bytes),
            "object_path": final_path,
            "backup_path": str(local_backup),
            "duration_ms": round((time.perf_counter() - t0) * 1000, 1),
            "status": "verified",
            "archived_at": datetime.now(timezone.utc).isoformat(),
        }

    def run_once(
        self,
        *,
        before_dt: Optional[datetime] = None,
        timeframes: Tuple[str, ...] = DEFAULT_TIMEFRAMES,
    ) -> Dict[str, int]:
        """Archive all unarchived closed months strictly before `before_dt` (default: 1st of active month)."""
        store = self._get_store()
        if not store.minio_configured:
            return {"archived": 0, "skipped": 0, "errors": 0}

        if before_dt is None:
            y, m = store._active_month()
            before_dt = datetime(y, m, 1)

        manifest = self._load_manifest()
        archived = 0
        skipped = 0
        errors = 0

        for tf in timeframes:
            table = TIMEFRAME_TABLES[tf]
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f"""
                        SELECT DISTINCT EXTRACT(YEAR FROM time)::int AS y,
                                        EXTRACT(MONTH FROM time)::int AS m
                        FROM {table}
                        WHERE time < %s
                        ORDER BY y, m
                        """,
                        (before_dt,),
                    )
                    months = [(int(r[0]), int(r[1])) for r in cur.fetchall()]

            for y, m in months:
                key = f"{tf}_{y}_{m:02d}"
                if manifest.get(key, {}).get("status") == "verified":
                    if store._archive_exists(tf, y, m):
                        skipped += 1
                        continue
                with acquire_month_lock(tf, y, m):
                    try:
                        res = self._archive_single_month(store, tf, y, m)
                        if res["status"] == "verified":
                            manifest[key] = res
                            self._save_manifest(manifest)
                            archived += 1
                    except Exception as exc:
                        errors += 1
                        logger.error(f"[Archiver] Failed archiving {tf} {y}-{m:02d}: {exc}")

        return {"archived": archived, "skipped": skipped, "errors": errors}
