"""Stage 3: Backfill closed-month XAUUSD candles from NeonDB to MinIO Parquet (ZSTD).

For each (timeframe, year, month) strictly before `--before` (default: 1st of current month):
1. Reads rows from NeonDB and computes row count, unique keys, time bounds, and SHA-256 checksum.
2. Uploads to a staging object in MinIO (`candles.staging.parquet`).
3. Downloads staging object back and verifies 100% parity (rows, unique keys, min/max time, SHA-256).
4. Publishes to `candles.parquet` only after verification passes, then removes staging.
5. Saves an independent local backup copy outside Docker volume and writes `archive_manifest.json`.

NEVER deletes any data from NeonDB.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from dotenv import load_dotenv
from pyarrow import fs as pafs

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import get_db_conn, init_db_pool  # noqa: E402
from app.services.candle_store import (  # noqa: E402
    CANDLE_COLUMNS,
    TIMEFRAME_TABLES,
    archive_object_path,
    next_month_start,
)

DEFAULT_TIMEFRAMES = ["H4", "H1", "M30", "M15", "M5", "M1"]
DEFAULT_BACKUP_DIR = REPO_ROOT.parent / "Backtest_result" / "minio_parquet_backup"


def normalize_df(df: pd.DataFrame) -> pd.DataFrame:
    out = df[list(CANDLE_COLUMNS)].copy()
    out["time"] = pd.to_datetime(out["time"]).dt.tz_localize(None)
    for col in ("open", "high", "low", "close", "ema200"):
        out[col] = pd.to_numeric(out[col], errors="coerce").round(2)
    for col in ("volume", "spread"):
        out[col] = pd.to_numeric(out[col], errors="coerce").astype("Int64")
    return out.sort_values("time").drop_duplicates(subset=["time"]).reset_index(drop=True)


def compute_checksum(df: pd.DataFrame) -> str:
    h = hashlib.sha256()
    for row in df.itertuples(index=False, name=None):
        h.update(repr(row).encode("utf-8"))
    return h.hexdigest()


def make_s3(allow_create: bool = False) -> pafs.S3FileSystem:
    return pafs.S3FileSystem(
        endpoint_override=os.getenv("MINIO_ENDPOINT"),
        scheme="https" if os.getenv("MINIO_SECURE", "false").lower() == "true" else "http",
        access_key=os.getenv("MINIO_ACCESS_KEY"),
        secret_key=os.getenv("MINIO_SECRET_KEY"),
        allow_bucket_creation=allow_create,
    )


def get_closed_months(table_name: str, before_dt: datetime) -> List[Tuple[int, int]]:
    with get_db_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                SELECT DISTINCT EXTRACT(YEAR FROM time)::int AS y,
                                EXTRACT(MONTH FROM time)::int AS m
                FROM {table_name}
                WHERE time < %s
                ORDER BY y, m
                """,
                (before_dt,),
            )
            return [(int(r[0]), int(r[1])) for r in cur.fetchall()]


