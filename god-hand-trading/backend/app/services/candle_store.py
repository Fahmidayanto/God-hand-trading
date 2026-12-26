"""Unified candle reader combining NeonDB (active month) and MinIO Parquet archives (closed months)."""

from __future__ import annotations

import logging
import re
import threading
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any, Callable, Dict, Iterable, List, Optional, Tuple

import pandas as pd
import pyarrow.parquet as pq
from pyarrow import fs as pafs

from app.config import get_settings
from app.core.database import get_db_conn

logger = logging.getLogger(__name__)

TIMEFRAME_TABLES: Dict[str, str] = {
    "M1": "marketdata_xauusd_m1",
    "M5": "marketdata_xauusd_m5",
    "M15": "marketdata_xauusd_m15",
    "M30": "marketdata_xauusd_m30",
    "H1": "marketdata_xauusd_h1",
    "H4": "marketdata_xauusd_h4",
}

MINIO_TIMEFRAMES = frozenset({"M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"})

SYMBOL_ALIASES: Dict[str, str] = {
    "XAUUSD": "XAUUSD",
    "EURUSD": "EURUSD",
    "EURUSD.SML": "EURUSD",
}

SYMBOL_DECIMALS: Dict[str, int] = {
    "XAUUSD": 2,
    "EURUSD": 5,
}


def normalize_symbol(symbol: str) -> str:
    cleaned = str(symbol or "").strip().upper()
    mapped = SYMBOL_ALIASES.get(cleaned)
    if not mapped:
        raise ValueError(f"Unsupported symbol: {symbol!r}")
    return mapped


def symbol_decimals(symbol: str) -> int:
    return SYMBOL_DECIMALS[normalize_symbol(symbol)]

CANDLE_COLUMNS = ("time", "open", "high", "low", "close", "volume", "spread", "ema200")
_MONTH_KEY_RE = re.compile(r"year=(\d{4})/month=(\d{2})/candles\.parquet$")


class CandleArchiveError(RuntimeError):
    """Raised when historical candle archive in MinIO cannot be accessed."""


def month_start(dt: datetime) -> datetime:
    return datetime(dt.year, dt.month, 1)


def next_month_start(year: int, month: int) -> datetime:
    return datetime(year + 1, 1, 1) if month == 12 else datetime(year, month + 1, 1)


def prev_month(year: int, month: int) -> Tuple[int, int]:
    return (year - 1, 12) if month == 1 else (year, month - 1)


def iter_months(start_dt: datetime, end_dt_excl: datetime) -> List[Tuple[int, int]]:
    """Return ordered (year, month) tuples overlapped by [start_dt, end_dt_excl)."""
    if end_dt_excl <= start_dt:
        return []
    months: List[Tuple[int, int]] = []
    y, m = start_dt.year, start_dt.month
    while datetime(y, m, 1) < end_dt_excl:
        months.append((y, m))
        nxt = next_month_start(y, m)
        y, m = nxt.year, nxt.month
    return months


def archive_object_path(
    bucket: str,
    timeframe: str,
    year: int,
    month: int,
    symbol: str = "XAUUSD",
) -> str:
    tf = timeframe.upper()
    return f"{bucket}/candles/symbol={symbol}/timeframe={tf}/year={year}/month={month:02d}/candles.parquet"


def _normalize_row(
    ts: Any,
    open_: Any,
    high: Any,
    low: Any,
    close: Any,
    volume: Any,
    spread: Any,
    ema200: Any,
    decimals: int = 2,
) -> Dict[str, Any]:
    if isinstance(ts, pd.Timestamp):
        ts = ts.to_pydatetime()
    if getattr(ts, "tzinfo", None) is not None:
        ts = ts.replace(tzinfo=None)
    return {
        "time": ts,
        "open": round(float(open_), decimals),
        "high": round(float(high), decimals),
        "low": round(float(low), decimals),
        "close": round(float(close), decimals),
        "volume": int(volume) if volume is not None and not pd.isna(volume) else 0,
        "spread": int(spread) if spread is not None and not pd.isna(spread) else 4,
        "ema200": round(float(ema200), decimals) if ema200 is not None and not pd.isna(ema200) else None,
    }


def _df_to_normalized_rows(df: pd.DataFrame, decimals: int = 2) -> List[Dict[str, Any]]:
    if df.empty:
        return []
    try:
        times = pd.to_datetime(df["time"]).dt.tz_localize(None).dt.to_pydatetime().tolist()
    except (TypeError, ValueError):
        times = []
        for value in df["time"]:
            if isinstance(value, pd.Timestamp):
                value = value.to_pydatetime()
            if getattr(value, "tzinfo", None) is not None:
                value = value.replace(tzinfo=None)
            times.append(value)
    opens = df["open"].astype("float64").round(decimals).tolist()
    highs = df["high"].astype("float64").round(decimals).tolist()
    lows = df["low"].astype("float64").round(decimals).tolist()
    closes = df["close"].astype("float64").round(decimals).tolist()
    volumes = df["volume"].fillna(0).astype("int64").tolist()
    spreads = df["spread"].fillna(4).astype("int64").tolist()
    ema_series = df["ema200"].astype("float64").round(decimals)
    ema_valid = ema_series.notna().tolist()
    ema_vals = ema_series.tolist()
    emas = [e if ok else None for e, ok in zip(ema_vals, ema_valid)]
    return [
        {
            "time": t,
            "open": o,
            "high": h,
            "low": l,
            "close": c,
            "volume": v,
            "spread": s,
            "ema200": e,
        }
        for t, o, h, l, c, v, s, e in zip(times, opens, highs, lows, closes, volumes, spreads, emas)
    ]


