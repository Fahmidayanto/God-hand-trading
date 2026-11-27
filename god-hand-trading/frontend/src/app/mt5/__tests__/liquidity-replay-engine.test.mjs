import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_STRATEGY_PARAMS,
  simulateLiquidityReplayTradeOutcome,
  simulateReplayTradeOutcome,
} from "../replay-engine.ts";

const trade = (overrides = {}) => ({
  ticket: 1,
  type: "BUY",
  status: "EXECUTED",
  reject_reason: null,
  entry_price: 100,
  exit_price: null,
  sl: null,
  tp: null,
  net_profit: null,
  session: "CHOCH",
  entry_time: 1000,
  exit_time: null,
  lot_size: 0.05,
  ...overrides,
});

const candle = (time, overrides = {}) => ({
  time,
  open: 100,
  high: 100,
  low: 100,
  close: 100,
  volume: 100,
  ema200: 100,
  spread: 4,
  ...overrides,
});

const structures = [];
const fixedRiskParams = {
  ...DEFAULT_STRATEGY_PARAMS,
  use_price_ratio_scaling: false,
  enable_breakeven: false,
  trailing_distance: 15,
  min_sl_dist: 15,
  max_sl_dist: 15,
  initial_tp_dist: 5,
  force_24h_close: false,
  enable_profit_target_exit: false,
};

test("liquidity adapter preserves original ratio, lot, initial SL, and entry risk state", () => {
  const scaledTrade = trade({ entry_price: 4405.54, lot_size: 0.05 });
  const params = {
    ...fixedRiskParams,
    use_price_ratio_scaling: true,
    base_reference_price: 2000,
  };
  const candles = [candle(1000, {
    open: 4405.54,
    high: 4406,
    low: 4405,
    close: 4405.54,
  })];

  const original = simulateReplayTradeOutcome(scaledTrade, candles, structures, params, 1000);
  const liquidity = simulateLiquidityReplayTradeOutcome(scaledTrade, candles, structures, params, 1000);

  assert.equal(liquidity.priceRatio, original.priceRatio);
  assert.equal(liquidity.lotSize, original.lotSize);
  assert.equal(liquidity.initialSL, original.initialSL);
  assert.equal(liquidity.sl, original.sl);
  assert.equal(liquidity.initialTP, original.initialTP);
});

test("liquidity mode ignores static TP, expansion, and nominal profit auto-close", () => {
  const params = {
    ...fixedRiskParams,
    tp_trigger: 20,
    tp_ekspansi: 40,
    max_ekspansi: 0,
    enable_profit_target_exit: true,
    profit_target_exit_usd: 1,
  };
  const result = simulateLiquidityReplayTradeOutcome(
    trade(),
    [
      candle(1000),
      candle(1900, { open: 100, high: 140, low: 99, close: 120 }),
    ],
    structures,
    params,
    1900,
  );

  assert.equal(result.isClosed, false);
  assert.equal(result.closeReason, null);
  assert.equal(result.expansionCount, 0);
  assert.equal(result.netProfit, null);
});

test("liquidity mode still closes at initial SL and reports Net_Profit after costs", () => {
  const result = simulateLiquidityReplayTradeOutcome(
    trade({ commission: 1, swap: -0.5 }),
    [candle(1000, { low: 84, close: 90 })],
    structures,
    fixedRiskParams,
    1000,
  );

  assert.equal(result.isClosed, true);
  assert.equal(result.closeReason, "SL");
  assert.equal(result.exitPrice, 85);
  assert.equal(result.grossProfit, -75);
  assert.equal(result.spreadCost, 0.2);
  assert.equal(result.netProfit, -76.7);
});

test("liquidity mode keeps SELL spread-aware SL detection", () => {
  const params = {
    ...fixedRiskParams,
    min_sl_dist: 1,
    max_sl_dist: 1,
    trailing_distance: 1,
  };
  const result = simulateLiquidityReplayTradeOutcome(
    trade({ type: "SELL" }),
    [candle(1000, { high: 100.95, close: 100.5, spread: 10 })],
    structures,
    params,
    1000,
  );

  assert.equal(result.isClosed, true);
  assert.equal(result.closeReason, "SL");
  assert.equal(result.exitPrice, 101);
});

test("liquidity mode preserves breakeven and trailing protection", () => {
  const params = {
    ...fixedRiskParams,
    enable_breakeven: true,
    breakeven_trigger: 5,
    breakeven_buffer: 1,
  };
  const result = simulateLiquidityReplayTradeOutcome(
    trade(),
    [
      candle(1000),
      candle(1900, { high: 120, low: 99, close: 115 }),
    ],
    structures,
    params,
    1900,
  );

  assert.equal(result.isClosed, false);
  assert.equal(result.beTriggered, true);
  assert.ok(result.sl >= 101);
  assert.equal(result.netProfit, null);
});

test("liquidity mode keeps the 24 hour force close", () => {
  const result = simulateLiquidityReplayTradeOutcome(
    trade(),
    [
      candle(1000),
      candle(87400, { open: 102, high: 103, low: 101, close: 102.5 }),
    ],
    structures,
    { ...fixedRiskParams, force_24h_close: true },
    87400,
  );

  assert.equal(result.isClosed, true);
  assert.equal(result.closeReason, "24H_FORCE");
  assert.equal(result.exitPrice, 102);
  assert.equal(result.exitTime, 87400);
  assert.equal(typeof result.netProfit, "number");
});

test("manual close overrides protective exit and records MANUAL Net_Profit", () => {
  const result = simulateLiquidityReplayTradeOutcome(
    trade({ commission: 1 }),
    [
      candle(1000),
      candle(1900, { high: 110, low: 80, close: 103 }),
    ],
    structures,
    fixedRiskParams,
    { currentCandleTime: 1900, manualClose: { time: 1900, price: 103 } },
  );

  assert.equal(result.isClosed, true);
  assert.equal(result.closeReason, "MANUAL");
  assert.equal(result.exitPrice, 103);
  assert.equal(result.exitTime, 1900);
  assert.equal(result.netProfit, 13.8);
});