def fetch_month_df(table_name: str, year: int, month: int) -> pd.DataFrame:
    start_dt = datetime(year, month, 1)
    end_dt = next_month_start(year, month)
    with get_db_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                SELECT time, open, high, low, close, volume, spread, ema200
                FROM {table_name}
                WHERE time >= %s AND time < %s
                ORDER BY time ASC
                """,
                (start_dt, end_dt),
            )
            rows = cur.fetchall()
    if not rows:
        return pd.DataFrame(columns=list(CANDLE_COLUMNS))
    return normalize_df(pd.DataFrame(rows, columns=list(CANDLE_COLUMNS)))


def archive_month(
    s3: pafs.S3FileSystem,
    bucket: str,
    timeframe: str,
    year: int,
    month: int,
    backup_dir: Path,
    symbol: str = "XAUUSD",
) -> Dict:
    t0 = time.perf_counter()
    table_name = TIMEFRAME_TABLES[timeframe]
    df_src = fetch_month_df(table_name, year, month)
    if df_src.empty:
        return {"timeframe": timeframe, "year": year, "month": month, "rows": 0, "status": "empty"}

    src_count = len(df_src)
    src_unique = df_src["time"].nunique()
    src_min = df_src["time"].min()
    src_max = df_src["time"].max()
    src_sha = compute_checksum(df_src)

    final_path = archive_object_path(bucket, timeframe, year, month, symbol)
    staging_path = final_path.replace("/candles.parquet", "/candles.staging.parquet")

    # 1. Write to staging in MinIO
    arrow_table = pa.Table.from_pandas(df_src, preserve_index=False)
    pq.write_table(arrow_table, staging_path, filesystem=s3, compression="zstd")

    # 2. Download back from staging and verify 100% parity
    df_ver = normalize_df(pq.read_table(staging_path, filesystem=s3, columns=list(CANDLE_COLUMNS)).to_pandas())
    ver_sha = compute_checksum(df_ver)

    if (
        len(df_ver) != src_count
        or df_ver["time"].nunique() != src_unique
        or df_ver["time"].min() != src_min
        or df_ver["time"].max() != src_max
        or ver_sha != src_sha
    ):
        try:
            s3.delete_file(staging_path)
        except Exception:
            pass
        raise RuntimeError(
            f"Verification mismatch for {timeframe} {year}-{month:02d}: "
            f"rows {len(df_ver)}!={src_count} sha {ver_sha[:12]}!={src_sha[:12]}"
        )

    # 3. Publish verified staging object to final path & remove staging
    s3.copy_file(staging_path, final_path)
    s3.delete_file(staging_path)
    final_size = s3.get_file_info(final_path).size

    # 4. Write independent local backup outside Docker volume
    rel_key = final_path[len(bucket) + 1:]
    local_backup_path = backup_dir / rel_key
    local_backup_path.parent.mkdir(parents=True, exist_ok=True)
    with s3.open_input_stream(final_path) as src_stream, open(local_backup_path, "wb") as dst_file:
        dst_file.write(src_stream.read())

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    return {
        "timeframe": timeframe,
        "year": year,
        "month": month,
        "rows": src_count,
        "unique_times": int(src_unique),
        "min_time": src_min.isoformat(),
        "max_time": src_max.isoformat(),
        "sha256": src_sha,
        "parquet_bytes": int(final_size),
        "object_path": final_path,
        "backup_path": str(local_backup_path),
        "duration_ms": elapsed_ms,
        "status": "verified",
        "archived_at": datetime.now(timezone.utc).isoformat(),
    }


def load_manifest(manifest_path: Path) -> Dict[str, Dict]:
    if not manifest_path.exists():
        return {}
    try:
        return json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_manifest(manifest_path: Path, data: Dict[str, Dict]) -> None:
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = manifest_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    tmp_path.replace(manifest_path)


def verify_backup_restore(backup_dir: Path, manifest: Dict[str, Dict]) -> Dict:
    """Prove 1 archived month can be restored from independent local backup with matching SHA-256."""
    sample_key = next((k for k, v in manifest.items() if v.get("status") == "verified" and k.startswith("M1_")), None)
    if not sample_key:
        sample_key = next((k for k, v in manifest.items() if v.get("status") == "verified"), None)
    if not sample_key:
        raise RuntimeError("No verified entry in manifest to test backup restore.")

    entry = manifest[sample_key]
    backup_file = Path(entry["backup_path"])
    df_restored = normalize_df(pq.read_table(backup_file, columns=list(CANDLE_COLUMNS)).to_pandas())
    restored_sha = compute_checksum(df_restored)
    if len(df_restored) != entry["rows"] or restored_sha != entry["sha256"]:
        raise RuntimeError(f"Backup restore check FAILED for {sample_key}")
    return {"key": sample_key, "rows": len(df_restored), "sha256": restored_sha[:16], "backup_file": str(backup_file)}


def main() -> int:
    parser = argparse.ArgumentParser(description="Backfill closed-month XAUUSD candles from NeonDB to MinIO Parquet.")
    parser.add_argument("--timeframes", default=",".join(DEFAULT_TIMEFRAMES), help="Comma-separated timeframes")
    parser.add_argument("--before", default="2026-12-01", help="Exclusive cutoff YYYY-MM-DD (default: 2026-12-01)")
    parser.add_argument("--backup-dir", default=str(DEFAULT_BACKUP_DIR), help="Local backup directory outside Docker")
    parser.add_argument("--skip-existing", action="store_true", help="Skip months already marked verified in manifest")
    args = parser.parse_args()

    load_dotenv(BACKEND_DIR / ".env")
    init_db_pool()

    bucket = os.getenv("MINIO_BUCKET", "marketdata")
    before_dt = datetime.strptime(args.before, "%Y-%m-%d")
    backup_dir = Path(args.backup_dir)
    manifest_path = backup_dir / "archive_manifest.json"
    manifest = load_manifest(manifest_path)

    s3 = make_s3(allow_create=True)
    s3.create_dir(bucket, recursive=True)

    timeframes = [tf.strip().upper() for tf in args.timeframes.split(",") if tf.strip()]
    total_archived = 0
    total_skipped = 0
    total_rows = 0
    total_bytes = 0
    t_all = time.perf_counter()

    for tf in timeframes:
        if tf not in TIMEFRAME_TABLES:
            raise ValueError(f"Unsupported timeframe: {tf}")
        table_name = TIMEFRAME_TABLES[tf]
        months = get_closed_months(table_name, before_dt)
        tf_rows = 0
        tf_bytes = 0
        tf_done = 0
        t_tf = time.perf_counter()

        for y, m in months:
            key = f"{tf}_{y}_{m:02d}"
            if args.skip_existing and manifest.get(key, {}).get("status") == "verified":
                obj_path = archive_object_path(bucket, tf, y, m)
                if s3.get_file_info(obj_path).type == pafs.FileType.File:
                    total_skipped += 1
                    tf_rows += manifest[key]["rows"]
                    tf_bytes += manifest[key]["parquet_bytes"]
                    continue

            res = archive_month(s3, bucket, tf, y, m, backup_dir)
            if res["status"] == "verified":
                manifest[key] = res
                save_manifest(manifest_path, manifest)
                tf_done += 1
                tf_rows += res["rows"]
                tf_bytes += res["parquet_bytes"]

        total_archived += tf_done
        total_rows += tf_rows
        total_bytes += tf_bytes
        print(
            f"[OK] {tf:3s} | months={len(months):2d} (new={tf_done:2d}) | rows={tf_rows:9d} | "
            f"parquet={tf_bytes/1024/1024:6.2f} MB | elapsed={time.perf_counter()-t_tf:.1f}s",
            flush=True,
        )

    restore_check = verify_backup_restore(backup_dir, manifest)
    print(
        f"SUMMARY | archived={total_archived} | skipped={total_skipped} | total_rows={total_rows} | "
        f"total_parquet={total_bytes/1024/1024:.2f} MB | elapsed={time.perf_counter()-t_all:.1f}s",
        flush=True,
    )
    print(f"RESTORE_TEST: OK | {restore_check}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
