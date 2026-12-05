"""
CSV Watcher Service - Watches Backtest_result/ and loads updates into Neon PostgreSQL.
"""

import os
import sys
import csv
import hashlib
import time
import logging
import threading
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple

import pandas as pd

from app.core.database import get_db_conn, is_pool_ready
from psycopg2.extras import execute_values

logger = logging.getLogger(__name__)


def parse_datetime(val: str) -> Optional[datetime]:
    """Parse MT5 formatted datetime string YYYY.MM.DD HH:MM:SS."""
    if not val or not isinstance(val, str):
        return None
    val = val.strip()
    if val == "" or val.startswith("1970.01.01"):
        return None
    try:
        return datetime.strptime(val, "%Y.%m.%d %H:%M:%S")
    except ValueError:
        try:
            # Fallback for ISO format
            return datetime.fromisoformat(val)
        except ValueError:
            return None


def parse_float(val: str) -> Optional[float]:
    """Safely parse string float."""
    if not val or not isinstance(val, str):
        return None
    val = val.strip()
    if val == "" or val.lower() == "n/a":
        return None
    try:
        return float(val)
    except ValueError:
        return None


def parse_int(val: str) -> Optional[int]:
    """Safely parse string int."""
    if not val or not isinstance(val, str):
        return None
    val = val.strip()
    if val == "" or val.lower() == "n/a":
        return None
    try:
        return int(val)
    except ValueError:
        return None


