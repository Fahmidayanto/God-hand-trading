import os
from unittest.mock import MagicMock

from app.services.csv_watcher_service import CSVWatcherService


BACKTEST_HEADER = (
    "Ticket,Symbol,Type,EntryStructure,CloseType,EntryPrice,ExitPrice,SL,TP,"
    "Profit,Spread_Cost,Commission,Swap,Net_Profit,Session,Session_IsDST,"
    "EntryTime,ExitTime,LotSize,MagicNumber,Timeframe,Status,Reject_Reason,"
    "BodyRatio,BodyRatioMin,BodyRatioPassed,BodyRatioMode,InitialSL,InitialTP,"
    "FinalSL,FinalTP,InitialRiskPoints,InitialRewardPoints,FinalRiskPoints,"
    "FinalRewardPoints,TrailingModified,TrailingCount,TPExpanded,TPExpandCount,"
    "MaxFavorablePoints,MaxAdversePoints,CloseReason"
)


def _bt_row(ticket: int, entry_time: str, net_profit: float) -> str:
    return (
        f"{ticket},XAUUSD,BUY,BoS_1,TP_HIT,2666.00,2676.00,2650.00,2676.00,"
        f"{net_profit:.2f},2.00,0.00,0.00,{net_profit:.2f},London,NO,"
        f"{entry_time},2025.01.09 10:00:00,0.08,12345,M15,EXECUTED,N/A,"
        f"0.50,0.15,YES,H4_ADAPTIVE_TREND,2650.00,2676.00,2650.00,2676.00,"
        f"1600,1000,1600,1000,NO,0,NO,0,1000,200,TP_HIT"
    )


def _make_fake_db():
    executed = []
    committed = []

    class FakeCursor:
        rowcount = 0

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def execute(self, sql, params=None):
            executed.append((sql.strip(), params))

    class FakeConn:
        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def cursor(self):
            return FakeCursor()

        def commit(self):
            committed.append(True)

    return FakeConn, executed, committed


def test_startup_skips_unchanged_file(tmp_path, monkeypatch):
    csv_path = tmp_path / "Backtest_Results_XAUUSD_2025-12-30.csv"
    csv_path.write_text(
        BACKTEST_HEADER + "\n" + _bt_row(2, "2025.01.08 17:45:00", 51.54) + "\n",
        encoding="utf-8",
    )
    mtime = csv_path.stat().st_mtime

    watcher = CSVWatcherService()
    watcher.lancedb = None
    monkeypatch.setattr(watcher, "_get_load_state", lambda fn: (2, mtime + 5.0, "success"))
    bulk_mock = MagicMock()
    monkeypatch.setattr(watcher, "_bulk_insert_rows", bulk_mock)

    watcher._process_file_incrementally(csv_path, "backtest_results_xauusd")
    bulk_mock.assert_not_called()


def test_startup_clean_replaces_when_overwritten_with_same_line_count(tmp_path, monkeypatch):
    csv_path = tmp_path / "Backtest_Results_XAUUSD_2025-12-30.csv"
    csv_path.write_text(
        BACKTEST_HEADER + "\n" + _bt_row(14, "2025.01.31 14:00:00", 31.07) + "\n",
        encoding="utf-8",
    )
    mtime = csv_path.stat().st_mtime

    watcher = CSVWatcherService()
    watcher.lancedb = None
    # Same line count (2), but file mtime is newer than last loaded_at
    monkeypatch.setattr(watcher, "_get_load_state", lambda fn: (2, mtime - 60.0, "success"))
    bulk_mock = MagicMock()
    monkeypatch.setattr(watcher, "_bulk_insert_rows", bulk_mock)

    watcher._process_file_incrementally(csv_path, "backtest_results_xauusd")

    bulk_mock.assert_called_once()
    args, kwargs = bulk_mock.call_args
    assert len(args[0]) == 1
    assert args[0][0]["ticket"] == 14
    assert kwargs["replace_filename"] == csv_path.name
    assert kwargs["log_total_lines"] == 2


def test_live_watch_detects_append_vs_overwrite_with_more_lines(tmp_path, monkeypatch):
    csv_path = tmp_path / "Backtest_Results_XAUUSD_2025-12-30.csv"
    line1 = _bt_row(2, "2025.01.08 17:45:00", 51.54)
    csv_path.write_text(BACKTEST_HEADER + "\n" + line1 + "\n", encoding="utf-8")

    watcher = CSVWatcherService()
    watcher.backtest_dir = tmp_path
    watcher.lancedb = None

    # Prime initial cache as if startup scan already processed 2 lines
    stat0 = csv_path.stat()
    watcher._file_metadata[csv_path] = (
        stat0.st_mtime,
        stat0.st_size,
        watcher._compute_file_hash(csv_path),
    )

    calls = []
    monkeypatch.setattr(
        watcher,
        "_process_file_incrementally",
        lambda fp, tbl, force_replace=False: calls.append((fp.name, tbl, force_replace)),
    )

    # 1. Pure append: add line 2 without changing line 1
    line2 = _bt_row(3, "2025.01.09 13:30:00", 86.35)
    with open(csv_path, "a", encoding="utf-8") as handle:
        handle.write(line2 + "\n")
    os.utime(csv_path, (stat0.st_atime, stat0.st_mtime + 5))

    watcher._check_for_updates()
    assert calls[-1] == (csv_path.name, "backtest_results_xauusd", False)

    # 2. Overwrite with MORE lines (shifted ticket on row 1 + extra row)
    stat1 = csv_path.stat()
    shifted_line1 = _bt_row(99, "2025.01.08 17:45:00", 40.00)
    line3 = _bt_row(100, "2025.01.10 10:00:00", 25.00)
    csv_path.write_text(
        BACKTEST_HEADER + "\n" + shifted_line1 + "\n" + line2 + "\n" + line3 + "\n",
        encoding="utf-8",
    )
    os.utime(csv_path, (stat1.st_atime, stat1.st_mtime + 10))

    watcher._check_for_updates()
    assert calls[-1] == (csv_path.name, "backtest_results_xauusd", True)


