/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  getSimpleMovingAverage,
  getLastAcceptedHH,
  getLastAcceptedLL,
  getCandleAtOrBefore,
  getCandleIndexAtOrBefore,
  getTimestampSeconds,
} from "./originalFilters.ts";
import {
  calculateATR,
  calculateSupplyDemandZones,
  calculateLiquidityPools,
  calculateTradeSwap,
} from "./originalSimulation.ts";

const sampleCandles = [
  { time: 1700000000, open: 2000, high: 2010, low: 1995, close: 2005 },
  { time: 1700000900, open: 2005, high: 2018, low: 2002, close: 2015 },
  { time: 1700001800, open: 2015, high: 2020, low: 2008, close: 2010 },
  { time: 1700002700, open: 2010, high: 2025, low: 2004, close: 2022 },
];

const sampleStructures = [
  { time: 1700000900, type: "HH", price: 2018, timeframe: "M15" },
  { time: 1700001800, type: "LL", price: 2008, timeframe: "M15" },
];

test("getSimpleMovingAverage dan getCandleAtOrBefore akurat pada sample candles", () => {
  assert.equal(getSimpleMovingAverage(sampleCandles as any, 2, 3), (2005 + 2015 + 2010) / 3);
  assert.equal(getSimpleMovingAverage(sampleCandles as any, 0, 3), null);
  assert.equal(getCandleIndexAtOrBefore(sampleCandles as any, 1700001000), 1);
  assert.equal(getCandleAtOrBefore(sampleCandles as any, 1700001000)?.close, 2015);
  assert.equal(getTimestampSeconds(1700000900), 1700000900);
});

test("getLastAcceptedHH dan getLastAcceptedLL memfilter struktur <= entryTime", () => {
  assert.equal(getLastAcceptedHH(1700001000, sampleStructures as any), 2018);
  assert.equal(getLastAcceptedLL(1700001000, sampleStructures as any), null);
  assert.equal(getLastAcceptedLL(1700001800, sampleStructures as any), 2008);
});

test("calculateATR, calculateTradeSwap, dan SMC zones berjalan deterministik tanpa error", () => {
  assert.equal(calculateATR(sampleCandles as any, 1700002700, 14), null);
  assert.ok((calculateATR(sampleCandles as any, 1700002700, 2) ?? 0) > 0);
  assert.equal(calculateTradeSwap(1700000000, 1700000900, 0.05, true), 0);
  assert.deepEqual(calculateSupplyDemandZones([], [], 0), []);
  assert.deepEqual(calculateLiquidityPools([], [], 0), []);
  assert.ok(Array.isArray(calculateSupplyDemandZones(sampleCandles as any, sampleStructures as any, 1700002700)));
  assert.ok(Array.isArray(calculateLiquidityPools(sampleCandles as any, sampleStructures as any, 1700002700)));
});
