/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRongsokanStructureOverlayLines,
  buildStructureOverlayLines,
  computeMonthlyModalSummary,
  computeStructureHash,
  computeTradesPeriodStats,
  filterMonthlyPnlList,
  filterTradesList,
  formatChartTime,
  getActualLotSize,
  getWindowStartDate,
  lowerBound,
  parseTradeEntryTimestamp,
} from "./tradesHelpers.ts";
import type { BacktestTradeInput, ChartCandle, MonthlyPnlItem, Trade } from "./types.ts";

test("formatChartTime formats UTC and broker offset consistently", () => {
  const ts = Date.UTC(2026, 5, 15, 10, 30) / 1000;
  assert.equal(formatChartTime(ts, "utc", 3), "15 Juni 2026 10:30");
  assert.equal(formatChartTime(ts, "broker", 3), "15 Juni 2026 13:30");
});

test("getActualLotSize derives lot size from net_profit when price diff > 0.01 and falls back otherwise", () => {
  assert.equal(
    getActualLotSize({
      entry_price: 2300,
      exit_price: 2310,
      net_profit: 100,
      lot_size: 0.05,
    }),
    0.1
  );
  assert.equal(
    getActualLotSize({
      entry_price: 2300,
      exit_price: 2300,
      net_profit: 0,
      lot_size: 0.25,
    }),
    0.25
  );
});

test("computeTradesPeriodStats computes Net_Profit sum, win rate, open positions, and sorts descending", () => {
  const t1 = Date.UTC(2026, 0, 10, 8, 0) / 1000;
  const t2 = Date.UTC(2026, 1, 5, 9, 0) / 1000;
  const tOpen = Date.UTC(2026, 1, 12, 10, 0) / 1000;
  const tOutOfRange = Date.UTC(2026, 5, 1, 10, 0) / 1000;

  const inputs: BacktestTradeInput[] = [
    {
      ticket: 1,
      type: "BUY",
      entry_price: 2600,
      exit_price: 2610,
      sl: 2590,
      tp: 2620,
      profit: 150.5,
      lot_size: 0.1,
      session: "LONDON",
      entry_time: "2026-01-10T08:00:00Z",
      entry_time_ts: t1,
      exit_time: "2026-01-10T10:00:00Z",
      exit_time_ts: t1 + 7200,
    },
    {
      ticket: 2,
      type: "SELL",
      entry_price: 2620,
      exit_price: 2625,
      sl: 2630,
      tp: 2600,
      profit: -50.25,
      lot_size: 0.1,
      session: "NY",
      entry_time: "2026-02-05T09:00:00Z",
      entry_time_ts: t2,
      exit_time: "2026-02-05T11:00:00Z",
      exit_time_ts: t2 + 7200,
    },
    {
      ticket: 3,
      type: "BUY",
      entry_price: 2630,
      exit_price: null,
      sl: null,
      tp: null,
      profit: 0,
      lot_size: 0.05,
      session: "ASIAN",
      entry_time: "2026-02-12T10:00:00Z",
      entry_time_ts: tOpen,
      exit_time: null,
      exit_time_ts: null,
    },
    {
      ticket: 4,
      type: "BUY",
      entry_price: 2700,
      exit_price: 2710,
      sl: null,
      tp: null,
      profit: 999,
      lot_size: 0.1,
      session: "NY",
      entry_time: "2026-06-01T10:00:00Z",
      entry_time_ts: tOutOfRange,
      exit_time: "2026-06-01T11:00:00Z",
      exit_time_ts: tOutOfRange + 3600,
    },
  ];

  const { stats, mappedTrades } = computeTradesPeriodStats(inputs, "2026", "02");
  assert.equal(stats.total_trades, 2);
  assert.equal(stats.win_rate, 50);
  assert.equal(stats.total_pnl, 100.25);
  assert.equal(stats.open_positions, 1);
  assert.equal(mappedTrades.length, 3);
  assert.equal(mappedTrades[0].trade_id, "#TRD-003");
  assert.equal(mappedTrades[0].status, "OPEN");
});

test("filterTradesList and filterMonthlyPnlList filter accurately", () => {
  const trades: Trade[] = [
    { trade_id: "1", symbol: "XAUUSD", type: "BUY", entry_price: 2500, exit_price: 2510, lot_size: 0.1, pnl: 50, status: "CLOSED", open_time: "2026-01-01" },
    { trade_id: "2", symbol: "XAUUSD", type: "SELL", entry_price: 2520, exit_price: 2530, lot_size: 0.1, pnl: -20, status: "CLOSED", open_time: "2026-01-02" },
    { trade_id: "3", symbol: "XAUUSD", type: "BUY", entry_price: 2530, exit_price: null, lot_size: 0.1, pnl: 0, status: "OPEN", open_time: "2026-01-03" },
  ];
  assert.equal(filterTradesList(trades, "all").length, 3);
  assert.equal(filterTradesList(trades, "open").length, 1);
  assert.equal(filterTradesList(trades, "closed").length, 2);
  assert.equal(filterTradesList(trades, "profit").length, 1);
  assert.equal(filterTradesList(trades, "loss").length, 1);

  const monthly: MonthlyPnlItem[] = [
    { year: 2026, month_num: 1, net_profit: 200 },
    { year: 2026, month_num: 2, net_profit: -80 },
    { year: 2025, month_num: 12, net_profit: 120 },
  ];
  assert.equal(filterMonthlyPnlList(monthly, "2026", "all").length, 2);
  assert.equal(filterMonthlyPnlList(monthly, "2026", "profit").length, 1);
  assert.equal(filterMonthlyPnlList(monthly, "2026", "loss").length, 1);
  assert.equal(filterMonthlyPnlList(monthly, "all", "profit").length, 2);
});

