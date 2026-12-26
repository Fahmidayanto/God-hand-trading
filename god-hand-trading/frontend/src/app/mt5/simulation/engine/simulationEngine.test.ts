/// <reference types="node" />
/**
 * Characterization test untuk engine kalkulasi murni MT5 Simulation.
 * Mengunci perilaku exact dari simulation.tsx sebelum/sesudah ekstraksi.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_STRATEGY_PARAMS,
  getActualLotSize,
  simulateTrailingSLTP,
  getEventCycleInfo,
  getSignalType,
  getRejectReason,
} from "./simulationEngine.ts";

test("DEFAULT_STRATEGY_PARAMS memiliki nilai default identik", () => {
  assert.deepEqual(DEFAULT_STRATEGY_PARAMS, {
    trailing_distance: 30.00,
    tp_trigger: 10.00,
    tp_ekspansi: 20.00,
    max_ekspansi: 0,
    enable_breakeven: false,
    breakeven_trigger: 15.00,
    breakeven_buffer: 1.00,
    lot_override: 0.00,
    initial_sl_dist: 3.00,
    initial_tp_dist: 30.00,
    sl_min_distance: 5.00,
    sl_safety_buffer: 10.00,
    force_24h_close: false,
  });
});

test("getActualLotSize menghitung lot dari selisih harga atau fallback", () => {
  // |2010 - 2000| = 10, net_profit = 50 -> 50 / (10 * 100) = 0.05
  assert.equal(
    getActualLotSize({ entry_price: 2000, exit_price: 2010, net_profit: 50, lot_size: 0.1 }),
    0.05,
  );
  // Selisih <= 0.01 fallback ke lot_size atau 0.05
  assert.equal(
    getActualLotSize({ entry_price: 2000, exit_price: 2000.005, net_profit: 50, lot_size: 0.12 }),
    0.12,
  );
  assert.equal(
    getActualLotSize({ entry_price: 2000, exit_price: 2000, net_profit: 0 }),
    0.05,
  );
  // Out of [0.01, 50.0] range fallback ke lot_size
  assert.equal(
    getActualLotSize({ entry_price: 2000, exit_price: 2000.02, net_profit: 500, lot_size: 0.08 }),
    0.08,
  );
});

test("simulateTrailingSLTP BUY kena SL safety buffer, TP expansion, dan TP hit", () => {
  const trade = { type: "BUY", entry_price: 2000, entry_time: 1000, sl: 1997, tp: 2030 };
  const candles = [
    { time: 1000, open: 2000, high: 2005, low: 1998, close: 2004 },
    { time: 1900, open: 2004, high: 2022, low: 2003, close: 2021 },
    { time: 2800, open: 2021, high: 2032, low: 2020, close: 2029 },
    { time: 3700, open: 2029, high: 2045, low: 2028, close: 2043 },
  ];

  // Empty or future trade returns initial SL (with safety buffer: |2000 - 1997| = 3 < 5 => 1997 - 10 = 1987) and TP 2030
  const before = simulateTrailingSLTP(trade, candles, 500);
  assert.equal(before.sl, 1987);
  assert.equal(before.tp, 2030);
  assert.equal(before.isClosedSimulated, false);

  // At candle 1900, close 2021 -> 2030 - 2021 = 9 <= 10 -> TP expands to 2041
  const expanded = simulateTrailingSLTP(trade, candles, 2800);
  assert.equal(expanded.isClosedSimulated, false);
  assert.equal(expanded.expansionCount, 1);
  assert.equal(expanded.tp, 2041);

  // At candle 3700, high 2045 >= 2041 -> TP hit
  const hitTp = simulateTrailingSLTP(trade, candles, 3700);
  assert.equal(hitTp.isClosedSimulated, true);
  assert.equal(hitTp.exitPriceSimulated, 2041);
  assert.equal(hitTp.exitTimeSimulated, 3700);
});

test("simulateTrailingSLTP SELL break-even & force_24h_close", () => {
  const trade = { type: "SELL", entry_price: 2000, entry_time: 1000 };
  const candles = [
    { time: 1000, open: 2000, high: 2001, low: 1980, close: 1982 },
    { time: 87400, open: 1982, high: 1985, low: 1980, close: 1983 },
  ];
  const beRes = simulateTrailingSLTP(trade, candles, 1000, {
    ...DEFAULT_STRATEGY_PARAMS,
    enable_breakeven: true,
    breakeven_trigger: 15,
    breakeven_buffer: 1,
  });
  assert.equal(beRes.beTriggered, true);
  assert.equal(beRes.sl, 1999);
  assert.equal(beRes.isClosedSimulated, false);

  const forceRes = simulateTrailingSLTP(trade, candles, 87400, {
    ...DEFAULT_STRATEGY_PARAMS,
    force_24h_close: true,
  });
  assert.equal(forceRes.isClosedSimulated, true);
  assert.equal(forceRes.exitPriceSimulated, 1983);
  assert.equal(forceRes.exitTimeSimulated, 87400);
});

test("getEventCycleInfo menghitung CHoCH dan siklus BOS secara akurat", () => {
  const events = [
    { time: 100, type: "BOS" },
    { time: 200, type: "CHOCH" },
    { time: 300, type: "HH" },
    { time: 400, type: "BOS" },
    { time: 500, type: "BOS" },
  ];

  assert.deepEqual(getEventCycleInfo(events[0], events), { isChoch: false, isBos: true, cycle: 1 });
  assert.deepEqual(getEventCycleInfo(events[1], events), { isChoch: true, isBos: false, cycle: 0 });
  assert.deepEqual(getEventCycleInfo(events[2], events), { isChoch: false, isBos: false, cycle: 0 });
  assert.deepEqual(getEventCycleInfo(events[3], events), { isChoch: false, isBos: true, cycle: 1 });
  assert.deepEqual(getEventCycleInfo(events[4], events), { isChoch: false, isBos: true, cycle: 2 });
});

test("getSignalType menormalisasi CHOCH, BOS, dan fallback", () => {
  assert.equal(getSignalType("Bullish CHoCH"), "CHOCH");
  assert.equal(getSignalType("Bearish BoS"), "BOS");
  assert.equal(getSignalType("HH"), "HH");
  assert.equal(getSignalType(null), "-");
});

test("getRejectReason menentukan prioritas alasan penolakan dengan tepat", () => {
  assert.equal(getRejectReason(null).label, "unknown");
  assert.equal(
    getRejectReason({ agents: { sentiment: { filtered: true }, ml_prediction: { filtered: true } } }).label,
    "Sentiment filter",
  );
  assert.equal(
    getRejectReason({ agents: { ml_prediction: { filtered: true } } }).label,
    "ML filter",
  );
  assert.equal(
    getRejectReason({ agents: { market_structure: { filtered: true } } }).label,
    "Market structure filter",
  );
  assert.equal(
    getRejectReason({ agents: { risk_management: { approved: false } } }).label,
    "Risk management",
  );
  assert.equal(
    getRejectReason({ agents: { market_structure: { signal: "HOLD" } } }).label,
    "Market structure HOLD",
  );
  assert.equal(
    getRejectReason({ agents: {}, consensus_level: "no_consensus", consensus_confidence: 0.4 }).label,
    "No consensus",
  );
  assert.equal(
    getRejectReason({ agents: {}, consensus_level: "weak", consensus_confidence: 0.5 }).label,
    "Consensus too weak",
  );
  assert.equal(
    getRejectReason({ agents: {}, final_signal: "HOLD" }).label,
    "No tradeable signal",
  );
});
