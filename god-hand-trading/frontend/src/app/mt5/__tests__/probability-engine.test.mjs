import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDirectionalBias,
  estimateBarrierProbabilities,
  evaluateProbabilityEngine,
  recommendLiquidityTrailingStop,
} from "../probability-engine.ts";

const candle = (time, open, high, low, close, ema200 = null) => ({
  time, open, high, low, close, ema200,
});

test("directional bias uses only closed evidence at the playhead", () => {
  const result = buildDirectionalBias({
    currentTime: 30,
    currentCandle: candle(30, 100, 113, 99, 112, 101),
    atr: 10,
    structures: [
      { time: 10, timeframe: "H4", type: "BOS", direction: "BULLISH", price: 100 },
      { time: 20, timeframe: "H1", type: "HH", direction: "BULLISH", price: 105 },
      { time: 40, timeframe: "M15", type: "LL", direction: "BEARISH", price: 90 },
    ],
  });

  assert.equal(result.direction, "BULLISH");
  assert.ok(result.score > 0);
  assert.equal(result.factors.some((factor) => factor.label.includes("M15")), false);
});

test("barrier estimate reports target, stop, neither, and ambiguous separately", () => {
  const candles = [
    candle(1, 100, 101, 99, 100),
    candle(2, 100, 103, 99.5, 102),
    candle(3, 102, 102.5, 101, 102),
    candle(4, 100, 100.5, 97, 98),
    candle(5, 98, 99, 97.5, 98),
    candle(6, 100, 103, 97, 100),
    candle(7, 100, 101, 99, 100),
    candle(8, 100, 101, 99, 100),
  ];

  const result = estimateBarrierProbabilities({
    candles,
    currentTime: 8,
    side: "UP",
    targetAtrDistance: 2,
    stopAtrDistance: 2,
    horizonBars: 1,
    atrPeriod: 1,
    sampleStride: 2,
    minimumSamples: 1,
  });

  assert.equal(result.targetFirst, 1);
  assert.equal(result.stopFirst, 1);
  assert.equal(result.ambiguous, 0);
  assert.ok(result.neither >= 0);
  assert.equal(result.targetProbability + result.stopProbability + result.neitherProbability, 100);

  const ambiguous = estimateBarrierProbabilities({
    candles,
    currentTime: 8,
    side: "UP",
    targetAtrDistance: 0.5,
    stopAtrDistance: 0.5,
    horizonBars: 1,
    atrPeriod: 1,
    sampleStride: 2,
    minimumSamples: 1,
  });
  assert.ok(ambiguous.ambiguous >= 1);
});

test("target queue ranks empirical reach probability before distance", () => {
  const candles = Array.from({ length: 80 }, (_, index) => {
    const base = 100 + Math.sin(index / 3) * 3;
    return candle(index + 1, base, base + 1.5, base - 1, base + 0.5, 99);
  });
  const snapshot = evaluateProbabilityEngine({
    candles,
    currentTime: 80,
    timeframe: "M15",
    structures: [],
    targets: [
      { id: "near", label: "PDH", source: "PDH", price: 104, side: "UP", timeframe: "D1", status: "FRESH", formedAt: 1 },
      { id: "far", label: "PWH", source: "PWH", price: 110, side: "UP", timeframe: "W1", status: "FRESH", formedAt: 1 },
    ],
    stopDistance: 3,
    minimumSamples: 1,
  });

  assert.equal(snapshot.targets[0].id, "near");
  assert.ok(snapshot.targets[0].distance < snapshot.targets[1].distance);
});

test("trailing recommendation never loosens the current stop", () => {
  const buy = recommendLiquidityTrailingStop({
    direction: "BUY",
    entryPrice: 100,
    currentPrice: 112,
    currentStop: 105,
    atr: 4,
    latestProtectedSwing: 106,
    event: { side: "UP", price: 110, status: "BROKEN", eventTime: 10 },
  });
  assert.equal(buy?.action, "TRAIL_AFTER_ACCEPTANCE");
  assert.ok(buy.recommendedStop >= 105);
  assert.ok(buy.recommendedStop < 112);

  const invalid = recommendLiquidityTrailingStop({
    direction: "BUY",
    entryPrice: 100,
    currentPrice: 104,
    currentStop: 103,
    atr: 4,
    latestProtectedSwing: 101,
    event: { side: "UP", price: 102, status: "BROKEN", eventTime: 10 },
  });
  assert.equal(invalid, null);
});
