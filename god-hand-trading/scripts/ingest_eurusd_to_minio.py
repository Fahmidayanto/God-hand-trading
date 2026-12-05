"""Ingest all EURUSD backtest CSV datasets into MinIO Parquet (ZSTD) with staging & parity verification.

Reads from Backtest_result/EURUSD/*_EURUSD*.csv, normalizes broker alias (EURUSD.sml -> EURUSD),
preserves 5-decimal price precision, and uploads:
1. Candles (8 timeframes, split by year/month including active month):
   marketdata/candles/symbol=EURUSD/timeframe={TF}/year={YYYY}/month={MM}/candles.parquet
2. Backtest Results & Summary:
   marketdata/backtest_results/symbol=EURUSD/dataset=dev_bot_v1/backtest_results.parquet
   marketdata/backtest_results/symbol=EURUSD/dataset=dev_bot_v1/backtest_summary.parquet
3. Market Structure Events (LLHHBOSData):
   marketdata/market_structure/symbol=EURUSD/dataset=dev_bot_v1/llhhbos_events.parquet
4. Session Zones (SessionZone):
   marketdata/session_zones/symbol=EURUSD/dataset=dev_bot_v1/session_zones.parquet
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from dotenv import load_dotenv
from pyarrow import fs as pafs

REPO_ROOT = Path(__file__).resolve().parents[1]
WORKSPACE_ROOT = REPO_ROOT.parent
DEFAULT_INPUT_DIR = WORKSPACE_ROOT / "Backtest_result" / "EURUSD"
DEFAULT_BACKUP_DIR = WORKSPACE_ROOT / "Backtest_result" / "minio_parquet_backup"

CANDLE_COLUMNS = ["time", "open", "high", "low", "close", "volume", "spread", "ema200"]
SYMBOL_ALIASES = {
    "EURUSD": "EURUSD",
    "EURUSD.SML": "EURUSD",
}
MARKETDATA_RE = re.compile(r"^MarketData_(.+?)_(M1|M5|M15|M30|H1|H4|D1|W1)_\d{4}-\d{2}-\d{2}\.csv$", re.IGNORECASE)
PRICE_DECIMALS = 5


def normalize_symbol(raw: str) -> str:
    cleaned = str(raw).strip()
    mapped = SYMBOL_ALIASES.get(cleaned.upper())
    if not mapped:
        raise ValueError(f"Unsupported EURUSD symbol alias: {raw!r}")
    return mapped


def make_s3(allow_create: bool = True) -> pafs.S3FileSystem:
    return pafs.S3FileSystem(
        endpoint_override=os.getenv("MINIO_ENDPOINT"),
        scheme="https" if os.getenv("MINIO_SECURE", "false").lower() == "true" else "http",
        access_key=os.getenv("MINIO_ACCESS_KEY"),
        secret_key=os.getenv("MINIO_SECRET_KEY"),
        allow_bucket_creation=allow_create,
    )


def compute_df_sha256(df: pd.DataFrame) -> str:
    h = hashlib.sha256()
    for row in df.itertuples(index=False, name=None):
        h.update(repr(row).encode("utf-8"))
    return h.hexdigest()


def upload_and_verify_parquet(
    s3: pafs.S3FileSystem,
    object_path: str,
    df_src: pd.DataFrame,
    backup_root: Path,
    bucket: str,
) -> Dict:
    t0 = time.perf_counter()
    staging_path = f"{object_path}.staging"
    arrow_table = pa.Table.from_pandas(df_src, preserve_index=False)
    pq.write_table(arrow_table, staging_path, filesystem=s3, compression="zstd")

    df_ver = pq.read_table(staging_path, filesystem=s3, columns=list(df_src.columns)).to_pandas()
    src_sha = compute_df_sha256(df_src)
    ver_sha = compute_df_sha256(df_ver)

    if len(df_ver) != len(df_src) or ver_sha != src_sha:
        try:
            s3.delete_file(staging_path)
        except Exception:
            pass
        raise RuntimeError(
            f"Parity check failed for {object_path}: "
            f"rows {len(df_ver)}!={len(df_src)} or sha {ver_sha[:12]}!={src_sha[:12]}"
        )

    s3.copy_file(staging_path, object_path)
    s3.delete_file(staging_path)

    rel_path = object_path[len(bucket) + 1 :] if object_path.startswith(f"{bucket}/") else object_path
    local_backup = backup_root / rel_path
    local_backup.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(arrow_table, str(local_backup), compression="zstd")

    return {
        "object_path": object_path,
        "backup_path": str(local_backup),
        "rows": int(len(df_src)),
        "sha256": src_sha,
        "parquet_bytes": int(local_backup.stat().st_size),
        "duration_ms": round((time.perf_counter() - t0) * 1000, 1),
        "status": "verified",
        "ingested_at": datetime.now(timezone.utc).isoformat(),
    }


def _find_single_csv(input_dir: Path, prefix: str) -> Optional[Path]:
    matches = sorted(input_dir.glob(f"{prefix}*.csv"))
    return matches[-1] if matches else None


def ingest_candles(s3: pafs.S3FileSystem, bucket: str, input_dir: Path, backup_dir: Path) -> List[Dict]:
    results: List[Dict] = []
    for csv_path in sorted(input_dir.glob("MarketData_*.csv")):
        m = MARKETDATA_RE.match(csv_path.name)
        if not m:
            continue
        symbol = normalize_symbol(m.group(1))
        tf = m.group(2).upper()

        df = pd.read_csv(csv_path)
        df.columns = [c.strip().lower() for c in df.columns]
        df["time"] = pd.to_datetime(df["time"], format="%Y.%m.%d %H:%M:%S").dt.tz_localize(None)
        for col in ("open", "high", "low", "close", "ema200"):
            df[col] = pd.to_numeric(df[col], errors="coerce").round(PRICE_DECIMALS)
        for col in ("volume", "spread"):
            df[col] = pd.to_numeric(df[col], errors="coerce").astype("Int64")

        df = df[CANDLE_COLUMNS].sort_values("time").drop_duplicates(subset=["time"]).reset_index(drop=True)
        df["_year"] = df["time"].dt.year
        df["_month"] = df["time"].dt.month

        for (year, month), chunk in df.groupby(["_year", "_month"], sort=True):
            month_df = chunk[CANDLE_COLUMNS].reset_index(drop=True)
            obj_path = f"{bucket}/candles/symbol={symbol}/timeframe={tf}/year={int(year)}/month={int(month):02d}/candles.parquet"
            entry = upload_and_verify_parquet(s3, obj_path, month_df, backup_dir, bucket)
            entry.update({"dataset": "candles", "timeframe": tf, "year": int(year), "month": int(month)})
            results.append(entry)
    return results


def ingest_backtest_results(s3: pafs.S3FileSystem, bucket: str, input_dir: Path, backup_dir: Path, dataset: str) -> List[Dict]:
    results: List[Dict] = []

    res_csv = _find_single_csv(input_dir, "Backtest_Results_")
    if res_csv:
        df = pd.read_csv(res_csv)
        df["Symbol"] = df["Symbol"].map(normalize_symbol)
        for tcol in ("EntryTime", "ExitTime"):
            df[tcol] = pd.to_datetime(df[tcol], format="%Y.%m.%d %H:%M:%S", errors="coerce")
            df.loc[df[tcol] == pd.Timestamp("1970-01-01 00:00:00"), tcol] = pd.NaT
        for pcol in ("EntryPrice", "ExitPrice", "SL", "TP", "InitialSL", "InitialTP", "FinalSL", "FinalTP"):
            df[pcol] = pd.to_numeric(df[pcol], errors="coerce").round(PRICE_DECIMALS)
        for fcol in ("Profit", "Spread_Cost", "Commission", "Swap", "Net_Profit", "LotSize", "BodyRatio", "BodyRatioMin"):
            df[fcol] = pd.to_numeric(df[fcol], errors="coerce").round(2)

        obj_path = f"{bucket}/backtest_results/symbol=EURUSD/dataset={dataset}/backtest_results.parquet"
        entry = upload_and_verify_parquet(s3, obj_path, df, backup_dir, bucket)
        entry.update({"dataset": "backtest_results", "source_file": res_csv.name})
        results.append(entry)

    sum_csv = _find_single_csv(input_dir, "Backtest_Summary_")
    if sum_csv:
        df_sum = pd.read_csv(sum_csv)
        df_sum["Symbol"] = df_sum["Symbol"].map(normalize_symbol)
        for tcol in ("StartDate", "EndDate"):
            df_sum[tcol] = pd.to_datetime(df_sum[tcol], format="%Y.%m.%d %H:%M:%S", errors="coerce")
        obj_path = f"{bucket}/backtest_results/symbol=EURUSD/dataset={dataset}/backtest_summary.parquet"
        entry = upload_and_verify_parquet(s3, obj_path, df_sum, backup_dir, bucket)
        entry.update({"dataset": "backtest_summary", "source_file": sum_csv.name})
        results.append(entry)

    return results


def ingest_market_structure(s3: pafs.S3FileSystem, bucket: str, input_dir: Path, backup_dir: Path, dataset: str) -> List[Dict]:
    csv_path = _find_single_csv(input_dir, "LLHHBOSData_")
    if not csv_path:
        return []
    with open(csv_path, "r", encoding="utf-8") as f:
        first_line = f.readline()
    skiprows = 1 if first_line.startswith("===") else 0

    df = pd.read_csv(csv_path, skiprows=skiprows)
    df.insert(0, "Symbol", "EURUSD")
    df["Time"] = pd.to_datetime(df["Time"], format="%Y.%m.%d %H:%M:%S", errors="coerce")
    df["PreviousTime"] = pd.to_datetime(df["PreviousTime"], format="%Y.%m.%d %H:%M:%S", errors="coerce")
    df["Price"] = pd.to_numeric(df["Price"], errors="coerce").round(PRICE_DECIMALS)
    df["PreviousPrice"] = pd.to_numeric(df["PreviousPrice"], errors="coerce").round(PRICE_DECIMALS)

    obj_path = f"{bucket}/market_structure/symbol=EURUSD/dataset={dataset}/llhhbos_events.parquet"
    entry = upload_and_verify_parquet(s3, obj_path, df, backup_dir, bucket)
    entry.update({"dataset": "market_structure", "source_file": csv_path.name})
    return [entry]


def ingest_session_zones(s3: pafs.S3FileSystem, bucket: str, input_dir: Path, backup_dir: Path, dataset: str) -> List[Dict]:
    csv_path = _find_single_csv(input_dir, "SessionZone_")
    if not csv_path:
        return []
    df = pd.read_csv(csv_path)
    df.insert(0, "Symbol", "EURUSD")
    df["StartTime"] = pd.to_datetime(df["StartTime"], format="%Y.%m.%d %H:%M:%S", errors="coerce")
    df["EndTime"] = pd.to_datetime(df["EndTime"], format="%Y.%m.%d %H:%M:%S", errors="coerce")
    for pcol in ("OpenPrice", "HighPrice", "LowPrice", "ClosePrice"):
        df[pcol] = pd.to_numeric(df[pcol], errors="coerce").round(PRICE_DECIMALS)

    obj_path = f"{bucket}/session_zones/symbol=EURUSD/dataset={dataset}/session_zones.parquet"
    entry = upload_and_verify_parquet(s3, obj_path, df, backup_dir, bucket)
    entry.update({"dataset": "session_zones", "source_file": csv_path.name})
    return [entry]


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest all EURUSD CSV datasets into MinIO Parquet")
    parser.add_argument("--input-dir", default=str(DEFAULT_INPUT_DIR))
    parser.add_argument("--backup-dir", default=str(DEFAULT_BACKUP_DIR))
    parser.add_argument("--dataset", default="dev_bot_v1")
    args = parser.parse_args()

    load_dotenv(REPO_ROOT / "backend" / ".env")
    bucket = os.getenv("MINIO_BUCKET", "marketdata")
    input_dir = Path(args.input_dir)
    backup_dir = Path(args.backup_dir)
    s3 = make_s3(allow_create=True)

    all_entries: List[Dict] = []
    all_entries.extend(ingest_candles(s3, bucket, input_dir, backup_dir))
    all_entries.extend(ingest_backtest_results(s3, bucket, input_dir, backup_dir, args.dataset))
    all_entries.extend(ingest_market_structure(s3, bucket, input_dir, backup_dir, args.dataset))
    all_entries.extend(ingest_session_zones(s3, bucket, input_dir, backup_dir, args.dataset))

    manifest_path = backup_dir / "eurusd_ingest_manifest.json"
    manifest_path.write_text(json.dumps(all_entries, indent=2), encoding="utf-8")

    candle_entries = [e for e in all_entries if e["dataset"] == "candles"]
    other_entries = [e for e in all_entries if e["dataset"] != "candles"]
    print(f"Verified EURUSD MinIO objects: {len(all_entries)} total ({len(candle_entries)} candle partitions, {len(other_entries)} non-candle datasets)")
    for e in other_entries:
        print(f"  - {e['dataset']}: {e['rows']} rows -> {e['object_path']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
