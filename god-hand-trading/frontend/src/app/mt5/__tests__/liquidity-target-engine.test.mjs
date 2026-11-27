import assert from "node:assert/strict";
import test from "node:test";

import {
  advanceLiquidityTargetStatuses,
  buildLiquidityTradeSnapshot,
  createLiveLiquidityCandidates,
} from "../liquidity-target-engine.ts";

const candle = (time, open = 100, high = 101, low = 99, close = 100) => ({ time, open, high, low, close });
const history = Array.from({ length: 80 }, (_, index) => candle(index + 1, 100, 102, 98, 100));

const baseInput = (overrides = {}) => ({
  tradeId: "trade-1",
  engineVersion: "liquidity-v1",
  direction: "BUY",
  entryTime: 80,
  entryPrice: 100,
  initialStop: 95,
  effectiveLot: 0.1,
  priceRatio: 1,
  timeframe: "M15",
  candles: history,
  minimumSamples: 30,
  candidates: [],
  ...overrides,
});

test("initial snapshot rejects future, invalid, swept, broken, and behind-entry levels then merges confluence", () => {
  const snapshot = buildLiquidityTradeSnapshot(baseInput({
    candidates: [
      { id: "pdh", label: "PDH", source: "PDH", price: 101, side: "UP", timeframe: "D1", formedAt: 70, status: "FRESH" },
      { id: "eqh", label: "EQH", source: "EQH", price: 102.4, side: "UP", timeframe: "M15", formedAt: 75, status: "FRESH" },
      { id: "pwh", label: "PWH", source: "PWH", price: 106, side: "UP", timeframe: "W1", formedAt: 72, status: "PARTIAL" },
      { id: "future", label: "Future", source: "PDH", price: 107, side: "UP", timeframe: "D1", formedAt: 81, status: "FRESH" },
      { id: "swept", label: "Swept", source: "EQH", price: 108, side: "UP", timeframe: "M15", formedAt: 70, status: "SWEPT" },
      { id: "broken", label: "Broken", source: "PDH", price: 109, side: "UP", timeframe: "D1", formedAt: 70, status: "BROKEN" },
      { id: "behind", label: "Behind", source: "PDL", price: 99, side: "DOWN", timeframe: "D1", formedAt: 70, status: "FRESH" },
      { id: "bad", label: "Bad", source: "FVG", price: Number.NaN, side: "UP", timeframe: "M15", formedAt: 70, status: "FRESH" },
    ],
  }));

  assert.equal(snapshot.initialTargets.length, 2);
  assert.deepEqual(snapshot.initialTargets[0].sources, ["PDH", "EQH"]);
  assert.equal(snapshot.initialTargets[0].ordinal, 1);
  assert.equal(snapshot.initialTargets[0].price, 101.7);
  assert.equal(snapshot.initialTargets[1].sources[0], "PWH");
  assert.equal(snapshot.initialTargets.every((target) => target.status === "PENDING"), true);
  assert.equal(snapshot.initialTargets.every((target) => target.entryConfidence === null), true);
});

test("SELL targets are ordered from nearest price below entry to farthest", () => {
  const snapshot = buildLiquidityTradeSnapshot(baseInput({
    direction: "SELL",
    candidates: [
      { id: "far", label: "PWL", source: "PWL", price: 80, side: "DOWN", timeframe: "W1", formedAt: 70, status: "FRESH" },
      { id: "near", label: "PDL", source: "PDL", price: 97, side: "DOWN", timeframe: "D1", formedAt: 70, status: "FRESH" },
      { id: "wrong", label: "PDH", source: "PDH", price: 104, side: "UP", timeframe: "D1", formedAt: 70, status: "FRESH" },
    ],
  }));

  assert.deepEqual(snapshot.initialTargets.map((target) => target.price), [97, 80]);
  assert.deepEqual(snapshot.initialTargets.map((target) => target.ordinal), [1, 2]);
});

test("confidence uses historical barrier estimates, hides insufficient samples, and never rises across rungs", () => {
  const snapshot = buildLiquidityTradeSnapshot(baseInput({
    minimumSamples: 1,
    horizonBars: 5,
    candidates: [
      { id: "near", label: "PDH", source: "PDH", price: 102, side: "UP", timeframe: "D1", formedAt: 70, status: "FRESH" },
      { id: "far", label: "PWH", source: "PWH", price: 106, side: "UP", timeframe: "W1", formedAt: 70, status: "FRESH" },
    ],
  }));

  const [near, far] = snapshot.initialTargets;
  assert.ok(near.sampleCount > 0);
  assert.notEqual(near.entryConfidence, null);
  assert.notEqual(far.entryConfidence, null);
  assert.ok(far.entryConfidence <= near.entryConfidence);
  assert.equal(near.targetFirstCount + near.stopFirstCount + near.neitherCount, near.sampleCount);
});

test("target hit updates only lifecycle state and live candidates never rewrite initial rungs", () => {
  const snapshot = buildLiquidityTradeSnapshot(baseInput({
    candidates: [{ id: "pdh", label: "PDH", source: "PDH", price: 102, side: "UP", timeframe: "D1", formedAt: 70, status: "FRESH" }],
  }));
  const updated = advanceLiquidityTargetStatuses(snapshot, candle(81, 100, 102.5, 99, 101));
  const live = createLiveLiquidityCandidates(updated, 82, [
    { id: "pdh", label: "PDH", source: "PDH", price: 102, side: "UP", timeframe: "D1", formedAt: 70, status: "FRESH" },
    { id: "new", label: "PWH", source: "PWH", price: 105, side: "UP", timeframe: "W1", formedAt: 81, status: "FRESH" },
  ]);

  assert.equal(updated.initialTargets[0].status, "HIT");
  assert.equal(updated.initialTargets[0].hitTime, 81);
  assert.equal(updated.initialTargets.length, 1);
  assert.deepEqual(live.map((candidate) => candidate.id), ["new"]);
  assert.equal(live[0].status, "NEW");
});
