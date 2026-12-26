/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import { filterValidStructurePoints, type CandleBounds } from "./structureLineFilter.ts";

const makeCandles = (rows: CandleBounds[]) => {
  const sorted = [...rows].sort((a, b) => a.time - b.time);
  const map = new Map<number, CandleBounds>();
  for (const c of sorted) map.set(c.time, c);
  return { candles: sorted, map };
};

test("menolak HH re-stamp EA pada 30 Nov 04:00 saat wick high candle hanya 1.09089", () => {
  const tNov27 = Date.UTC(2026, 10, 27, 7, 30) / 1000;
  const tNov30 = Date.UTC(2026, 10, 30, 4, 0) / 1000;
  const { candles, map } = makeCandles([
    { time: tNov27, high: 1.09865, low: 1.09807 },
    { time: tNov30, high: 1.09089, low: 1.09040 },
  ]);

  const points = [
    { timestamp: tNov27, price: 1.09865, timeframe: "M15" },
    { timestamp: tNov30, price: 1.09865, timeframe: "M15" }, // false EA re-stamp
  ];

  const filtered = filterValidStructurePoints(points, {
    lineType: "HH",
    activeTimeframe: "M15",
    candles,
    candleTimeMap: map,
    tolerance: 0.00005,
  });

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].timestamp, tNov27);
});

test("menggabungkan duplikat overlap <= 20 candle namun mempertahankan swing terpisah jauh", () => {
  const t1 = Date.UTC(2026, 10, 30, 11, 0) / 1000;
  const t2 = Date.UTC(2026, 10, 30, 11, 15) / 1000; // +1 candle (overlap)
  const tFar = Date.UTC(2026, 11, 10, 11, 0) / 1000; // > 20 candles later
  const { candles, map } = makeCandles([
    { time: t1, high: 1.09254, low: 1.09137 },
    { time: t2, high: 1.09254, low: 1.09192 },
    { time: tFar, high: 1.09254, low: 1.09150 },
  ]);

  const points = [
    { timestamp: t1, price: 1.09254, timeframe: "M15" },
    { timestamp: t2, price: 1.09254, timeframe: "M15" },
    { timestamp: tFar, price: 1.09254, timeframe: "M15" },
  ];

  const filtered = filterValidStructurePoints(points, {
    lineType: "HH",
    activeTimeframe: "M15",
    candles,
    candleTimeMap: map,
    tolerance: 0.00005,
  });

  assert.deepEqual(
    filtered.map((p) => p.timestamp),
    [t1, tFar]
  );
});

test("tetap menyaring M15 HH palsu saat chart menampilkan timeframe H1", () => {
  const tNov27H1 = Date.UTC(2026, 10, 27, 7, 0) / 1000;
  const tNov27M15 = Date.UTC(2026, 10, 27, 7, 30) / 1000;
  const tNov30H1 = Date.UTC(2026, 10, 30, 4, 0) / 1000;
  const { candles, map } = makeCandles([
    { time: tNov27H1, high: 1.09865, low: 1.09714 },
    { time: tNov30H1, high: 1.09203, low: 1.09040 },
  ]);

  const points = [
    { timestamp: tNov27M15, price: 1.09865, timeframe: "M15" },
    { timestamp: tNov30H1, price: 1.09865, timeframe: "M15" },
  ];

  const filtered = filterValidStructurePoints(points, {
    lineType: "HH",
    activeTimeframe: "H1",
    candles,
    candleTimeMap: map,
    tolerance: 0.00005,
  });

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].timestamp, tNov27M15);
});
