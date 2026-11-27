import assert from "node:assert/strict";
import test from "node:test";

let calculateClearSwingLiquidity;
let removeEqualHighLowOverlaps;
try {
  ({ calculateClearSwingLiquidity, removeEqualHighLowOverlaps } = await import("../clear-swing-liquidity.ts"));
} catch {
  // RED: helper does not exist before production implementation.
}

const candles = (highs, lows = highs.map(() => 0)) => highs.map((high, index) => ({
  time: (index + 1) * 60,
  open: (high + lows[index]) / 2,
  high,
  low: lows[index],
  close: (high + lows[index]) / 2,
}));

test("detects confirmed five-candle BSL and SSL pivots", () => {
  const highResult = calculateClearSwingLiquidity(candles([1, 2, 5, 2, 1]), 300, "M15");
  const lowResult = calculateClearSwingLiquidity(
    candles([10, 10, 10, 10, 10], [5, 4, 1, 4, 5]),
    300,
    "H1",
  );

  assert.deepEqual(highResult.map((level) => [level.type, level.price, level.label]), [["BSL", 5, "M15 BSL"]]);
  assert.deepEqual(lowResult.map((level) => [level.type, level.price, level.label]), [["SSL", 1, "H1 SSL"]]);
  assert.equal(highResult[0].confirmedAt, 300);
  assert.equal(lowResult[0].confirmedAt, 300);
});

test("removes a swing after a later wick trades through it", () => {
  const result = calculateClearSwingLiquidity(candles([1, 2, 5, 2, 1, 6, 2, 1]), 480, "M15");
  assert.deepEqual(result.map((level) => level.price), [6]);
});

test("does not confirm pivots without two closed candles on the right", () => {
  const result = calculateClearSwingLiquidity(candles([1, 2, 3, 8, 2, 1]), 240, "M15");
  assert.deepEqual(result, []);
});

test("supports only M15, H1, and H4", () => {
  const data = candles([1, 2, 5, 2, 1]);
  assert.equal(calculateClearSwingLiquidity(data, 300, "H4").length, 1);
  assert.deepEqual(calculateClearSwingLiquidity(data, 300, "D1"), []);
  assert.deepEqual(calculateClearSwingLiquidity(data, 300, "W1"), []);
});

test("caps each side to the nearest five unmitigated levels", () => {
  const highs = [];
  const lows = [];
  for (let peak = 110; peak >= 104; peak -= 1) {
    highs.push(peak - 3, peak - 2, peak, peak - 2, peak - 3);
    lows.push(100, 99, 98, 99, 100);
  }
  const data = candles(highs, lows);
  const result = calculateClearSwingLiquidity(data, data.at(-1).time, "M15");
  const bsl = result.filter((level) => level.type === "BSL");

  assert.equal(bsl.length, 5);
  assert.deepEqual(bsl.map((level) => level.price), [108, 107, 106, 105, 104]);
});

test("gives EQH and EQL visual priority over overlapping minor swings", () => {
  const clearLevels = [
    { id: "bsl", type: "BSL", price: 100 },
    { id: "ssl", type: "SSL", price: 90 },
  ];
  const equalLevels = [
    { id: "eqh", type: "BSL", kind: "EQH", price: 100.5, lowerPrice: 99.5, upperPrice: 100.5 },
  ];

  assert.deepEqual(removeEqualHighLowOverlaps(clearLevels, equalLevels), [clearLevels[1]]);
});
