"""Ingest XAUUSD Backtest_Results and Backtest_Summary CSVs (2020-2026) into MinIO Parquet (ZSTD)."""

from __future__ import annotations

import hashlib
import os
import re
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from dotenv import load_dotenv
from pyarrow import fs as pafs

REPO_ROOT = Path(__file__).resolve().parents[1]
WORKSPACE_ROOT = REPO_ROOT.parent
INPUT_DIR = WORKSPACE_ROOT / "Backtest_result" / "XAUUSD"
BACKUP_DIR = WORKSPACE_ROOT / "Backtest_result" / "minio_parquet_backup"
YEAR_RE = re.compile(r"_(\d{4})-\d{2}-\d{2}\.csv$")


def make_s3() -> pafs.S3FileSystem:
    return pafs.S3FileSystem(
        endpoint_override=os.getenv("MINIO_ENDPOINT"),
        scheme="https" if os.getenv("MINIO_SECURE", "false").lower() == "true" else "http",
        access_key=os.getenv("MINIO_ACCESS_KEY"),
        secret_key=os.getenv("MINIO_SECRET_KEY"),
        allow_bucket_creation=True,
    )


def sha256_df(df: pd.DataFrame) -> str:
    h = hashlib.sha256()
    for row in df.itertuples(index=False, name=None):
        h.update(repr(row).encode("utf-8"))
    return h.hexdigest()


def upload_verified(s3: pafs.S3FileSystem, bucket: str, rel_path: str, df: pd.DataFrame) -> None:
    obj_path = f"{bucket}/{rel_path}"
    staging = f"{obj_path}.staging"
    table = pa.Table.from_pandas(df, preserve_index=False)
    pq.write_table(table, staging, filesystem=s3, compression="zstd")

    df_ver = pq.read_table(staging, filesystem=s3, columns=list(df.columns)).to_pandas()
    if len(df_ver) != len(df) or sha256_df(df_ver) != sha256_df(df):
        s3.delete_file(staging)
        raise RuntimeError(f"Parity check failed for {obj_path}")

    s3.copy_file(staging, obj_path)
    s3.delete_file(staging)

    local_backup = BACKUP_DIR / rel_path
    local_backup.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(table, str(local_backup), compression="zstd")
    print(f"Verified {len(df)} rows -> {obj_path}")


def main() -> int:
    load_dotenv(REPO_ROOT / "backend" / ".env")
    bucket = os.getenv("MINIO_BUCKET", "marketdata")
    s3 = make_s3()

    # 1. Backtest Results (2020-2026)
    res_frames = []
    for f in sorted(INPUT_DIR.glob("Backtest_Results_XAUUSD_*.csv")):
        df = pd.read_csv(f)
        m = YEAR_RE.search(f.name)
        df["SourceYear"] = int(m.group(1)) if m else None
        df["Symbol"] = "XAUUSD"
        for tcol in ("EntryTime", "ExitTime"):
            df[tcol] = pd.to_datetime(df[tcol], format="%Y.%m.%d %H:%M:%S", errors="coerce")
            df.loc[df[tcol] == pd.Timestamp("1970-01-01 00:00:00"), tcol] = pd.NaT
        for pcol in ("EntryPrice", "ExitPrice", "SL", "TP", "InitialSL", "InitialTP", "FinalSL", "FinalTP",
                     "Profit", "Spread_Cost", "Commission", "Swap", "Net_Profit", "LotSize", "BodyRatio", "BodyRatioMin"):
            if pcol in df.columns:
                df[pcol] = pd.to_numeric(df[pcol], errors="coerce").round(2)
        res_frames.append(df)

    if res_frames:
        all_res = pd.concat(res_frames, ignore_index=True)
        upload_verified(
            s3, bucket, "backtest_results/symbol=XAUUSD/dataset=dev_bot_v1/backtest_results.parquet", all_res
        )

    # 2. Backtest Summary (per year 2020-2026)
    sum_frames = []
    for f in sorted(INPUT_DIR.glob("Backtest_Summary_XAUUSD_*.csv")):
        df = pd.read_csv(f)
        m = YEAR_RE.search(f.name)
        df["Year"] = int(m.group(1)) if m else None
        df["Symbol"] = "XAUUSD"
        for tcol in ("StartDate", "EndDate"):
            if tcol in df.columns:
                df[tcol] = pd.to_datetime(df[tcol], format="%Y.%m.%d %H:%M:%S", errors="coerce")
        sum_frames.append(df)

    if sum_frames:
        all_sum = pd.concat(sum_frames, ignore_index=True).sort_values("Year").reset_index(drop=True)
        upload_verified(
            s3, bucket, "backtest_results/symbol=XAUUSD/dataset=dev_bot_v1/backtest_summary.parquet", all_sum
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