test("computeMonthlyModalSummary computes net_profit, winRate, and sorts by entry_time", () => {
  const summary = computeMonthlyModalSummary([
    { ticket: 2, type: "SELL", entry_price: 2610, exit_price: 2620, net_profit: -40, entry_time: "2026.02.10 08:00:00", exit_time: "2026.02.10 09:00:00" },
    { ticket: 1, type: "BUY", entry_price: 2600, exit_price: 2615, net_profit: 140, entry_time: "2026.02.01 08:00:00", exit_time: "2026.02.01 09:00:00" },
  ]);
  assert.equal(summary.totalTrades, 2);
  assert.equal(summary.winRate, 50);
  assert.equal(summary.netPnl, 100);
  assert.equal(summary.sortedTrades[0].ticket, 1);

  const numericSummary = computeMonthlyModalSummary([
    { ticket: 20, type: "SELL", entry_price: 2610, exit_price: 2620, net_profit: -10, entry_time: 1770710400 as unknown as string, exit_time: 1770714000 as unknown as string },
    { ticket: 10, type: "BUY", entry_price: 2600, exit_price: 2615, net_profit: 50, entry_time: 1769932800 as unknown as string, exit_time: 1769936400 as unknown as string },
  ]);
  assert.equal(numericSummary.sortedTrades[0].ticket, 10);
});

test("date/binary helpers and structure overlay line builder preserve structure rules", () => {
  assert.equal(getWindowStartDate("2026-06-01"), "2026-03-01");
  assert.equal(lowerBound([10, 20, 30, 40], 25), 2);
  const parsed = parseTradeEntryTimestamp("2026.05.12 14:30:00");
  assert.equal(parsed.year, "2026");
  assert.equal(parsed.month, "05");
  assert.equal(parsed.timestamp, Date.UTC(2026, 4, 12, 14, 30, 0) / 1000);

  const t1 = Date.UTC(2026, 4, 12, 10, 0) / 1000;
  const t2 = Date.UTC(2026, 4, 12, 10, 15) / 1000;
  const t3 = Date.UTC(2026, 4, 12, 10, 30) / 1000;
  const candles: ChartCandle[] = [
    { time: t1, open: 2600, high: 2610, low: 2595, close: 2605 },
    { time: t2, open: 2605, high: 2608, low: 2600, close: 2604 },
    { time: t3, open: 2604, high: 2615, low: 2602, close: 2612 },
  ];

  const lines = buildStructureOverlayLines({
    candlesToUse: candles,
    activeTimeframe: "M15",
    chartFromDate: "2026-05-01",
    priceDecimals: 2,
    structurePriceTolerance: 0.05,
    structureLines: {
      total_points: 2,
      bos_lines: [],
      choch_lines: [],
      hh_points: [
        { time: "2026.05.12 10:00", timestamp: t1, price: 2610, type: "HH", direction: "BULLISH", timeframe: "M15" },
        { time: "2026.05.12 10:15", timestamp: t2, price: 2610, type: "HH", direction: "BULLISH", timeframe: "M15" },
      ],
      ll_points: [],
    },
  });

  assert.equal(lines.length, 1);
  assert.equal(lines[0].label, "HH [M15] 2610.00");
  assert.equal(lines[0].startTime, t1);
  assert.equal(lines[0].endTime, t3);

  const rongsokanLines = buildRongsokanStructureOverlayLines({
    candlesToUse: candles,
    activeTimeframe: "M15",
    chartFromDate: "2026-05-01",
    structureLines: {
      total_points: 2,
      bos_lines: [],
      choch_lines: [],
      hh_points: [
        { time: "2026.05.12 10:00", timestamp: t1, price: 2610, type: "HH", direction: "BULLISH", timeframe: "M15" },
        { time: "2026.05.12 10:15", timestamp: t2, price: 2610, type: "HH", direction: "BULLISH", timeframe: "M15" },
      ],
      ll_points: [],
    },
  });
  assert.equal(rongsokanLines.length, 1);
  assert.equal(rongsokanLines[0].startTime, t1);

  const hash = computeStructureHash("M15", candles, {
    total_points: 2,
    bos_lines: [],
    choch_lines: [],
    hh_points: [
      { time: "2026.05.12 10:00", timestamp: t1, price: 2610, type: "HH", direction: "BULLISH", timeframe: "M15" },
    ],
    ll_points: [],
  });
  assert.equal(hash, `M15|3|${t3}|2|0|0|1|0`);
});