class CSVWatcherService:
    """
    Watches MT5 backtest output directory.
    - Imports all historical CSV records at startup (if not already loaded).
    - Uses OS file modification time (mtime) and size to incrementally parse new rows.
    """

    MARKET_FEATURE_CACHE_LIMIT = 256
    MTIME_TOLERANCE_SECONDS = 2.0
    REPLACE_ON_MTIME_TABLES = frozenset({
        "backtest_results_xauusd",
        "llhhbosdata_xauusd",
        "sessionzone_xauusd",
    })
    ALLOWED_TABLES = frozenset({
        "backtest_results_xauusd",
        "llhhbosdata_xauusd",
        "sessionzone_xauusd",
        "marketdata_xauusd_m1",
        "marketdata_xauusd_m5",
        "marketdata_xauusd_m15",
        "marketdata_xauusd_m30",
        "marketdata_xauusd_h1",
        "marketdata_xauusd_h4",
    })

    def __init__(self, check_interval_seconds: int = 5):
        self.name = "CSVWatcherService"
        self.check_interval = check_interval_seconds
        
        # Set repo and Backtest_result directory paths relative to this service file
        # Structure: <repo_root>/backend/app/services/csv_watcher_service.py
        self.repo_root = Path(__file__).resolve().parents[3]
        self.backtest_dir = self.repo_root.parent / "Backtest_result"
        
        self._running = False
        self._thread: Optional[threading.Thread] = None
        self.lancedb = None
        self._market_feature_rows: Dict[str, List[Dict[str, Any]]] = {
            "M15": [],
            "H1": [],
            "H4": [],
        }
        
        # In-memory cache of file metadata: {file_path: (mtime, size)}
        self._file_metadata: Dict[Path, tuple] = {}
        
        # ponytail: Sync monitoring variables
        self.is_syncing = False
        self.sync_percent = 0
        self.sync_step = "Idle"
        
        logger.info(f"📊 {self.name} initialized. Target directory: {self.backtest_dir}")

    def start(self):
        """Start the background watcher thread."""
        if self._running:
            return
        
        self._running = True
        self._thread = threading.Thread(target=self._run_loop, name="csv-watcher-thread", daemon=True)
        self._thread.start()
        logger.info(f"🚀 {self.name} background thread started.")

    def stop(self):
        """Stop the background watcher thread."""
        self._running = False
        if self._thread:
            self._thread.join(timeout=2.0)
            logger.info(f"🛑 {self.name} background thread stopped.")

    def _run_loop(self):
        """Main loop that scans files periodically."""
        # Wait a moment for the database pool to be initialized by lifespan
        time.sleep(2.0)
        
        if not is_pool_ready():
            logger.error("❌ Neon DB Pool is not initialized. Watcher thread exiting.")
            return

        # Initialize LanceDB connection
        try:
            lancedb_path = self.repo_root / "python" / "valuecell" / "data" / "lancedb"
            py_dir = str(self.repo_root / "python")
            if py_dir not in sys.path:
                sys.path.insert(0, py_dir)
                
            from valuecell.knowledge.lance_db import LanceDBManager
            self.lancedb = LanceDBManager(str(lancedb_path))
            logger.info("✅ CSVWatcherService connected to LanceDB successfully.")
        except Exception as e:
            logger.error(f"❌ CSVWatcherService failed to connect to LanceDB: {e}", exc_info=True)

        # Phase 1: Startup Historical Scan (Option A)
        try:
            logger.info("📅 Starting Option A: Initial scan of all historical CSV files...")
            self._scan_and_load_all()
            logger.info("✅ Option A complete: Historical files successfully loaded/aligned.")
        except Exception as e:
            logger.error(f"❌ Error during initial historical scan: {e}", exc_info=True)

        # Option B: Active Watcher Loop (periodically check for updates)
        logger.info(f"👀 Option B: Starting active directory watcher. Interval: {self.check_interval}s...")
        while self._running:
            try:
                self._check_for_updates()
            except Exception as e:
                logger.error(f"❌ Error checking CSV updates: {e}", exc_info=True)
            time.sleep(self.check_interval)

    def _scan_and_load_all(self):
        """Scans the directory and processes every CSV file."""
        if not self.backtest_dir.exists():
            logger.warning(f"⚠️ Directory {self.backtest_dir} does not exist. Skipping initial scan.")
            return

        # ponytail: set sync status tracking
        self.is_syncing = True
        self.sync_percent = 0
        self.sync_step = "Scanning directory..."

        # Find all relevant CSV files
        csv_files = list(self.backtest_dir.glob("*.csv"))
        valid_files = [fp for fp in csv_files if self._map_filename_to_table(fp.name)]
        self._hydrate_market_feature_cache(valid_files)
        total = len(valid_files)

        logger.info(f"🔍 Found {total} valid CSV files to sync in {self.backtest_dir}")

        if total == 0:
            self.is_syncing = False
            self.sync_percent = 100
            self.sync_step = "No files to sync"
            return

        try:
            for idx, file_path in enumerate(valid_files):
                file_name = file_path.name
                table_name = self._map_filename_to_table(file_name)

                self.sync_step = f"Syncing {file_name} ({idx + 1}/{total})"
                self.sync_percent = int((idx / total) * 100)

                # Process the file (startup scan: compare mtime/lines against csv_load_log)
                self._process_file_incrementally(file_path, table_name)

                # Cache file metadata (mtime, size, content hash) for live append vs replace detection
                stat = file_path.stat()
                self._file_metadata[file_path] = (
                    stat.st_mtime,
                    stat.st_size,
                    self._compute_file_hash(file_path),
                )
        finally:
            self.is_syncing = False
            self.sync_percent = 100
            self.sync_step = "Sync complete"

    def _hydrate_market_feature_cache(self, files: List[Path]) -> None:
        """Load recent market candles so ATR context survives watcher restarts."""
        market_tables = {
            "marketdata_xauusd_m15": "M15",
            "marketdata_xauusd_h1": "H1",
            "marketdata_xauusd_h4": "H4",
        }
        for table_name, timeframe in market_tables.items():
            matching_files = sorted(
                (path for path in files if self._map_filename_to_table(path.name) == table_name),
                key=lambda path: path.name,
            )
            if not matching_files:
                continue

            latest_file = matching_files[-1]
            with open(latest_file, "r", encoding="utf-8", errors="ignore") as handle:
                lines = handle.readlines()
            if len(lines) < 2:
                continue

            headers = [header.strip() for header in lines[0].split(",")]
            recent_rows = []
            for values in csv.reader(lines[-self.MARKET_FEATURE_CACHE_LIMIT:]):
                if len(values) < len(headers):
                    continue
                raw_row = {headers[index]: values[index] for index in range(len(headers))}
                parsed_row = self._parse_row_by_table(raw_row, table_name, latest_file.name)
                if parsed_row:
                    recent_rows.append(parsed_row)
            self._market_feature_rows[timeframe] = recent_rows[-self.MARKET_FEATURE_CACHE_LIMIT:]

    @staticmethod
    def _compute_file_hash(file_path: Path, max_bytes: Optional[int] = None) -> str:
        """Stream SHA-256 hash of a file (or its first max_bytes bytes)."""
        hasher = hashlib.sha256()
        remaining = max_bytes
        with open(file_path, "rb") as handle:
            while True:
                chunk_size = 65536 if remaining is None else min(65536, remaining)
                if chunk_size <= 0:
                    break
                chunk = handle.read(chunk_size)
                if not chunk:
                    break
                hasher.update(chunk)
                if remaining is not None:
                    remaining -= len(chunk)
        return hasher.hexdigest()

    def _check_for_updates(self):
        """Scans directory and checks if mtime or size of any file has changed."""
        if not self.backtest_dir.exists():
            return

        csv_files = list(self.backtest_dir.glob("*.csv"))
        for file_path in csv_files:
            file_name = file_path.name
            table_name = self._map_filename_to_table(file_name)
            if not table_name:
                continue

            stat = file_path.stat()
            mtime = stat.st_mtime
            size = stat.st_size

            # Get cached values: (mtime, size, sha256)
            cached = self._file_metadata.get(file_path)

            if cached is None or cached[0] != mtime or cached[1] != size:
                force_replace = False
                if cached is not None and len(cached) == 3:
                    prev_size, prev_hash = cached[1], cached[2]
                    if size < prev_size:
                        force_replace = True
                    elif size == prev_size:
                        curr_hash = self._compute_file_hash(file_path)
                        if curr_hash == prev_hash:
                            self._file_metadata[file_path] = (mtime, size, curr_hash)
                            continue
                        force_replace = True
                    else:
                        # File grew: pure append only if first prev_size bytes are identical
                        prefix_hash = self._compute_file_hash(file_path, max_bytes=prev_size)
                        if prefix_hash != prev_hash:
                            force_replace = True

                mode_label = "REPLACED" if force_replace else "MODIFIED"
                logger.info(f"🔔 File {mode_label}: {file_name}. Processing...")
                self._process_file_incrementally(file_path, table_name, force_replace=force_replace)
                new_stat = file_path.stat()
                self._file_metadata[file_path] = (
                    new_stat.st_mtime,
                    new_stat.st_size,
                    self._compute_file_hash(file_path),
                )

    def _map_filename_to_table(self, filename: str) -> Optional[str]:
        """Maps MT5 exported CSV file prefix to Neon table name (without dates)."""
        fn_lower = filename.lower()
        if fn_lower.startswith("llhhbosdata_xauusd"):
            return "llhhbosdata_xauusd"
        elif fn_lower.startswith("backtest_results_xauusd"):
            return "backtest_results_xauusd"
        elif fn_lower.startswith("marketdata_xauusd_m15"):
            return "marketdata_xauusd_m15"
        elif fn_lower.startswith("marketdata_xauusd_m1_") or fn_lower == "marketdata_xauusd_m1.csv":
            return "marketdata_xauusd_m1"
        elif fn_lower.startswith("marketdata_xauusd_m5_") or fn_lower == "marketdata_xauusd_m5.csv":
            return "marketdata_xauusd_m5"
        elif fn_lower.startswith("marketdata_xauusd_m30_") or fn_lower == "marketdata_xauusd_m30.csv":
            return "marketdata_xauusd_m30"
        elif fn_lower.startswith("marketdata_xauusd_h1"):
            return "marketdata_xauusd_h1"
        elif fn_lower.startswith("marketdata_xauusd_h4"):
            return "marketdata_xauusd_h4"
        elif fn_lower.startswith("sessionzone_xauusd"):
            return "sessionzone_xauusd"
        return None

    def _get_load_state(self, filename: str) -> Tuple[int, Optional[float], Optional[str]]:
        """Query csv_load_log for (rows_loaded, loaded_at_utc_epoch, status)."""
        try:
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT rows_loaded,
                               EXTRACT(EPOCH FROM (loaded_at AT TIME ZONE 'UTC')),
                               status
                        FROM csv_load_log
                        WHERE filename = %s
                        """,
                        (filename,),
                    )
                    row = cur.fetchone()
                    if not row:
                        return 0, None, None
                    return int(row[0] or 0), (float(row[1]) if row[1] is not None else None), row[2]
        except Exception as e:
            logger.error(f"Error fetching load state for {filename}: {e}")
            return 0, None, None

    def _get_last_processed_line(self, filename: str) -> int:
        """Query csv_load_log to get the last line processed for this file."""
        rows_loaded, _, _ = self._get_load_state(filename)
        return rows_loaded

    def _save_last_processed_line(self, filename: str, rows: int, cur=None):
        """Upsert the csv_load_log to update the last line processed."""
        sql = """
            INSERT INTO csv_load_log (filename, file_date, rows_loaded, loaded_at, status, error_message)
            VALUES (%s, %s, %s, (NOW() AT TIME ZONE 'UTC'), 'success', NULL)
            ON CONFLICT (filename) DO UPDATE
            SET rows_loaded = EXCLUDED.rows_loaded,
                loaded_at = (NOW() AT TIME ZONE 'UTC'),
                status = 'success',
                error_message = NULL
        """
        params = (filename, datetime.now().date(), rows)
        if cur is not None:
            cur.execute(sql, params)
            return
        try:
            with get_db_conn() as conn:
                with conn.cursor() as local_cur:
                    local_cur.execute(sql, params)
                conn.commit()
        except Exception as e:
            logger.error(f"Error updating csv_load_log for {filename}: {e}")

    def _market_anchor_matches_db(
        self,
        table_name: str,
        filename: str,
        anchor_row: Dict[str, Any],
    ) -> bool:
        """Verify whether the last previously loaded market candle still matches NeonDB."""
        if table_name not in self.ALLOWED_TABLES:
            return False
        try:
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f"""
                        SELECT open, high, low, close, volume, spread, ema200
                        FROM {table_name}
                        WHERE time = %s
                        LIMIT 1
                        """,
                        (anchor_row["time"],),
                    )
                    db_row = cur.fetchone()
                    if not db_row:
                        return False
                    csv_vals = (
                        round(float(anchor_row["open"]), 2),
                        round(float(anchor_row["high"]), 2),
                        round(float(anchor_row["low"]), 2),
                        round(float(anchor_row["close"]), 2),
                        int(anchor_row["volume"]),
                        int(anchor_row["spread"]),
                        round(float(anchor_row["ema200"] or 0.0), 2),
                    )
                    db_vals = (
                        round(float(db_row[0]), 2),
                        round(float(db_row[1]), 2),
                        round(float(db_row[2]), 2),
                        round(float(db_row[3]), 2),
                        int(db_row[4]),
                        int(db_row[5]),
                        round(float(db_row[6] or 0.0), 2),
                    )
                    return csv_vals == db_vals
        except Exception as e:
            logger.warning(f"Anchor check failed for {filename}: {e}")
            return False

    def _process_file_incrementally(
        self,
        file_path: Path,
        table_name: str,
        force_replace: bool = False,
    ):
        """Reads new rows from file (or performs atomic clean replace if file was overwritten)."""
        if table_name not in self.ALLOWED_TABLES:
            logger.warning(f"Skipping unsupported table '{table_name}' for {file_path.name}")
            return

        filename = file_path.name
        last_line, loaded_epoch, last_status = self._get_load_state(filename)
        file_mtime = file_path.stat().st_mtime
        file_newer_than_load = (
            loaded_epoch is not None
            and file_mtime > (loaded_epoch + self.MTIME_TOLERANCE_SECONDS)
        )

        try:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                lines = f.readlines()

            total_lines = len(lines)
            header_idx = 1 if table_name == "llhhbosdata_xauusd" else 0
            if total_lines <= header_idx + 1:
                return

            headers = [h.strip() for h in lines[header_idx].split(",")]

            replace_file = force_replace
            if last_line == 0 or last_status != "success":
                replace_file = True
            elif total_lines < last_line:
                logger.info(
                    f"🔄 File {filename} was truncated/replaced "
                    f"(total lines {total_lines} < last loaded {last_line}). Clean replacing..."
                )
                replace_file = True
            elif total_lines == last_line:
                if not replace_file and not file_newer_than_load:
                    return
                logger.info(
                    f"🔄 File {filename} overwritten with same line count ({total_lines}). Clean replacing..."
                )
                replace_file = True
            elif file_newer_than_load and not replace_file:
                if table_name in self.REPLACE_ON_MTIME_TABLES:
                    logger.info(
                        f"🔄 Backtest/structure file {filename} modified on disk. Clean replacing..."
                    )
                    replace_file = True
                else:
                    # MarketData grew while watcher was offline: verify anchor row to distinguish append vs replace
                    anchor_raw = next(csv.reader([lines[last_line - 1]]), [])
                    if len(anchor_raw) >= len(headers):
                        anchor_dict = {headers[i]: anchor_raw[i] for i in range(len(headers))}
                        anchor_parsed = self._parse_row_by_table(anchor_dict, table_name, filename)
                        if not anchor_parsed or not self._market_anchor_matches_db(
                            table_name, filename, anchor_parsed
                        ):
                            logger.info(
                                f"🔄 MarketData file {filename} anchor mismatch. Clean replacing..."
                            )
                            replace_file = True

            start_idx = (header_idx + 1) if replace_file else max(last_line, header_idx + 1)
            new_lines = lines[start_idx:]
            if not new_lines:
                return

            reader = csv.reader(new_lines)
            parsed_rows = []
            for row in reader:
                if not row or len(row) < len(headers):
                    continue
                row_dict = {headers[i]: row[i] for i in range(len(headers))}
                parsed_row = self._parse_row_by_table(row_dict, table_name, filename)
                if parsed_row:
                    parsed_rows.append(parsed_row)

            if parsed_rows:
                neon_rows = parsed_rows
                if table_name.startswith("marketdata_xauusd_"):
                    neon_rows = self._route_archived_marketdata_rows(table_name, parsed_rows)

                if neon_rows:
                    action = "Clean replacing" if replace_file else "Loading"
                    logger.info(f"📥 {action} {len(neon_rows)} rows from {filename} into {table_name}...")
                    self._bulk_insert_rows(
                        neon_rows,
                        table_name,
                        replace_filename=filename if replace_file else None,
                        log_filename=filename,
                        log_total_lines=total_lines,
                    )
                else:
                    self._save_last_processed_line(filename, total_lines)
                self._sync_to_lancedb_from_neondb(parsed_rows, table_name)
            else:
                self._save_last_processed_line(filename, total_lines)

        except Exception as e:
            logger.error(f"❌ Failed to parse/load CSV {filename}: {e}", exc_info=True)
            try:
                with get_db_conn() as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            INSERT INTO csv_load_log (filename, file_date, rows_loaded, loaded_at, status, error_message)
                            VALUES (%s, %s, %s, (NOW() AT TIME ZONE 'UTC'), 'error', %s)
                            ON CONFLICT (filename) DO UPDATE
                            SET status = 'error',
                                error_message = EXCLUDED.error_message,
                                loaded_at = (NOW() AT TIME ZONE 'UTC')
                            """,
                            (filename, datetime.now().date(), last_line, str(e)),
                        )
                    conn.commit()
            except Exception:
                pass

    def _route_archived_marketdata_rows(
        self,
        table_name: str,
        parsed_rows: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        """Route closed-month rows that already have a published MinIO archive to MinIO revision; keep active/unarchived rows for NeonDB."""
        from app.services.candle_store import get_candle_store

        candle_store = get_candle_store()
        if not candle_store.minio_configured:
            return parsed_rows

        tf = table_name.replace("marketdata_xauusd_", "").upper()
        active_ym = candle_store._active_month()
        by_month: Dict[Tuple[int, int], List[Dict[str, Any]]] = {}
        for row in parsed_rows:
            ts = row.get("time")
            if ts is None:
                continue
            by_month.setdefault((ts.year, ts.month), []).append(row)

        neon_rows: List[Dict[str, Any]] = []
        for (y, m), month_rows in sorted(by_month.items()):
            if (y, m) < active_ym and candle_store._archive_exists(tf, y, m):
                candle_store.upsert_archived_month_rows(tf, y, m, month_rows)
            else:
                neon_rows.extend(month_rows)
        return neon_rows

    def _parse_row_by_table(self, row: Dict[str, str], table_name: str, filename: str) -> Optional[Dict[str, Any]]:
        """Parses a raw CSV row string dictionary into structured SQL field values."""
        try:
            if table_name == "llhhbosdata_xauusd":
                time_val = parse_datetime(row.get("Time"))
                if not time_val:
                    return None
                return {
                    "type": row.get("Type", "").strip(),
                    "direction_action": row.get("Direction/Action", "").strip(),
                    "price": parse_float(row.get("Price")),
                    "time": time_val,
                    "timeframe": row.get("Timeframe", "").strip(),
                    "status": row.get("Status", "").strip(),
                    "previous_price": parse_float(row.get("PreviousPrice")),
                    "previous_time": parse_datetime(row.get("PreviousTime")),
                    "csv_filename": filename
                }
                
            elif table_name == "backtest_results_xauusd":
                entry_time = parse_datetime(row.get("EntryTime"))
                if not entry_time:
                    return None
                return {
                    "ticket": parse_int(row.get("Ticket")),
                    "symbol": row.get("Symbol", "XAUUSD").strip(),
                    "type": row.get("Type", "").strip(),
                    "entry_structure": row.get("EntryStructure", "").strip(),
                    "close_type": row.get("CloseType", "").strip(),
                    "entry_price": parse_float(row.get("EntryPrice")),
                    "exit_price": parse_float(row.get("ExitPrice")),
                    "sl": parse_float(row.get("SL")),
                    "tp": parse_float(row.get("TP")),
                    "profit": parse_float(row.get("Profit")),
                    "spread_cost": parse_float(row.get("Spread_Cost")),
                    "commission": parse_float(row.get("Commission")),
                    "swap": parse_float(row.get("Swap")),
                    "net_profit": parse_float(row.get("Net_Profit")),
                    "session": row.get("Session", "").strip(),
                    "session_isdst": row.get("Session_IsDST", "NO").strip(),
                    "entry_time": entry_time,
                    "exit_time": parse_datetime(row.get("ExitTime")),
                    "lot_size": parse_float(row.get("LotSize")),
                    "magic_number": parse_int(row.get("MagicNumber")),
                    "timeframe": row.get("Timeframe", "M15").strip(),
                    "status": row.get("Status", "").strip(),
                    "reject_reason": row.get("Reject_Reason", "").strip(),
                    "body_ratio": parse_float(row.get("BodyRatio")),
                    "body_ratio_min": parse_float(row.get("BodyRatioMin")),
                    "body_ratio_passed": row.get("BodyRatioPassed", "NO").strip(),
                    "body_ratio_mode": row.get("BodyRatioMode", "").strip(),
                    "initial_sl": parse_float(row.get("InitialSL")),
                    "initial_tp": parse_float(row.get("InitialTP")),
                    "final_sl": parse_float(row.get("FinalSL")),
                    "final_tp": parse_float(row.get("FinalTP")),
                    "initial_risk_points": parse_int(row.get("InitialRiskPoints")),
                    "initial_reward_points": parse_int(row.get("InitialRewardPoints")),
                    "final_risk_points": parse_int(row.get("FinalRiskPoints")),
                    "final_reward_points": parse_int(row.get("FinalRewardPoints")),
                    "trailing_modified": row.get("TrailingModified", "NO").strip(),
                    "trailing_count": parse_int(row.get("TrailingCount")),
                    "tp_expanded": row.get("TPExpanded", "NO").strip(),
                    "tp_expand_count": parse_int(row.get("TPExpandCount")),
                    "max_favorable_points": parse_int(row.get("MaxFavorablePoints")),
                    "max_adverse_points": parse_int(row.get("MaxAdversePoints")),
                    "close_reason": row.get("CloseReason", "").strip(),
                    "csv_filename": filename
                }
                
            elif table_name in ("marketdata_xauusd_m1", "marketdata_xauusd_m5", "marketdata_xauusd_m15", "marketdata_xauusd_m30", "marketdata_xauusd_h1", "marketdata_xauusd_h4"):
                time_val = parse_datetime(row.get("Time"))
                if not time_val:
                    return None
                return {
                    "time": time_val,
                    "open": parse_float(row.get("Open")),
                    "high": parse_float(row.get("High")),
                    "low": parse_float(row.get("Low")),
                    "close": parse_float(row.get("Close")),
                    "volume": parse_int(row.get("Volume")),
                    "spread": parse_int(row.get("Spread")),
                    "ema200": parse_float(row.get("EMA200")),
                }
                
            elif table_name == "sessionzone_xauusd":
                start_time = parse_datetime(row.get("StartTime"))
                if not start_time:
                    return None
                return {
                    "start_time": start_time,
                    "end_time": parse_datetime(row.get("EndTime")),
                    "duration_bars": parse_int(row.get("DurationBars")),
                    "session": row.get("Session", "").strip(),
                    "status": row.get("Status", "").strip(),
                    "is_dst": row.get("IsDST", "NO").strip(),
                    "open_price": parse_float(row.get("OpenPrice")),
                    "high_price": parse_float(row.get("HighPrice")),
                    "low_price": parse_float(row.get("LowPrice")),
                    "close_price": parse_float(row.get("ClosePrice")),
                    "range_points": parse_int(row.get("RangePoints")),
                    "csv_filename": filename
                }
        except Exception as e:
            logger.warning(f"Error parsing row from {filename}: {e}")
            return None
        return None

    def _bulk_insert_rows(
        self,
        rows: List[Dict[str, Any]],
        table_name: str,
        replace_filename: Optional[str] = None,
        log_filename: Optional[str] = None,
        log_total_lines: Optional[int] = None,
    ):
        """Bulk inserts list of parsed rows into Neon Postgres (with optional atomic replace)."""
        if not rows:
            return
        if table_name not in self.ALLOWED_TABLES:
            raise ValueError(f"Unsupported table: {table_name}")

        columns = list(rows[0].keys())
        query = f"""
            INSERT INTO {table_name} ({', '.join(columns)})
            VALUES %s
        """

        if table_name == "llhhbosdata_xauusd":
            query += " ON CONFLICT (time, timeframe, type, price) DO NOTHING"
        elif table_name == "backtest_results_xauusd":
            query += " ON CONFLICT (entry_time, ticket, type) DO NOTHING"
        elif table_name.startswith("marketdata_xauusd_"):
            query += " ON CONFLICT (time) DO NOTHING"
        elif table_name == "sessionzone_xauusd":
            query += " ON CONFLICT (start_time, session) DO NOTHING"

        values = [tuple(row[col] for col in columns) for row in rows]

        try:
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    if replace_filename:
                        if table_name.startswith("marketdata_xauusd_"):
                            times = [row["time"] for row in rows if row.get("time") is not None]
                            if times:
                                cur.execute(
                                    f"DELETE FROM {table_name} WHERE time >= %s AND time <= %s",
                                    (min(times), max(times)),
                                )
                                logger.info(
                                    f"🧹 Deleted {cur.rowcount} stale rows from '{table_name}' "
                                    f"for {replace_filename} ({min(times)} .. {max(times)})"
                                )
                        else:
                            cur.execute(
                                f"DELETE FROM {table_name} WHERE csv_filename = %s",
                                (replace_filename,),
                            )
                            logger.info(
                                f"🧹 Deleted {cur.rowcount} stale rows from '{table_name}' for {replace_filename}"
                            )
                    execute_values(cur, query, values, page_size=2000)
                    if log_filename is not None and log_total_lines is not None:
                        self._save_last_processed_line(log_filename, log_total_lines, cur=cur)
                conn.commit()
            logger.info(f"✅ Loaded {len(rows)} records into table '{table_name}'")
        except Exception as e:
            logger.error(f"❌ Failed to bulk insert into {table_name}: {e}")
            raise e

    def _sync_to_lancedb_from_neondb(self, parsed_rows: List[Dict[str, Any]], table_name: str):
        """Option B: Push recently parsed records directly to LanceDB in high-speed memory batch."""
        if not self.lancedb or not parsed_rows:
            return
            
        try:
            market_timeframes = {
                "marketdata_xauusd_m15": "M15",
                "marketdata_xauusd_h1": "H1",
                "marketdata_xauusd_h4": "H4",
            }
            if table_name in market_timeframes:
                timeframe = market_timeframes[table_name]
                self._market_feature_rows[timeframe].extend(parsed_rows)
                self._market_feature_rows[timeframe].sort(key=lambda row: row["time"])
                self._market_feature_rows[timeframe] = self._market_feature_rows[timeframe][
                    -self.MARKET_FEATURE_CACHE_LIMIT:
                ]

            elif table_name == "llhhbosdata_xauusd":
                py_dir = str(self.repo_root / "python")
                if py_dir not in sys.path:
                    sys.path.insert(0, py_dir)
                from valuecell.knowledge.historical_market_features import (
                    build_market_feature_frame,
                    extract_historical_market_features,
                )

                market_frames = {
                    timeframe: build_market_feature_frame(pd.DataFrame(rows))
                    for timeframe, rows in self._market_feature_rows.items()
                }
                logger.info(f"🔄 Fast sync {len(parsed_rows)} structures to LanceDB...")
                patterns_to_add = []
                for row in parsed_rows:
                    s_type = str(row.get("type", "")).strip()
                    s_dir = str(row.get("direction_action", "")).strip()
                    s_time = row.get("time")
                    s_price = row.get("price") or 0.0
                    s_tf = str(row.get("timeframe", "M15")).strip()
                    if not s_time:
                        continue
                        
                    is_bullish = 'BULL' in s_dir.upper() or 'HH' in s_type.upper()
                    event_type = "BoS"
                    if "choch" in s_type.lower():
                        event_type = "CHoCH"
                    elif "hh" in s_type.lower():
                        event_type = "HH"
                    elif "ll" in s_type.lower():
                        event_type = "LL"
                        
                    direction = "Bullish" if is_bullish else "Bearish"
                    hour = s_time.hour
                    if 8 <= hour < 13:
                        norm_session = "London"
                    elif 13 <= hour < 22:
                        norm_session = "NewYork"
                    else:
                        norm_session = "Asia"

                    market_features = extract_historical_market_features(
                        event_time=pd.Timestamp(s_time),
                        structure_price=float(s_price),
                        entry_price=None,
                        m15=market_frames["M15"],
                        h1=market_frames["H1"],
                        h4=market_frames["H4"],
                    )
                        
                    pattern_dict = {
                        "timestamp": s_time.isoformat(),
                        "symbol": "XAUUSD",
                        "timeframe": s_tf,
                        "event_type": event_type,
                        "direction": direction,
                        "price": float(s_price),
                        "ema200": float(s_price),
                        "session": norm_session,
                        "prior_choch": False,
                        "outcome": "PENDING",
                        "profit_pips": 0.0,
                        "duration_minutes": None,
                        **market_features,
                    }
                    patterns_to_add.append(pattern_dict)
                
                if patterns_to_add:
                    self.lancedb.add_structure_patterns_batch(patterns_to_add)
                    logger.info(f"✅ Fast synced {len(patterns_to_add)} structures to LanceDB")
                                
            elif table_name == "backtest_results_xauusd":
                logger.info(f"🔄 Fast sync {len(parsed_rows)} trade outcomes to LanceDB...")
                trades_to_add = []
                for row in parsed_rows:
                    t_entry = row.get("entry_time")
                    if not t_entry:
                        continue
                    t_exit = row.get("exit_time")
                    ticket = row.get("ticket") or 0
                    t_type = str(row.get("type", "")).strip()
                    entry_pr = float(row.get("entry_price") or 0)
                    exit_pr = float(row.get("exit_price") or 0)
                    net_profit = float(row.get("net_profit") or 0)
                    status = str(row.get("status", "")).strip()
                    session = str(row.get("session", "")).strip()
                    
                    pips = 0.0
                    if status.upper() != "REJECTED":
                        if t_type == "BUY":
                            pips = (exit_pr - entry_pr) * 10.0
                        else:
                            pips = (entry_pr - exit_pr) * 10.0
                        outcome = "WIN" if net_profit > 0 else "LOSS"
                    else:
                        outcome = "REJECTED"
                        
                    duration_minutes = 0
                    if t_exit and t_entry:
                        try:
                            duration_minutes = int((t_exit - t_entry).total_seconds() / 60)
                        except Exception:
                            duration_minutes = 0
                            
                    raw_structure_event = str(row.get("entry_structure", "")).strip()
                    structure_event = ""
                    for candidate_event in ("CHoCH", "BoS", "HH", "LL"):
                        if raw_structure_event.lower().startswith(candidate_event.lower()):
                            structure_event = candidate_event
                            break
                    
                    trade_dict = {
                        "ticket": int(ticket),
                        "timestamp": t_entry.isoformat(),
                        "symbol": "XAUUSD",
                        "type": t_type,
                        "entry_price": entry_pr,
                        "exit_price": exit_pr,
                        "profit_pips": round(pips, 2),
                        "duration_minutes": duration_minutes,
                        "outcome": outcome,
                        "structure_event": structure_event or "Unknown",
                        "session": self._normalize_session(session),
                        "consensus_score": 0.80,
                        "body_ratio": float(row["body_ratio"]) if row.get("body_ratio") is not None else None,
                        "body_ratio_min": float(row["body_ratio_min"]) if row.get("body_ratio_min") is not None else None,
                        "body_ratio_passed": row.get("body_ratio_passed", "NO"),
                        "body_ratio_mode": row.get("body_ratio_mode", ""),
                        "initial_sl": float(row["initial_sl"]) if row.get("initial_sl") is not None else None,
                        "initial_tp": float(row["initial_tp"]) if row.get("initial_tp") is not None else None,
                        "final_sl": float(row["final_sl"]) if row.get("final_sl") is not None else None,
                        "final_tp": float(row["final_tp"]) if row.get("final_tp") is not None else None,
                        "initial_risk_points": row.get("initial_risk_points"),
                        "initial_reward_points": row.get("initial_reward_points"),
                        "final_risk_points": row.get("final_risk_points"),
                        "final_reward_points": row.get("final_reward_points"),
                        "trailing_modified": row.get("trailing_modified", "NO"),
                        "trailing_count": row.get("trailing_count", 0),
                        "tp_expanded": row.get("tp_expanded", "NO"),
                        "tp_expand_count": row.get("tp_expand_count", 0),
                        "max_favorable_points": row.get("max_favorable_points", 0),
                        "max_adverse_points": row.get("max_adverse_points", 0),
                        "close_reason": row.get("close_reason", "")
                    }
                    trades_to_add.append(trade_dict)

                    self.lancedb.enrich_structure_pattern_from_trade({
                        "entry_time": t_entry,
                        "exit_time": t_exit,
                        "timeframe": str(row.get("timeframe", "M15")).strip(),
                        "type": t_type,
                        "entry_structure": structure_event,
                        "entry_price": entry_pr,
                        "exit_price": exit_pr,
                        "outcome": outcome,
                        "net_profit": net_profit if status.upper() != "REJECTED" else None,
                        "profit_pips": round(pips, 2),
                        "duration_minutes": duration_minutes if t_exit else None,
                        "close_reason": str(row.get("close_reason", "")).strip(),
                        "reject_reason_raw": str(row.get("reject_reason", "")).strip(),
                    })
                    
                if trades_to_add:
                    self.lancedb.add_trade_outcomes_batch(trades_to_add)
                    logger.info(f"✅ Fast synced {len(trades_to_add)} trades to LanceDB")
                    
                with get_db_conn() as conn:
                    with conn.cursor() as cur:
                        self._recalculate_session_patterns(cur)

            # Trigger hybrid orchestrator run only during live incremental watch (not bulk sync)
            if not getattr(self, "is_syncing", False):
                should_trigger = False
                if table_name == "llhhbosdata_xauusd":
                    trigger_types = ["CHOCH", "HH", "LL", "BOS"]
                    for row in parsed_rows:
                        row_type = str(row.get("type", "")).upper()
                        if any(t in row_type for t in trigger_types):
                            should_trigger = True
                            break
                elif table_name == "backtest_results_xauusd":
                    should_trigger = True

                if should_trigger:
                    try:
                        logger.info(f"⚡ Live event in {table_name}. Executing orchestrator decision...")
                        from app.services.orchestrator_service import run_orchestrator_from_db
                        run_orchestrator_from_db("XAUUSD")
                    except Exception as trigger_err:
                        logger.warning(f"⚠️ Failed to trigger orchestrator: {trigger_err}")
                        
        except Exception as e:
            logger.error(f"❌ Failed to sync to LanceDB: {e}", exc_info=True)

    def _normalize_session(self, raw_session: str) -> str:
        if not isinstance(raw_session, str):
            return "London"
        raw_lower = raw_session.lower()
        if "london" in raw_lower:
            return "London"
        elif "newyork" in raw_lower or "new_york" in raw_lower:
            return "NewYork"
        elif "asia" in raw_lower or "tokyo" in raw_lower or "sydney" in raw_lower:
            return "Asia"
        return "London"

    def _recalculate_session_patterns(self, cur):
        """Recalculate stats per session and update LanceDB session_patterns table."""
        if not self.lancedb:
            return
            
        logger.info("🔄 Recalculating session patterns in LanceDB...")
        try:
            cur.execute("""
                SELECT 
                    session,
                    COUNT(*) as total_trades,
                    SUM(CASE WHEN net_profit > 0 THEN 1 ELSE 0 END) as wins,
                    AVG(CASE WHEN type = 'BUY' THEN (exit_price - entry_price)*10.0 ELSE (entry_price - exit_price)*10.0 END) as avg_profit_pips
                FROM backtest_results_xauusd
                GROUP BY session
            """)
            rows = cur.fetchall()
            
            sessions_data = []
            for r in rows:
                session_name, total, wins, avg_profit = r
                if not session_name:
                    continue
                norm_name = self._normalize_session(session_name)
                win_rate = float(wins) / float(total) if total > 0 else 0.50
                
                cur.execute("""
                    SELECT s.type
                    FROM backtest_results_xauusd r
                    JOIN llhhbosdata_xauusd s ON s.timeframe = r.timeframe AND s.time <= r.entry_time AND s.time >= r.entry_time - interval '1 hour'
                    WHERE r.session = %s
                    GROUP BY s.type
                    ORDER BY COUNT(*) DESC
                    LIMIT 1
                """, (session_name,))
                s_row = cur.fetchone()
                best_event = "BoS"
                if s_row:
                    raw_type = str(s_row[0]).strip()
                    if "choch" in raw_type.lower():
                        best_event = "CHoCH"
                    elif "hh" in raw_type.lower():
                        best_event = "HH"
                    elif "ll" in raw_type.lower():
                        best_event = "LL"
                        
                sessions_data.append({
                    "id": f"session_{norm_name}",
                    "session": norm_name,
                    "date": datetime.now().date().isoformat(),
                    "win_rate": float(win_rate),
                    "avg_profit_pips": float(avg_profit or 0.0),
                    "total_trades": int(total),
                    "best_event_type": best_event,
                    "vector": [0.0] * 4
                })
                
            if sessions_data:
                self.lancedb.clear_collection("session_patterns")
                table_sp = self.lancedb.db.open_table("session_patterns")
                table_sp.add(sessions_data)
                logger.info("✅ LanceDB session_patterns updated successfully.")
        except Exception as e:
            logger.error(f"❌ Failed to recalculate session patterns: {e}", exc_info=True)