def test_bulk_insert_atomic_delete_and_log_update_in_single_commit(monkeypatch):
    FakeConn, executed, committed = _make_fake_db()
    monkeypatch.setattr("app.services.csv_watcher_service.get_db_conn", lambda: FakeConn())

    inserted = []
    monkeypatch.setattr(
        "app.services.csv_watcher_service.execute_values",
        lambda cur, query, values, page_size=2000: inserted.append((query, values)),
    )

    watcher = CSVWatcherService()
    rows = [{"ticket": 14, "symbol": "XAUUSD", "type": "BUY", "csv_filename": "Backtest_Results_XAUUSD_2025-12-30.csv"}]
    watcher._bulk_insert_rows(
        rows,
        "backtest_results_xauusd",
        replace_filename="Backtest_Results_XAUUSD_2025-12-30.csv",
        log_filename="Backtest_Results_XAUUSD_2025-12-30.csv",
        log_total_lines=226,
    )

    assert len(committed) == 1
    assert executed[0][0] == "DELETE FROM backtest_results_xauusd WHERE csv_filename = %s"
    assert executed[0][1] == ("Backtest_Results_XAUUSD_2025-12-30.csv",)
    assert len(inserted) == 1
    assert "INSERT INTO csv_load_log" in executed[1][0]
    assert executed[1][1][2] == 226


def test_marketdata_offline_append_vs_replace_uses_anchor_check(tmp_path, monkeypatch):
    csv_path = tmp_path / "MarketData_XAUUSD_H4_2025-12-30.csv"
    csv_path.write_text(
        "Time,Open,High,Low,Close,Volume,Spread,EMA200\n"
        "2025.01.02 00:00:00,2624.48,2660.46,2621.48,2657.98,83419,5,0.00\n"
        "2025.01.02 04:00:00,2658.00,2665.00,2650.00,2662.00,50000,5,0.00\n",
        encoding="utf-8",
    )
    mtime = csv_path.stat().st_mtime

    watcher = CSVWatcherService()
    watcher.lancedb = None
    monkeypatch.setattr(watcher, "_get_load_state", lambda fn: (2, mtime - 60.0, "success"))

    # Anchor matches -> incremental append (only 1 new row, no replace_filename)
    monkeypatch.setattr(watcher, "_market_anchor_matches_db", lambda tbl, fn, row: True)
    bulk_mock = MagicMock()
    monkeypatch.setattr(watcher, "_bulk_insert_rows", bulk_mock)
    watcher._process_file_incrementally(csv_path, "marketdata_xauusd_h4")
    assert len(bulk_mock.call_args[0][0]) == 1
    assert bulk_mock.call_args[1]["replace_filename"] is None

    # Anchor mismatch -> clean replace (all 2 rows, replace_filename set)
    monkeypatch.setattr(watcher, "_market_anchor_matches_db", lambda tbl, fn, row: False)
    bulk_mock.reset_mock()
    watcher._process_file_incrementally(csv_path, "marketdata_xauusd_h4")
    assert len(bulk_mock.call_args[0][0]) == 2
    assert "csv_filename" not in bulk_mock.call_args[0][0][0]
    assert bulk_mock.call_args[1]["replace_filename"] == csv_path.name


def test_marketdata_bulk_replace_deletes_by_time_range_without_csv_filename(monkeypatch):
    from datetime import datetime

    FakeConn, executed, committed = _make_fake_db()
    monkeypatch.setattr("app.services.csv_watcher_service.get_db_conn", lambda: FakeConn())
    monkeypatch.setattr("app.services.csv_watcher_service.execute_values", lambda *a, **k: None)

    watcher = CSVWatcherService()
    t1, t2 = datetime(2024, 1, 2, 0, 0), datetime(2024, 12, 30, 20, 0)
    rows = [
        {"time": t1, "open": 2060.0, "high": 2065.0, "low": 2055.0, "close": 2062.0, "volume": 10, "spread": 5, "ema200": 0.0},
        {"time": t2, "open": 2610.0, "high": 2620.0, "low": 2600.0, "close": 2615.0, "volume": 20, "spread": 5, "ema200": 0.0},
    ]
    watcher._bulk_insert_rows(
        rows,
        "marketdata_xauusd_h4",
        replace_filename="MarketData_XAUUSD_H4_2024-12-30.csv",
        log_filename="MarketData_XAUUSD_H4_2024-12-30.csv",
        log_total_lines=1549,
    )

    assert len(committed) == 1
    assert executed[0][0] == "DELETE FROM marketdata_xauusd_h4 WHERE time >= %s AND time <= %s"
    assert executed[0][1] == (t1, t2)
