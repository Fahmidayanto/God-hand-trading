import assert from "node:assert/strict";
import test from "node:test";

import { calculateFairValueGaps } from "../fair-value-gap.ts";

const candle = (time, open, high, low, close) => ({ time, open, high, low, close });

test("detects confirmed bullish and bearish three-candle imbalances", () => {
  const bullishCandles = [
    candle(1, 92, 100, 90, 95),
    candle(2, 95, 113, 94, 111),
    candle(3, 112, 118, 105, 116),
  ];
  const bearishCandles = [
    candle(4, 108, 110, 96, 98),
    candle(5, 98, 99, 82, 84),
    candle(6, 83, 91, 80, 88),
  ];

  const zones = [
    ...calculateFairValueGaps(bullishCandles, 3, "M15", { minGapAtr: 0 }),
    ...calculateFairValueGaps(bearishCandles, 6, "M15", { minGapAtr: 0 }),
  ];

  assert.deepEqual(
    zones.map(({ kind, bottomPrice, topPrice, startTime }) => ({ kind, bottomPrice, topPrice, startTime })),
    [
      { kind: "BULLISH", bottomPrice: 100, topPrice: 105, startTime: 3 },
      { kind: "BEARISH", bottomPrice: 91, topPrice: 96, startTime: 6 },
    ],
  );
});

test("does not expose an imbalance before the third candle closes", () => {
  const candles = [
    candle(1,92,100,90,98),
    candle(2,98,112,97,110),
    candle(3,111,118,105,116),
  ];

  assert.equal(calculateFairValueGaps(candles, 2, "M15", { minGapAtr: 0 }).length, 0);
  assert.equal(calculateFairValueGaps(candles, 3, "M15", { minGapAtr: 0 }).length, 1);
});

test("keeps only the unfilled remainder and removes a fully filled FVG", () => {
  const base = [
    candle(1,92,100,90,98),
    candle(2,98,112,97,110),
    candle(3,111,118,105,116),
    candle(4,116,117,103,105),
  ];

  const partial = calculateFairValueGaps(base, 4, "H1", { minGapAtr: 0 });
  assert.equal(partial.length, 1);
  assert.equal(partial[0].bottomPrice, 100);
  assert.equal(partial[0].topPrice, 103);
  assert.equal(partial[0].fillPercent, 0.4);

  const filled = [...base, candle(5,105,108,99,101)];
  assert.equal(calculateFairValueGaps(filled, 5, "H1", { minGapAtr: 0 }).length, 0);
});

test("filters noise using 0.30 x ATR by default", () => {
  const candles = Array.from({ length: 16 }, (_, index) =>
    candle(index + 1, 95, 100, 90, 95),
  );
  candles[13] = candle(14, 95, 100, 90, 98);
  candles[14] = candle(15, 98, 102, 97, 101);
  candles[15] = candle(16, 101, 103, 101, 102);

  assert.equal(calculateFairValueGaps(candles, 16, "M15").length, 0);
  assert.equal(calculateFairValueGaps(candles, 16, "M15", { minGapAtr: 0 }).length, 1);
});

test("caps each direction to the nearest five zones", () => {
  const candles = [];
  let time = 1;
  for (let level = 100; level <= 150; level += 10) {
    candles.push(
      candle(time++, level - 2, level, level - 3, level - 1),
      candle(time++, level - 2, level + 8, level - 3, level + 7),
      candle(time++, level + 7, level + 12, level + 5, level + 10),
    );
  }

  const zones = calculateFairValueGaps(candles, time, "H4", {
    minGapAtr: 0,
    maxPerDirection: 5,
  }).filter((zone) => zone.kind === "BULLISH");

  assert.equal(zones.length, 5);
});

test("rejects malformed candles and unsupported timeframe input", () => {
  assert.deepEqual(calculateFairValueGaps([], 1, "", { minGapAtr: 0 }), []);
  assert.deepEqual(
    calculateFairValueGaps([candle(1, 1, Number.NaN, 0, 1)], 1, "M15", { minGapAtr: 0 }),
    [],
  );
  assert.deepEqual(
    calculateFairValueGaps([
      candle(1, 92, 100, 90, 98),
      candle(2, 98, Number.NaN, 97, 99),
      candle(3, 101, 112, 100, 110),
      candle(4, 110, 115, 105, 113),
    ], 4, "M15", { minGapAtr: 0 }),
    [],
  );
});