def _is_strictly_sorted(rows: List[Dict[str, Any]]) -> bool:
    return all(a["time"] < b["time"] for a, b in zip(rows, rows[1:]))


def _dedup_and_sort(rows: Iterable[Dict[str, Any]]) -> List[Dict[str, Any]]:
    ordered = list(rows)
    if _is_strictly_sorted(ordered):
        return ordered
    by_time: Dict[datetime, Dict[str, Any]] = {}
    for row in ordered:
        by_time[row["time"]] = row
    return [by_time[t] for t in sorted(by_time.keys())]


class CandleStore:
    """Reads candles from NeonDB (active month / unarchived months) and MinIO Parquet (archived closed months)."""

    def __init__(
        self,
        s3_factory: Optional[Callable[[], pafs.S3FileSystem]] = None,
        bucket: Optional[str] = None,
        now_fn: Optional[Callable[[], datetime]] = None,
    ):
        settings = get_settings()
        self.endpoint = settings.MINIO_ENDPOINT
        self.access_key = settings.MINIO_ACCESS_KEY
        self.secret_key = settings.MINIO_SECRET_KEY
        self.bucket = bucket or settings.MINIO_BUCKET or "marketdata"
        self.secure = settings.MINIO_SECURE
        self._s3_factory = s3_factory
        self._s3: Optional[pafs.S3FileSystem] = None
        self._now_fn = now_fn or datetime.now
        self._cache_lock = threading.Lock()
        self._s3_lock = threading.Lock()
        self._parquet_cache: "OrderedDict[str, Tuple[Tuple[int, int], pd.DataFrame]]" = OrderedDict()
        self._parquet_cache_max = 128
        self._month_cache: "OrderedDict[str, Tuple[Tuple[int, int], pd.DataFrame]]" = OrderedDict()
        self._month_cache_max = 64
        self._month_rows_cache: "OrderedDict[str, Tuple[Tuple[int, int, int], Tuple[List[Dict[str, Any]], bool]]]" = OrderedDict()
        self._month_rows_cache_max = 64

    @property
    def minio_configured(self) -> bool:
        return bool(self._s3_factory or (self.endpoint and self.access_key and self.secret_key))

    def _get_s3(self) -> pafs.S3FileSystem:
        with self._s3_lock:
            if self._s3 is None:
                if self._s3_factory is not None:
                    self._s3 = self._s3_factory()
                else:
                    self._s3 = pafs.S3FileSystem(
                        endpoint_override=self.endpoint,
                        scheme="https" if self.secure else "http",
                        access_key=self.access_key,
                        secret_key=self.secret_key,
                    )
            return self._s3

    def _reset_s3(self) -> None:
        with self._s3_lock:
            self._s3 = None

    def _active_month(self) -> Tuple[int, int]:
        now = self._now_fn()
        return now.year, now.month

    def _table_for(self, timeframe: str) -> str:
        tf = timeframe.upper()
        if tf not in TIMEFRAME_TABLES:
            raise ValueError(f"Unsupported timeframe: {timeframe}")
        return TIMEFRAME_TABLES[tf]

    def _validate_timeframe(self, timeframe: str) -> str:
        tf = timeframe.upper()
        if tf not in MINIO_TIMEFRAMES:
            raise ValueError(f"Unsupported timeframe: {timeframe}")
        return tf

    def _archive_exists(self, timeframe: str, year: int, month: int, symbol: str = "XAUUSD") -> bool:
        if not self.minio_configured:
            return False
        path = archive_object_path(self.bucket, timeframe, year, month, symbol)
        try:
            info = self._get_s3().get_file_info(path)
            return info.type == pafs.FileType.File
        except Exception as exc:
            self._reset_s3()
            raise CandleArchiveError(
                f"MinIO archive unavailable while checking {path}: {exc}"
            ) from exc

    @staticmethod
    def _file_version(info: pafs.FileInfo) -> Tuple[int, int]:
        return (int(getattr(info, "mtime_ns", 0) or 0), int(getattr(info, "size", 0) or 0))

    def _cache_get(
        self,
        cache: "OrderedDict[str, Tuple[Any, Any]]",
        key: str,
        version: Any,
    ) -> Any:
        with self._cache_lock:
            entry = cache.get(key)
            if entry is None or entry[0] != version:
                return None
            cache.move_to_end(key)
            return entry[1]

    def _cache_set(
        self,
        cache: "OrderedDict[str, Tuple[Any, Any]]",
        key: str,
        version: Any,
        value: Any,
        max_entries: int,
    ) -> None:
        with self._cache_lock:
            cache[key] = (version, value)
            cache.move_to_end(key)
            while len(cache) > max_entries:
                cache.popitem(last=False)

    def _read_minio_month(
        self,
        timeframe: str,
        year: int,
        month: int,
        start_dt: Optional[datetime] = None,
        end_dt_excl: Optional[datetime] = None,
        symbol: str = "XAUUSD",
    ) -> List[Dict[str, Any]]:
        loaded = self._load_minio_month(timeframe, year, month, start_dt, end_dt_excl, symbol)
        return loaded[0] if loaded is not None else []

    def _load_minio_month(
        self,
        timeframe: str,
        year: int,
        month: int,
        start_dt: Optional[datetime] = None,
        end_dt_excl: Optional[datetime] = None,
        symbol: str = "XAUUSD",
    ) -> Optional[Tuple[List[Dict[str, Any]], bool]]:
        path = archive_object_path(self.bucket, timeframe, year, month, symbol)
        decimals = symbol_decimals(symbol)
        try:
            s3 = self._get_s3()
            info = s3.get_file_info(path)
            if info.type != pafs.FileType.File:
                with self._cache_lock:
                    self._month_cache.pop(path, None)
                    self._month_rows_cache.pop(path, None)
                return None
            version = self._file_version(info)
            full_month = (start_dt is None or start_dt <= datetime(year, month, 1)) and (
                end_dt_excl is None or end_dt_excl >= next_month_start(year, month)
            )
            rows_key = (version[0], version[1], decimals)
            if full_month:
                cached = self._cache_get(self._month_rows_cache, path, rows_key)
                if cached is not None:
                    rows, sorted_ok = cached
                    return list(rows), sorted_ok
            df = self._cache_get(self._month_cache, path, version)
            if df is None:
                df = pq.read_table(
                    path,
                    filesystem=s3,
                    columns=list(CANDLE_COLUMNS),
                ).to_pandas()
                if not df.empty:
                    df["time"] = pd.to_datetime(df["time"]).dt.tz_localize(None)
                self._cache_set(self._month_cache, path, version, df, self._month_cache_max)
        except Exception as exc:
            self._reset_s3()
            raise CandleArchiveError(
                f"MinIO archive read failed for {path}: {exc}"
            ) from exc

        if df.empty:
            return [], True
        if full_month:
            rows = _df_to_normalized_rows(df, decimals=decimals)
            sorted_ok = _is_strictly_sorted(rows)
            self._cache_set(self._month_rows_cache, path, rows_key, (rows, sorted_ok), self._month_rows_cache_max)
            return list(rows), sorted_ok
        filtered = df
        if start_dt is not None:
            filtered = filtered.loc[filtered["time"] >= pd.Timestamp(start_dt)]
        if end_dt_excl is not None:
            filtered = filtered.loc[filtered["time"] < pd.Timestamp(end_dt_excl)]
        if filtered.empty:
            return [], True
        rows = _df_to_normalized_rows(filtered, decimals=decimals)
        return rows, _is_strictly_sorted(rows)

    def _read_neon_range(
        self,
        timeframe: str,
        start_dt: datetime,
        end_dt_excl: datetime,
    ) -> List[Dict[str, Any]]:
        table = self._table_for(timeframe)
        with get_db_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"""
                    SELECT time, open, high, low, close, volume, spread, ema200
                    FROM {table}
                    WHERE time >= %s AND time < %s
                    ORDER BY time ASC
                    """,
                    (start_dt, end_dt_excl),
                )
                rows = cur.fetchall()
        return [_normalize_row(*r) for r in rows]

    def fetch_candles(
        self,
        timeframe: str,
        start_time: datetime,
        end_time_excl: datetime,
        *,
        symbol: str = "XAUUSD",
    ) -> List[Dict[str, Any]]:
        """Fetch candles in [start_time, end_time_excl), reading archived closed months from MinIO and others from NeonDB."""
        norm_sym = normalize_symbol(symbol)
        tf = self._validate_timeframe(timeframe)
        if norm_sym == "XAUUSD":
            self._table_for(tf)
        months = iter_months(start_time, end_time_excl)
        if not months:
            return []

        active_ym = self._active_month()
        entries: List[Tuple[bool, int, int, datetime, datetime]] = []
        for y, m in months:
            m_start = max(start_time, datetime(y, m, 1))
            m_end = min(end_time_excl, next_month_start(y, m))
            use_minio = (norm_sym != "XAUUSD") or ((y, m) < active_ym)
            entries.append((use_minio, y, m, m_start, m_end))

        minio_indices = [i for i, entry in enumerate(entries) if entry[0]]
        minio_results: Dict[int, Optional[Tuple[List[Dict[str, Any]], bool]]] = {}
        if len(minio_indices) == 1:
            i = minio_indices[0]
            _, y, m, m_start, m_end = entries[i]
            minio_results[i] = self._load_minio_month(tf, y, m, m_start, m_end, norm_sym)
        elif len(minio_indices) > 1:
            workers = min(6, len(minio_indices))
            with ThreadPoolExecutor(max_workers=workers) as pool:
                future_map = {
                    pool.submit(
                        self._load_minio_month,
                        tf,
                        entries[i][1],
                        entries[i][2],
                        entries[i][3],
                        entries[i][4],
                        norm_sym,
                    ): i
                    for i in minio_indices
                }
                for fut, i in future_map.items():
                    minio_results[i] = fut.result()

        combined: List[Dict[str, Any]] = []
        neon_spans: List[Tuple[datetime, datetime]] = []
        already_sorted_unique = True
        prev_last_time: Optional[datetime] = None
        for i, (use_minio, _y, _m, m_start, m_end) in enumerate(entries):
            fallback_to_neon = not use_minio
            if use_minio:
                loaded = minio_results.get(i)
                if loaded is None:
                    if norm_sym == "XAUUSD":
                        fallback_to_neon = True
                    else:
                        loaded = ([], True)
                if not fallback_to_neon:
                    rows, sorted_ok = loaded
                    if not sorted_ok:
                        already_sorted_unique = False
                    if rows:
                        if prev_last_time is not None and not prev_last_time < rows[0]["time"]:
                            already_sorted_unique = False
                        prev_last_time = rows[-1]["time"]
                    combined.extend(rows)

            if fallback_to_neon:
                already_sorted_unique = False
                if neon_spans and neon_spans[-1][1] == m_start:
                    neon_spans[-1] = (neon_spans[-1][0], m_end)
                else:
                    neon_spans.append((m_start, m_end))

        for span_start, span_end in neon_spans:
            combined.extend(self._read_neon_range(tf, span_start, span_end))

        if already_sorted_unique:
            return combined
        return _dedup_and_sort(combined)

    def fetch_latest_candles(
        self,
        timeframe: str,
        limit: int,
        *,
        end_time_incl: Optional[datetime] = None,
        symbol: str = "XAUUSD",
        max_months_back: int = 24,
    ) -> List[Dict[str, Any]]:
        """Fetch the latest `limit` candles (ordered ascending), walking backward across NeonDB and MinIO if needed."""
        if limit <= 0:
            return []
        norm_sym = normalize_symbol(symbol)
        tf = self._validate_timeframe(timeframe)

        neon_rows: List[Dict[str, Any]] = []
        if norm_sym == "XAUUSD":
            table = self._table_for(tf)
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    if end_time_incl is not None:
                        cur.execute(
                            f"""
                            SELECT time, open, high, low, close, volume, spread, ema200
                            FROM {table}
                            WHERE time <= %s
                            ORDER BY time DESC
                            LIMIT %s
                            """,
                            (end_time_incl, limit),
                        )
                    else:
                        cur.execute(
                            f"""
                            SELECT time, open, high, low, close, volume, spread, ema200
                            FROM {table}
                            ORDER BY time DESC
                            LIMIT %s
                            """,
                            (limit,),
                        )
                    neon_rows = [_normalize_row(*r) for r in reversed(cur.fetchall())]

            if len(neon_rows) >= limit or not self.minio_configured:
                return neon_rows[-limit:]

        if not self.minio_configured:
            return []

        # Walk backward through MinIO months until we satisfy `limit`
        collected = list(neon_rows)
        anchor = neon_rows[0]["time"] if neon_rows else (end_time_incl or self._now_fn())
        y, m = prev_month(anchor.year, anchor.month) if neon_rows else (anchor.year, anchor.month)
        active_ym = self._active_month()

        for _ in range(max_months_back):
            if len(collected) >= limit:
                break
            can_read_minio = (norm_sym != "XAUUSD") or ((y, m) < active_ym)
            if can_read_minio:
                end_excl = (
                    min(next_month_start(y, m), datetime.fromtimestamp(end_time_incl.timestamp() + 1))
                    if end_time_incl is not None
                    else next_month_start(y, m)
                )
                loaded = self._load_minio_month(tf, y, m, datetime(y, m, 1), end_excl, norm_sym)
                if loaded is not None:
                    month_rows = loaded[0]
                    if end_time_incl is not None:
                        month_rows = [r for r in month_rows if r["time"] <= end_time_incl]
                    collected = _dedup_and_sort(month_rows + collected)
            y, m = prev_month(y, m)

        return collected[-limit:]

    def fetch_candles_around(
        self,
        timeframe: str,
        center_time: datetime,
        before: int = 50,
        after: int = 20,
        *,
        symbol: str = "XAUUSD",
        max_months_forward: int = 12,
    ) -> List[Dict[str, Any]]:
        """Fetch up to `before` candles <= center_time and `after` candles > center_time, ordered ascending."""
        norm_sym = normalize_symbol(symbol)
        tf = self._validate_timeframe(timeframe)
        before_rows = self.fetch_latest_candles(tf, before, end_time_incl=center_time, symbol=norm_sym)

        after_rows: List[Dict[str, Any]] = []
        if after > 0:
            y, m = center_time.year, center_time.month
            active_ym = self._active_month()
            for _ in range(max_months_forward):
                if len(after_rows) >= after:
                    break
                span_start = max(center_time, datetime(y, m, 1))
                span_end = next_month_start(y, m)
                if norm_sym != "XAUUSD":
                    loaded = self._load_minio_month(tf, y, m, span_start, span_end, norm_sym)
                    chunk = loaded[0] if loaded is not None else []
                elif (y, m) < active_ym:
                    loaded = self._load_minio_month(tf, y, m, span_start, span_end, norm_sym)
                    chunk = loaded[0] if loaded is not None else self._read_neon_range(tf, span_start, span_end)
                else:
                    chunk = self._read_neon_range(tf, span_start, span_end)
                after_rows.extend(r for r in chunk if r["time"] > center_time)
                if (y, m) >= active_ym:
                    break
                nxt = next_month_start(y, m)
                y, m = nxt.year, nxt.month

        return _dedup_and_sort(before_rows + after_rows[:after])

    def fetch_aggregated_candles(
        self,
        period: str,
        start_time: datetime,
        end_time_excl: datetime,
        *,
        symbol: str = "XAUUSD",
    ) -> List[Dict[str, Any]]:
        """Aggregate M15 candles into D1 ('day') or W1 ('week') buckets across MinIO + NeonDB."""
        m15 = self.fetch_candles("M15", start_time, end_time_excl, symbol=symbol)
        if not m15:
            return []
        df = pd.DataFrame(m15)
        if period == "day":
            bucket = df["time"].dt.floor("D")
        elif period == "week":
            bucket = (df["time"] - pd.to_timedelta(df["time"].dt.weekday, unit="D")).dt.floor("D")
        else:
            raise ValueError(f"Unsupported aggregation period: {period}")
        df = df.assign(bucket_time=bucket).sort_values("time")
        grouped = (
            df.groupby("bucket_time", sort=True)
            .agg(
                open=("open", "first"),
                high=("high", "max"),
                low=("low", "min"),
                close=("close", "last"),
                volume=("volume", "sum"),
                ema200=("ema200", "mean"),
                spread=("spread", "mean"),
            )
            .reset_index()
        )
        decimals = symbol_decimals(symbol)
        return [
            _normalize_row(
                r.bucket_time,
                r.open,
                r.high,
                r.low,
                r.close,
                r.volume,
                int(round(r.spread)) if not pd.isna(r.spread) else 4,
                r.ema200 if not pd.isna(r.ema200) else 0.0,
                decimals=decimals,
            )
            for r in grouped.itertuples(index=False)
        ]

    def list_available_months(
        self,
        timeframe: str = "M15",
        *,
        symbol: str = "XAUUSD",
    ) -> List[Tuple[int, int]]:
        """Return sorted unique (year, month) pairs available across NeonDB and MinIO."""
        norm_sym = normalize_symbol(symbol)
        tf = self._validate_timeframe(timeframe)
        months = set()

        if norm_sym == "XAUUSD" and tf in TIMEFRAME_TABLES:
            table = self._table_for(tf)
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f"""
                        SELECT DISTINCT EXTRACT(YEAR FROM time)::int AS y,
                                        EXTRACT(MONTH FROM time)::int AS m
                        FROM {table}
                        """
                    )
                    for y, m in cur.fetchall():
                        months.add((int(y), int(m)))

        if self.minio_configured:
            prefix = f"{self.bucket}/candles/symbol={norm_sym}/timeframe={tf}"
            try:
                infos = self._get_s3().get_file_info(pafs.FileSelector(prefix, recursive=True, allow_not_found=True))
                for info in infos:
                    if info.type != pafs.FileType.File:
                        continue
                    match = _MONTH_KEY_RE.search(info.path)
                    if match:
                        months.add((int(match.group(1)), int(match.group(2))))
            except Exception as exc:
                self._reset_s3()
                raise CandleArchiveError(
                    f"MinIO archive unavailable while listing months for {tf}: {exc}"
                ) from exc

        return sorted(months)

    def upsert_archived_month_rows(
        self,
        timeframe: str,
        year: int,
        month: int,
        incoming_rows: List[Dict[str, Any]],
        *,
        symbol: str = "XAUUSD",
    ) -> int:
        """Merge late CSV correction rows into an existing archived month Parquet in MinIO and publish after read-back verification."""
        if not incoming_rows:
            return 0
        if not self.minio_configured:
            raise CandleArchiveError("MinIO is not configured for archive revision")

        norm_sym = normalize_symbol(symbol)
        tf = self._validate_timeframe(timeframe)
        if norm_sym == "XAUUSD":
            self._table_for(tf)
        from app.services.candle_archiver import acquire_month_lock

        final_path = archive_object_path(self.bucket, tf, year, month, norm_sym)
        staging_path = final_path.replace("/candles.parquet", "/candles.staging.parquet")
        decimals = symbol_decimals(norm_sym)

        with acquire_month_lock(tf, year, month):
            existing = self._read_minio_month(tf, year, month, symbol=norm_sym) if self._archive_exists(tf, year, month, norm_sym) else []
            normalized_incoming = [
                _normalize_row(
                    r["time"],
                    r["open"],
                    r["high"],
                    r["low"],
                    r["close"],
                    r.get("volume"),
                    r.get("spread"),
                    r.get("ema200"),
                    decimals=decimals,
                )
                for r in incoming_rows
            ]
            merged = _dedup_and_sort(existing + normalized_incoming)
            df_merged = pd.DataFrame(merged)[list(CANDLE_COLUMNS)]
            df_merged["time"] = pd.to_datetime(df_merged["time"]).dt.tz_localize(None)
            for col in ("volume", "spread"):
                df_merged[col] = pd.to_numeric(df_merged[col], errors="coerce").astype("Int64")

            try:
                import pyarrow as pa

                s3 = self._get_s3()
                pq.write_table(
                    pa.Table.from_pandas(df_merged, preserve_index=False),
                    staging_path,
                    filesystem=s3,
                    compression="zstd",
                )
                df_verify = pq.read_table(staging_path, filesystem=s3, columns=list(CANDLE_COLUMNS)).to_pandas()
                if len(df_verify) != len(df_merged):
                    raise CandleArchiveError(
                        f"Staging read-back row mismatch for {final_path}: {len(df_verify)} != {len(df_merged)}"
                    )
                s3.copy_file(staging_path, final_path)
                s3.delete_file(staging_path)
                with self._cache_lock:
                    self._month_cache.pop(final_path, None)
                    self._month_rows_cache.pop(final_path, None)
                logger.info(
                    f"Published MinIO archive revision for {tf} {year}-{month:02d}: "
                    f"{len(merged)} total rows ({len(normalized_incoming)} incoming)"
                )
                return len(merged)
            except CandleArchiveError:
                raise
            except Exception as exc:
                self._reset_s3()
                raise CandleArchiveError(
                    f"Failed to update MinIO archive {final_path}: {exc}"
                ) from exc

    def _read_minio_parquet(self, rel_path: str) -> pd.DataFrame:
        if not self.minio_configured:
            raise CandleArchiveError("MinIO is not configured")
        full_path = f"{self.bucket}/{rel_path.lstrip('/')}"
        try:
            s3 = self._get_s3()
            info = s3.get_file_info(full_path)
            if info.type != pafs.FileType.File:
                with self._cache_lock:
                    self._parquet_cache.pop(full_path, None)
                return pd.DataFrame()
            version = self._file_version(info)
            cached = self._cache_get(self._parquet_cache, full_path, version)
            if cached is not None:
                return cached.copy()
            df = pq.read_table(full_path, filesystem=s3).to_pandas()
            self._cache_set(self._parquet_cache, full_path, version, df, self._parquet_cache_max)
            return df.copy()
        except Exception as exc:
            self._reset_s3()
            raise CandleArchiveError(f"MinIO dataset read failed for {full_path}: {exc}") from exc

    def fetch_minio_structures(
        self,
        symbol: str,
        timeframe: str,
        start_time: datetime,
        end_time_excl: datetime,
        dataset: str = "dev_bot_v1",
    ) -> List[Dict[str, Any]]:
        norm_sym = normalize_symbol(symbol)
        tf = timeframe.upper()
        df = self._read_minio_parquet(f"market_structure/symbol={norm_sym}/dataset={dataset}/llhhbos_events.parquet")
        if df.empty:
            return []
        df["Time"] = pd.to_datetime(df["Time"]).dt.tz_localize(None)
        mask = (
            (df["Time"] >= pd.Timestamp(start_time))
            & (df["Time"] < pd.Timestamp(end_time_excl))
            & (df["Timeframe"].astype(str).str.upper() == tf)
        )
        filtered = df.loc[mask].sort_values("Time")
        return [
            {
                "type": str(r.get("Type") or "").strip(),
                "direction": str(r.get("Direction/Action") or "").strip(),
                "price": float(r["Price"]) if pd.notna(r.get("Price")) else 0.0,
                "time": r["Time"].to_pydatetime(),
                "timeframe": str(r.get("Timeframe") or ""),
                "status": str(r["Status"]) if pd.notna(r.get("Status")) else None,
                "previous_price": float(r["PreviousPrice"]) if pd.notna(r.get("PreviousPrice")) else None,
                "previous_time": r["PreviousTime"].to_pydatetime() if pd.notna(r.get("PreviousTime")) else None,
            }
            for r in filtered.to_dict("records")
        ]

    def fetch_minio_trades(
        self,
        symbol: str,
        start_time: datetime,
        end_time_excl: datetime,
        dataset: str = "dev_bot_v1",
        filename: str = "backtest_results.parquet",
    ) -> List[Dict[str, Any]]:
        norm_sym = normalize_symbol(symbol)
        df = self._read_minio_parquet(f"backtest_results/symbol={norm_sym}/dataset={dataset}/{filename}")
        if df.empty:
            return []
        df["EntryTime"] = pd.to_datetime(df["EntryTime"]).dt.tz_localize(None)
        mask = (df["EntryTime"] >= pd.Timestamp(start_time)) & (df["EntryTime"] < pd.Timestamp(end_time_excl))
        filtered = df.loc[mask].sort_values("EntryTime")

        def _opt_float(v: Any) -> Optional[float]:
            return float(v) if v is not None and not pd.isna(v) else None

        return [
            {
                "ticket": int(r.Ticket) if pd.notna(r.Ticket) else 0,
                "type": str(r.Type) if pd.notna(r.Type) else "",
                "status": str(r.Status).strip() if pd.notna(r.Status) else "EXECUTED",
                "reject_reason": str(r.Reject_Reason).strip() if pd.notna(r.Reject_Reason) else None,
                "entry_price": _opt_float(r.EntryPrice),
                "exit_price": _opt_float(r.ExitPrice),
                "sl": _opt_float(r.SL),
                "tp": _opt_float(r.TP),
                "net_profit": _opt_float(r.Net_Profit),
                "session": str(r.Session) if pd.notna(r.Session) else None,
                "entry_time": r.EntryTime.to_pydatetime(),
                "exit_time": r.ExitTime.to_pydatetime() if pd.notna(r.ExitTime) else None,
                "lot_size": _opt_float(r.LotSize),
                "spread_cost": _opt_float(r.Spread_Cost) or 0.0,
                "commission": _opt_float(r.Commission) or 0.0,
                "swap": _opt_float(r.Swap) or 0.0,
            }
            for r in filtered.itertuples(index=False)
        ]

    def fetch_structures(
        self,
        symbol: str,
        timeframe: str,
        start_time: datetime,
        end_time_excl: datetime,
    ) -> List[Dict[str, Any]]:
        """Hybrid structure reader: MinIO (< active month) + NeonDB (>= active month for XAUUSD)."""
        norm_sym = normalize_symbol(symbol)
        tf = timeframe.upper()
        if norm_sym != "XAUUSD":
            return self.fetch_minio_structures(norm_sym, tf, start_time, end_time_excl)

        ay, am = self._active_month()
        active_start = datetime(ay, am, 1)
        out: List[Dict[str, Any]] = []

        if start_time < active_start and self.minio_configured:
            out.extend(self.fetch_minio_structures(norm_sym, tf, start_time, min(end_time_excl, active_start)))

        if end_time_excl > active_start:
            neon_start = max(start_time, active_start)
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT type, direction_action, price, time, timeframe, status, previous_price, previous_time
                        FROM llhhbosdata_xauusd
                        WHERE time >= %s AND time < %s
                        AND timeframe = %s
                        ORDER BY time ASC
                        """,
                        (neon_start, end_time_excl, tf),
                    )
                    for r in cur.fetchall():
                        out.append({
                            "type": r[0].strip() if r[0] else "",
                            "direction": r[1].strip() if r[1] else "",
                            "price": float(r[2]) if r[2] is not None else 0.0,
                            "time": r[3].replace(tzinfo=None) if getattr(r[3], "tzinfo", None) else r[3],
                            "timeframe": r[4],
                            "status": r[5],
                            "previous_price": float(r[6]) if r[6] is not None else None,
                            "previous_time": r[7].replace(tzinfo=None) if getattr(r[7], "tzinfo", None) else r[7],
                        })

        out.sort(key=lambda x: x["time"])
        return out

    def fetch_trades(
        self,
        symbol: str,
        start_time: datetime,
        end_time_excl: datetime,
    ) -> List[Dict[str, Any]]:
        """Hybrid trade reader: MinIO (< active month) + NeonDB (>= active month for XAUUSD)."""
        norm_sym = normalize_symbol(symbol)
        if norm_sym != "XAUUSD":
            return self.fetch_minio_trades(norm_sym, start_time, end_time_excl)

        ay, am = self._active_month()
        active_start = datetime(ay, am, 1)
        out: List[Dict[str, Any]] = []

        if start_time < active_start and self.minio_configured:
            out.extend(
                self.fetch_minio_trades(
                    norm_sym,
                    start_time,
                    min(end_time_excl, active_start),
                    filename="backtest_results_history.parquet",
                )
            )

        if end_time_excl > active_start:
            neon_start = max(start_time, active_start)
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT ticket, type, status, reject_reason, entry_price, exit_price, sl, tp,
                               net_profit, session, entry_time, exit_time, lot_size,
                               spread_cost, commission, swap
                        FROM backtest_results_xauusd
                        WHERE entry_time >= %s AND entry_time < %s
                        ORDER BY entry_time ASC
                        """,
                        (neon_start, end_time_excl),
                    )
                    for r in cur.fetchall():
                        out.append({
                            "ticket": r[0],
                            "type": r[1],
                            "status": r[2].strip() if r[2] else "EXECUTED",
                            "reject_reason": r[3].strip() if r[3] else None,
                            "entry_price": float(r[4]) if r[4] is not None else None,
                            "exit_price": float(r[5]) if r[5] is not None else None,
                            "sl": float(r[6]) if r[6] is not None else None,
                            "tp": float(r[7]) if r[7] is not None else None,
                            "net_profit": float(r[8]) if r[8] is not None else None,
                            "session": r[9],
                            "entry_time": r[10].replace(tzinfo=None) if getattr(r[10], "tzinfo", None) else r[10],
                            "exit_time": r[11].replace(tzinfo=None) if getattr(r[11], "tzinfo", None) else r[11],
                            "lot_size": float(r[12]) if r[12] is not None else None,
                            "spread_cost": float(r[13]) if r[13] is not None else 0.0,
                            "commission": float(r[14]) if r[14] is not None else 0.0,
                            "swap": float(r[15]) if r[15] is not None else 0.0,
                        })

        out.sort(key=lambda x: x["entry_time"])
        return out

    def fetch_session_zones(
        self,
        symbol: str,
        start_time: datetime,
        end_time_excl: datetime,
        dataset: str = "dev_bot_v1",
    ) -> List[Dict[str, Any]]:
        """Hybrid session zone reader: MinIO (< active month) + NeonDB (>= active month for XAUUSD)."""
        norm_sym = normalize_symbol(symbol)
        ay, am = self._active_month()
        active_start = datetime(ay, am, 1)
        out: List[Dict[str, Any]] = []

        if self.minio_configured and (norm_sym != "XAUUSD" or start_time < active_start):
            df = self._read_minio_parquet(f"session_zones/symbol={norm_sym}/dataset={dataset}/session_zones.parquet")
            if not df.empty:
                df["StartTime"] = pd.to_datetime(df["StartTime"]).dt.tz_localize(None)
                df["EndTime"] = pd.to_datetime(df["EndTime"]).dt.tz_localize(None)
                upper = end_time_excl if norm_sym != "XAUUSD" else min(end_time_excl, active_start)
                mask = (df["StartTime"] >= pd.Timestamp(start_time)) & (df["StartTime"] < pd.Timestamp(upper))
                for r in df.loc[mask].sort_values("StartTime").to_dict("records"):
                    out.append({
                        "session": r.get("Session"),
                        "is_dst": r.get("IsDST"),
                        "start_time": r["StartTime"].to_pydatetime(),
                        "end_time": r["EndTime"].to_pydatetime() if pd.notna(r.get("EndTime")) else None,
                        "open_price": float(r["OpenPrice"]) if pd.notna(r.get("OpenPrice")) else None,
                        "high_price": float(r["HighPrice"]) if pd.notna(r.get("HighPrice")) else None,
                        "low_price": float(r["LowPrice"]) if pd.notna(r.get("LowPrice")) else None,
                        "close_price": float(r["ClosePrice"]) if pd.notna(r.get("ClosePrice")) else None,
                        "range_points": float(r["RangePoints"]) if pd.notna(r.get("RangePoints")) else None,
                    })

        if norm_sym == "XAUUSD" and end_time_excl > active_start:
            neon_start = max(start_time, active_start)
            with get_db_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT session, is_dst, start_time, end_time, open_price, high_price, low_price, close_price, range_points "
                        "FROM sessionzone_xauusd WHERE start_time >= %s AND start_time < %s ORDER BY start_time ASC",
                        (neon_start, end_time_excl),
                    )
                    for r in cur.fetchall():
                        out.append({
                            "session": r[0],
                            "is_dst": r[1],
                            "start_time": r[2].replace(tzinfo=None) if getattr(r[2], "tzinfo", None) else r[2],
                            "end_time": r[3].replace(tzinfo=None) if getattr(r[3], "tzinfo", None) else r[3],
                            "open_price": float(r[4]) if r[4] is not None else None,
                            "high_price": float(r[5]) if r[5] is not None else None,
                            "low_price": float(r[6]) if r[6] is not None else None,
                            "close_price": float(r[7]) if r[7] is not None else None,
                            "range_points": float(r[8]) if r[8] is not None else None,
                        })

        out.sort(key=lambda x: x["start_time"])
        return out


_candle_store_instance: Optional[CandleStore] = None


def get_candle_store() -> CandleStore:
    global _candle_store_instance
    if _candle_store_instance is None:
        _candle_store_instance = CandleStore()
    return _candle_store_instance
