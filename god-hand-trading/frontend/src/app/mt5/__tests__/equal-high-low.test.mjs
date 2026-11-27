import assert from "node:assert/strict";
import test from "node:test";

import {
  EQH_EQL_TOLERANCE_USD,
  calculateEqualHighLowPools,
} from "../equal-high-low.ts";

const candle = (time, high = 100, low = 90) => ({ time, high, low });
const swing = (type, price, time, status = "Accepted") => ({ type, price, time, status });

test("detects EQH x3 at the inclusive 1.50 USD tolerance", () => {
  const result = calculateEqualHighLowPools(
    [candle(10, 100), candle(20), candle(30, 101.5), candle(40), candle(50, 100.75), candle(60, 101.5)],
    [swing("HH", 100, 10), swing("HH", 101.5, 30), swing("HH", 100.75, 50)],
    60,
  );

  assert.equal(EQH_EQL_TOLERANCE_USD, 1.5);
  assert.equal(result.length, 1);
  assert.equal(result[0].kind, "EQH");
  assert.equal(result[0].touchCount, 3);
  assert.equal(result[0].confirmedAt, 50);
  assert.equal(result[0].label, "EQH x3 [100.00 - 101.50]");
  assert.equal(result[0].isSwept, false);
});

test("rejects levels beyond tolerance and prevents tolerance chaining", () => {
  const beyondTolerance = calculateEqualHighLowPools(
    [candle(10), candle(20, 101.51)],
    [swing("HH", 100, 10), swing("HH", 101.51, 20)],
    20,
  );
  const chained = calculateEqualHighLowPools(
    [candle(10), candle(20, 101), candle(30, 102)],
    [swing("HH", 100, 10), swing("HH", 101, 20), swing("HH", 102, 30)],
    30,
  );

  assert.deepEqual(beyondTolerance, []);
  assert.equal(chained.length, 1);
  assert.equal(chained[0].touchCount, 2);
  assert.equal(chained[0].upperPrice - chained[0].lowerPrice, 1);
});

test("keeps EQH and EQL clusters separate", () => {
  const result = calculateEqualHighLowPools(
    [candle(10, 100, 90), candle(20, 99, 90.5), candle(30, 100.5, 91), candle(40, 99, 90.25)],
    [
      swing("HH", 100, 10),
      swing("LL", 90.5, 20),
      swing("HH", 100.5, 30),
      swing("LL", 90.25, 40),
    ],
    40,
  );

  assert.deepEqual(result.map((pool) => [pool.kind, pool.touchCount]), [["EQH", 2], ["EQL", 2]]);
});

test("marks a pool swept only after its latest qualifying touch", () => {
  const result = calculateEqualHighLowPools(
    [candle(10, 100), candle(20, 99), candle(30, 100.5), candle(40, 100.6)],
    [swing("HH", 100, 10), swing("HH", 100.5, 30)],
    40,
  );

  assert.equal(result[0].isSwept, true);
  assert.equal(result[0].endTime, 40);
});

test("does not use structure events or candles beyond replay playhead", () => {
  const result = calculateEqualHighLowPools(
    [candle(10, 100), candle(20, 99), candle(30, 100.5), candle(40, 105)],
    [swing("HH", 100, 10), swing("HH", 100.5, 30)],
    20,
  );

  assert.deepEqual(result, []);
});
