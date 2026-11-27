import assert from "node:assert/strict";
import test from "node:test";

import { buildLiquidityTargetRenderItems } from "../liquidity-target-primitive.ts";

const snapshot = {
  tradeId: "trade-1",
  engineVersion: "liquidity-v1",
  direction: "BUY",
  entryTime: 100,
  entryPrice: 2000,
  initialStop: 1990,
  effectiveLot: 0.1,
  priceRatio: 1,
  initialTargets: [
    {
      id: "target-1",
      sourceIds: ["pdh", "eqh"],
      ordinal: 1,
      label: "PDH + EQH",
      sources: ["PDH", "EQH"],
      price: 2050.5,
      side: "UP",
      timeframe: ["D1", "M15"],
      formedAt: 90,
      stateAtEntry: "FRESH",
      distance: 50.5,
      distanceAtr: 4,
      entryConfidence: 72,
      rawTargetProbability: 72,
      sampleCount: 44,
      targetFirstCount: 30,
      stopFirstCount: 10,
      neitherCount: 4,
      ambiguousCount: 0,
      status: "PENDING",
      hitTime: null,
    },
    {
      id: "target-2",
      sourceIds: ["pwh"],
      ordinal: 2,
      label: "PWH",
      sources: ["PWH"],
      price: 2070,
      side: "UP",
      timeframe: ["W1"],
      formedAt: 90,
      stateAtEntry: "FRESH",
      distance: 70,
      distanceAtr: 5,
      entryConfidence: 55,
      rawTargetProbability: 55,
      sampleCount: 44,
      targetFirstCount: 24,
      stopFirstCount: 16,
      neitherCount: 4,
      ambiguousCount: 0,
      status: "HIT",
      hitTime: 120,
    },
  ],
  liveCandidates: [],
};

test("render transform creates complete labels and keeps HIT initial targets visible", () => {
  const items = buildLiquidityTargetRenderItems(snapshot, 150);

  assert.equal(items.length, 2);
  assert.equal(items[0].label, "TP1 PDH + EQH 2050.50 72% n=44 PENDING");
  assert.equal(items[1].label, "TP2 PWH 2070.00 55% n=44 HIT");
  assert.equal(items[1].isHit, true);
  assert.ok(items[1].opacity > 0);
  assert.equal(items[1].startTime, 100);
  assert.equal(items[1].endTime, 150);
});

test("live candidates are dim, labeled NEW, and never receive TP ordinals", () => {
  const items = buildLiquidityTargetRenderItems(snapshot, 150, [
    { id: "live-1", label: "FVG CE", source: "FVG", price: 2080, side: "UP", timeframe: "H1", formedAt: 140, status: "NEW" },
  ]);
  const live = items.at(-1);

  assert.equal(live?.label, "NEW FVG CE 2080.00 N/A n=0 NEW");
  assert.equal(live?.isLive, true);
  assert.equal(live?.ordinal, null);
  assert.ok((live?.opacity ?? 1) < items[0].opacity);
});
