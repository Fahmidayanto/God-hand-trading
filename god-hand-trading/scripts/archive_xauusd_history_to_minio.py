"""Archive historical (< before_date) XAUUSD tables from NeonDB to MinIO Parquet (ZSTD) with SHA-256 verification.

Tables archived:
1. sessionzone_xauusd (< before_date)      -> session_zones/symbol=XAUUSD/dataset=dev_bot_v1/session_zones.parquet
2. llhhbosdata_xauusd (< before_date)      -> market_structure/symbol=XAUUSD/dataset=dev_bot_v1/llhhbos_events.parquet
3. backtest_results_xauusd (< before_date) -> backtest_results/symbol=XAUUSD/dataset=dev_bot_v1/backtest_results_history.parquet

Pass --prune ONLY after hybrid readers are verified.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from dotenv import load_dotenv
from pyarrow import fs as pafs

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
WORKSPACE_ROOT = REPO_ROOT.parent
BACKUP_DIR = WORKSPACE_ROOT / "Backtest_result" / "minio_parquet_backup"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import get_db_conn, init_db_pool  # noqa: E402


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


def upload_and_verify(s3: pafs.S3FileSystem, bucket: str, rel_path: str, df: pd.DataFrame) -> int:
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
    return len(df)


def fetch_df(query: str, params: tuple, columns: list[str]) -> pd.DataFrame:
    with get_db_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(query, params)
            rows = cur.fetchall()
    return pd.DataFrame(rows, columns=columns)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--before", default="2026-12-01", help="Archive rows strictly before YYYY-MM-DD")
    parser.add_argument("--prune", action="store_true", help="Delete archived rows (< before) from NeonDB after verify")
    args = parser.parse_args()

    os.environ.setdefault("DEBUG", "false")
    load_dotenv(BACKEND_DIR / ".env")
    init_db_pool()

    before_dt = datetime.strptime(args.before, "%Y-%m-%d")
    bucket = os.getenv("MINIO_BUCKET", "marketdata")
    s3 = make_s3()

    if not args.prune:
        # 1. sessionzone_xauusd
        sz_cols = [
            "StartTime", "EndTime", "DurationBars", "Session", "Status", "IsDST",
            "OpenPrice", "HighPrice", "LowPrice", "ClosePrice", "RangePoints",
        ]
        df_sz = fetch_df(
            """
            SELECT start_time, end_time, duration_bars, session, status, is_dst,
                   open_price, high_price, low_price, close_price, range_points
            FROM sessionzone_xauusd
            WHERE start_time < %s
            ORDER BY start_time ASC
            """,
            (before_dt,),
            sz_cols,
        )
        df_sz.insert(0, "Symbol", "XAUUSD")
        for col in ("StartTime", "EndTime"):
            df_sz[col] = pd.to_datetime(df_sz[col]).dt.tz_localize(None)
        for col in ("OpenPrice", "HighPrice", "LowPrice", "ClosePrice"):
            df_sz[col] = pd.to_numeric(df_sz[col], errors="coerce").round(2)
        upload_and_verify(s3, bucket, "session_zones/symbol=XAUUSD/dataset=dev_bot_v1/session_zones.parquet", df_sz)

        # 2. llhhbosdata_xauusd
        st_cols = [
            "Type", "Direction/Action", "Price", "Time", "Timeframe", "Status",
            "PreviousPrice", "PreviousTime",
        ]
        df_st = fetch_df(
            """
            SELECT type, direction_action, price, time, timeframe, status,
                   previous_price, previous_time
            FROM llhhbosdata_xauusd
            WHERE time < %s
            ORDER BY time ASC
            """,
            (before_dt,),
            st_cols,
        )
        df_st.insert(0, "Symbol", "XAUUSD")
        for col in ("Time", "PreviousTime"):
            df_st[col] = pd.to_datetime(df_st[col], errors="coerce").dt.tz_localize(None)
        for col in ("Price", "PreviousPrice"):
            df_st[col] = pd.to_numeric(df_st[col], errors="coerce").round(2)
        upload_and_verify(s3, bucket, "market_structure/symbol=XAUUSD/dataset=dev_bot_v1/llhhbos_events.parquet", df_st)

        # 3. backtest_results_xauusd
        tr_cols = [
            "Ticket", "Type", "Status", "Reject_Reason", "EntryPrice", "ExitPrice",
            "SL", "TP", "Net_Profit", "Session", "EntryTime", "ExitTime", "LotSize",
            "Spread_Cost", "Commission", "Swap",
        ]
        df_tr = fetch_df(
            """
            SELECT ticket, type, status, reject_reason, entry_price, exit_price,
                   sl, tp, net_profit, session, entry_time, exit_time, lot_size,
                   spread_cost, commission, swap
            FROM backtest_results_xauusd
            WHERE entry_time < %s
            ORDER BY entry_time ASC
            """,
            (before_dt,),
            tr_cols,
        )
        df_tr.insert(1, "Symbol", "XAUUSD")
        for col in ("EntryTime", "ExitTime"):
            df_tr[col] = pd.to_datetime(df_tr[col], errors="coerce").dt.tz_localize(None)
        for col in ("EntryPrice", "ExitPrice", "SL", "TP", "Net_Profit", "LotSize", "Spread_Cost", "Commission", "Swap"):
            df_tr[col] = pd.to_numeric(df_tr[col], errors="coerce").round(2)
        upload_and_verify(
            s3, bucket, "backtest_results/symbol=XAUUSD/dataset=dev_bot_v1/backtest_results_history.parquet", df_tr
        )
    else:
        # Verify all 3 MinIO objects exist before pruning NeonDB
        required = [
            f"{bucket}/session_zones/symbol=XAUUSD/dataset=dev_bot_v1/session_zones.parquet",
            f"{bucket}/market_structure/symbol=XAUUSD/dataset=dev_bot_v1/llhhbos_events.parquet",
            f"{bucket}/backtest_results/symbol=XAUUSD/dataset=dev_bot_v1/backtest_results_history.parquet",
        ]
        for path in required:
            info = s3.get_file_info(path)
            if info.type != pafs.FileType.File or info.size <= 0:
                raise RuntimeError(f"Abort prune: missing verified MinIO object {path}")

        with get_db_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM sessionzone_xauusd WHERE start_time < %s", (before_dt,))
                d_sz = cur.rowcount
                cur.execute("DELETE FROM llhhbosdata_xauusd WHERE time < %s", (before_dt,))
                d_st = cur.rowcount
                cur.execute("DELETE FROM backtest_results_xauusd WHERE entry_time < %s", (before_dt,))
                d_tr = cur.rowcount
            conn.commit()
        print(f"Pruned NeonDB (< {args.before}): sessionzone={d_sz}, llhhbosdata={d_st}, backtest_results={d_tr}")

        # VACUUM FULL / VACUUM ANALYZE outside transaction to reclaim disk space
        with get_db_conn() as conn:
            old_ac = conn.autocommit
            conn.autocommit = True
            try:
                with conn.cursor() as cur:
                    for tbl in ("sessionzone_xauusd", "llhhbosdata_xauusd", "backtest_results_xauusd"):
                        cur.execute(f"VACUUM FULL {tbl}")
            finally:
                conn.autocommit = old_ac
        print("VACUUM FULL completed on all 3 tables.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
