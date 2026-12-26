/// <reference types="node" />
/**
 * Characterization test untuk engine kalkulasi murni MT5 Replay.
 * Nilai `expected` di bawah dikunci dari output replay.tsx SEBELUM ekstraksi (pre-move),
 * sehingga pemindahan ke replay/engine/* tidak boleh mengubah satu pun hasil.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateSupplyDemandZones,
  calculateLiquidityPools,
  calculateDailyLiquidityLevels,
  calculateWeeklyLiquidityLevels,
  calculateSessionLiquidityLevels,
} from "./smcZones.ts";
import {
  getSimpleMovingAverage,
  getLastAcceptedHH,
  getLastAcceptedLL,
  computeStructureLinesForPlayhead,
} from "./structureLines.ts";
import { calculateFairValueGaps } from "../../fair-value-gap.ts";
import {
  createFairValueGapCache,
  getCachedFairValueGaps,
  getClosedTradesSignature,
  preserveUnchangedClosedPositions,
} from "./hotPathCache.ts";
import {
  getPlaybackSpeedConfig,
  computePlaybackFrameStep,
} from "./playbackScheduler.ts";

const sampleCandles = [
  { time: 1700000000, open: 2000, high: 2010, low: 1995, close: 2005 },
  { time: 1700000900, open: 2005, high: 2018, low: 2002, close: 2015 },
  { time: 1700001800, open: 2015, high: 2020, low: 2008, close: 2010 },
  { time: 1700086400, open: 2010, high: 2025, low: 2004, close: 2022 },
  { time: 1700691200, open: 2022, high: 2030, low: 2012, close: 2018 },
];

const sampleStructures = [
  { time: 1700000900, type: "HH", price: 2018, timeframe: "M15" },
  { time: 1700001800, type: "LL", price: 2008, timeframe: "M15" },
];

const PLAYHEAD = 1700691200;
const lastCandle = sampleCandles[sampleCandles.length - 1];

test("getSimpleMovingAverage menghitung rata-rata close sesuai period", () => {
  assert.equal(getSimpleMovingAverage(sampleCandles as any, 2, 3), (2005 + 2015 + 2010) / 3);
  assert.equal(getSimpleMovingAverage(sampleCandles as any, 0, 3), null);
});

test("getLastAcceptedHH dan getLastAcceptedLL hanya mengambil struktur <= entryTime", () => {
  assert.equal(getLastAcceptedHH(1700001000, sampleStructures as any), 2018);
  assert.equal(getLastAcceptedLL(1700001000, sampleStructures as any), null);
  assert.equal(getLastAcceptedLL(1700001800, sampleStructures as any), 2008);
});

test("SMC zones & liquidity levels mengembalikan array valid tanpa throw pada input kosong/sample", () => {
  assert.deepEqual(calculateSupplyDemandZones([], [], 0), []);
  assert.deepEqual(calculateLiquidityPools([], [], 0), []);
  assert.ok(Array.isArray(calculateSupplyDemandZones(sampleCandles as any, sampleStructures as any, PLAYHEAD)));
  assert.ok(Array.isArray(calculateLiquidityPools(sampleCandles as any, sampleStructures as any, PLAYHEAD)));
  assert.ok(Array.isArray(calculateDailyLiquidityLevels(lastCandle as any, sampleCandles as any, sampleCandles as any)));
  assert.ok(Array.isArray(calculateWeeklyLiquidityLevels(lastCandle as any, sampleCandles as any, sampleCandles as any)));
  assert.ok(Array.isArray(calculateSessionLiquidityLevels(lastCandle as any, sampleCandles as any)));
  assert.ok(Array.isArray(computeStructureLinesForPlayhead({ candles: sampleCandles, structures: sampleStructures } as any, PLAYHEAD)));
});

test("calculateSupplyDemandZones: output sample identik dengan pre-move", () => {
  assert.deepEqual(calculateSupplyDemandZones(sampleCandles as any, sampleStructures as any, PLAYHEAD), [
    {
      id: "SUPPLY-1700000900-2018.0",
      type: "SUPPLY",
      topPrice: 2018,
      bottomPrice: 2010.8,
      startTime: 1700000900,
      endTime: 1700001800,
      isMitigated: true,
      label: "SUPPLY [2010.8 - 2018.0]",
    },
    {
      id: "DEMAND-1700001800-2013.4",
      type: "DEMAND",
      topPrice: 2013.4,
      bottomPrice: 2008,
      startTime: 1700001800,
      endTime: 1700086400,
      isMitigated: true,
      label: "DEMAND [2008.0 - 2013.4]",
    },
  ]);
});

test("calculateLiquidityPools: output sample identik dengan pre-move", () => {
  assert.deepEqual(calculateLiquidityPools(sampleCandles as any, sampleStructures as any, PLAYHEAD), [
    {
      id: "BSL-1700000900-2018.00",
      type: "BSL",
      price: 2018,
      startTime: 1700000900,
      endTime: 1700001800,
      isSwept: true,
      label: "BSL [2018.00]",
    },
    {
      id: "SSL-1700001800-2008.00",
      type: "SSL",
      price: 2008,
      startTime: 1700001800,
      endTime: 1700086400,
      isSwept: true,
      label: "SSL [2008.00]",
    },
  ]);
});

test("calculateDailyLiquidityLevels: 8 level (PDH/PDL per hari) identik dengan pre-move", () => {
  const levels = calculateDailyLiquidityLevels(lastCandle as any, sampleCandles as any, sampleCandles as any);
  assert.equal(levels.length, 8);
  assert.deepEqual(levels[0], {
    id: "PDH-1700000000-2010.00",
    type: "PDH",
    price: 2010,
    startTime: 1700000000,
    endTime: 1700000900,
    status: "BROKEN",
    label: "PDH 2010.00",
    periodLabel: "D_2023-11-14",
  });
  assert.deepEqual(levels[7], {
    id: "PDL-1700086400-2004.00",
    type: "PDL",
    price: 2004,
    startTime: 1700086400,
    endTime: 1700691200,
    status: "SWEPT",
    label: "PDL 2004.00",
    periodLabel: "D_2023-11-22",
  });
});

test("calculateWeeklyLiquidityLevels: 8 level (PWH/PWL per minggu) identik dengan pre-move", () => {
  const levels = calculateWeeklyLiquidityLevels(lastCandle as any, sampleCandles as any, sampleCandles as any);
  assert.equal(levels.length, 8);
  assert.deepEqual(levels[0], {
    id: "PWH-1700000000-2010.00",
    type: "PWH",
    price: 2010,
    startTime: 1700000000,
    endTime: 1700000900,
    status: "BROKEN",
    label: "PWH 2010.00",
    periodLabel: "W_2023-11-14",
  });
  assert.deepEqual(levels[7], {
    id: "PWL-1700086400-2004.00",
    type: "PWL",
    price: 2004,
    startTime: 1700086400,
    endTime: 1700691200,
    status: "SWEPT",
    label: "PWL 2004.00",
    periodLabel: "W_2023-11-22",
  });
});

test("calculateSessionLiquidityLevels: 4 level sesi NY identik dengan pre-move", () => {
  const levels = calculateSessionLiquidityLevels(lastCandle as any, sampleCandles as any);
  assert.deepEqual(levels, [
    {
      id: "NY_H-1700086400-2025.00",
      type: "NY_H",
      price: 2025,
      startTime: 1700086400,
      endTime: 1700092800,
      status: "SWEPT",
      label: "NY H 2025.00",
      periodLabel: "2023-11-15_NY",
    },
    {
      id: "NY_L-1700086400-2004.00",
      type: "NY_L",
      price: 2004,
      startTime: 1700086400,
      endTime: 1700092800,
      status: "UNTOUCHED",
      label: "NY L 2004.00",
      periodLabel: "2023-11-15_NY",
    },
    {
      id: "NY_H-1700691200-2030.00",
      type: "NY_H",
      price: 2030,
      startTime: 1700691200,
      endTime: 1700697600,
      status: "UNTOUCHED",
      label: "NY H 2030.00",
      periodLabel: "2023-11-22_NY",
    },
    {
      id: "NY_L-1700691200-2012.00",
      type: "NY_L",
      price: 2012,
      startTime: 1700691200,
      endTime: 1700697600,
      status: "UNTOUCHED",
      label: "NY L 2012.00",
      periodLabel: "2023-11-22_NY",
    },
  ]);
});

test("computeStructureLinesForPlayhead: 2 garis (HH & LL) identik dengan pre-move", () => {
  const lines = computeStructureLinesForPlayhead(
    { candles: sampleCandles, structures: sampleStructures } as any,
    PLAYHEAD,
  );
  assert.deepEqual(lines, [
    {
      price: 2018,
      startTime: 1700000900,
      endTime: 1700086400,
      color: "#60a5fa",
      lineWidth: 1.5,
      lineStyle: 1,
      label: "HH [M15] 2018.00",
      isResistance: true,
    },
    {
      price: 2008,
      startTime: 1700001800,
      endTime: 1700691200,
      color: "#fb923c",
      lineWidth: 1.5,
      lineStyle: 1,
      label: "LL [M15] 2008.00",
      isResistance: false,
    },
  ]);
});

test("computeStructureLinesForPlayhead: hasil identik dengan/tanpa candleTimeArray", () => {
  const data = { candles: sampleCandles, structures: sampleStructures } as any;
  const timeArray = sampleCandles.map((c) => c.time);
  assert.deepEqual(
    computeStructureLinesForPlayhead(data, PLAYHEAD, timeArray),
    computeStructureLinesForPlayhead(data, PLAYHEAD),
  );
});

test("getCachedFairValueGaps: parity identik & invalidasi saat key berubah", () => {
  const fvgCandles = [
    { time: 1700000000, open: 2000, high: 2002, low: 1999, close: 2001 },
    { time: 1700000900, open: 2001, high: 2015, low: 2001, close: 2014 },
    { time: 1700001800, open: 2014, high: 2018, low: 2010, close: 2017 },
    { time: 1700002700, open: 2017, high: 2019, low: 2015, close: 2016 },
  ];
  const cache = createFairValueGapCache();

  const direct1 = calculateFairValueGaps(fvgCandles, 1700002700, "M15");
  const cached1 = getCachedFairValueGaps(cache, fvgCandles, 1700002700, "M15");
  const cached2 = getCachedFairValueGaps(cache, fvgCandles, 1700002700, "M15");
  assert.deepEqual(cached1, direct1);
  assert.equal(cached2, cached1);

  // Invalidasi saat playheadTime berubah
  const directTime = calculateFairValueGaps(fvgCandles, 1700001800, "M15");
  const cachedTime = getCachedFairValueGaps(cache, fvgCandles, 1700001800, "M15");
  assert.deepEqual(cachedTime, directTime);
  assert.notEqual(cachedTime, cached1);

  // Invalidasi saat timeframe berubah
  const directTf = calculateFairValueGaps(fvgCandles, 1700001800, "H1");
  const cachedTf = getCachedFairValueGaps(cache, fvgCandles, 1700001800, "H1");
  assert.deepEqual(cachedTf, directTf);
  assert.notEqual(cachedTf, cachedTime);

  // Invalidasi saat options berubah
  const opts = { minGapAtr: 0.1, lookbackBars: 4, maxPerDirection: 2 };
  const directOpts = calculateFairValueGaps(fvgCandles, 1700001800, "H1", opts);
  const cachedOpts = getCachedFairValueGaps(cache, fvgCandles, 1700001800, "H1", opts);
  assert.deepEqual(cachedOpts, directOpts);
  assert.notEqual(cachedOpts, cachedTf);

  // Invalidasi saat reference array candles berubah (walau isi mirip)
  const clonedCandles = fvgCandles.map((c) => ({ ...c }));
  const cachedRef = getCachedFairValueGaps(cache, clonedCandles, 1700001800, "H1", opts);
  assert.deepEqual(cachedRef, directOpts);
  assert.notEqual(cachedRef, cachedOpts);
});

test("getClosedTradesSignature & preserveUnchangedClosedPositions: stabil tanpa perubahan & sensitif pada Net_Profit/close baru", () => {
  const closed1 = [
    { ticket: 1, is_closed: true, exit_time: 1700001800, Net_Profit: 12.5 },
    { ticket: 2, is_closed: true, exit_time: 1700002700, Net_Profit: -4.25 },
  ];
  const closed1Clone = closed1.map((t) => ({ ...t }));
  assert.equal(getClosedTradesSignature(closed1), getClosedTradesSignature(closed1Clone));
  assert.equal(preserveUnchangedClosedPositions(closed1, closed1Clone), closed1);

  // Berubah saat Net_Profit berubah
  const netChanged = [
    { ticket: 1, is_closed: true, exit_time: 1700001800, Net_Profit: 12.5 },
    { ticket: 2, is_closed: true, exit_time: 1700002700, Net_Profit: -4.0 },
  ];
  assert.notEqual(getClosedTradesSignature(closed1), getClosedTradesSignature(netChanged));
  assert.equal(preserveUnchangedClosedPositions(closed1, netChanged), netChanged);

  // Berubah saat trade baru close
  const addedClosed = [
    ...closed1,
    { ticket: 3, is_closed: true, exit_time: 1700003600, Net_Profit: 7.0 },
  ];
  assert.notEqual(getClosedTradesSignature(closed1), getClosedTradesSignature(addedClosed));
  assert.equal(preserveUnchangedClosedPositions(closed1, addedClosed), addedClosed);

  // Posisi aktif/floating tetap update setiap tick (tidak dibekukan)
  const withOpenPrev = [...closed1, { ticket: 3, is_closed: false, pnl: 1.0 }];
  const withOpenNext = [...closed1, { ticket: 3, is_closed: false, pnl: 2.5 }];
  assert.equal(preserveUnchangedClosedPositions(withOpenPrev, withOpenNext), withOpenNext);

  // Rejected-only list: stabil jika identik, berubah jika jumlah/ticket/reject_reason berubah
  const rejectedPrev = [
    { ticket: 10, is_rejected: true, reject_reason: "Score < 60" },
    { ticket: 11, is_rejected: true, reject_reason: "Outside session" },
  ];
  const rejectedClone = rejectedPrev.map((t) => ({ ...t }));
  assert.equal(preserveUnchangedClosedPositions(rejectedPrev, rejectedClone), rejectedPrev);

  const rejectedReasonChanged = [
    { ticket: 10, is_rejected: true, reject_reason: "Score < 60" },
    { ticket: 11, is_rejected: true, reject_reason: "Spread > max" },
  ];
  assert.notEqual(
    getClosedTradesSignature(rejectedPrev),
    getClosedTradesSignature(rejectedReasonChanged),
  );
  assert.equal(
    preserveUnchangedClosedPositions(rejectedPrev, rejectedReasonChanged),
    rejectedReasonChanged,
  );

  const rejectedTicketChanged = [
    { ticket: 10, is_rejected: true, reject_reason: "Score < 60" },
    { ticket: 12, is_rejected: true, reject_reason: "Outside session" },
  ];
  assert.equal(
    preserveUnchangedClosedPositions(rejectedPrev, rejectedTicketChanged),
    rejectedTicketChanged,
  );

  // Descending-order list (newest at index 0, oldest at length - 1): mutasi index 0 & middle harus terdeteksi
  const descendingPrev = [
    { ticket: 30, is_rejected: true, reject_reason: "Score < 60", status: "Rejected", Net_Profit: 0 },
    { ticket: 20, is_closed: true, exit_time: 1700002700, status: "Closed", close_reason: "TP", Net_Profit: 15.0 },
    { ticket: 10, is_closed: true, exit_time: 1700001800, status: "Closed", close_reason: "SL", Net_Profit: -5.0 },
  ];
  const mutIndex0 = [
    { ticket: 30, is_rejected: true, reject_reason: "Spread > max", status: "Rejected", Net_Profit: 0 },
    { ...descendingPrev[1] },
    { ...descendingPrev[2] },
  ];
  assert.equal(preserveUnchangedClosedPositions(descendingPrev, mutIndex0), mutIndex0);

  const mutMiddle = [
    { ...descendingPrev[0] },
    { ticket: 20, is_closed: true, exit_time: 1700002700, status: "Closed (Manual)", close_reason: "MANUAL", Net_Profit: 15.0 },
    { ...descendingPrev[2] },
  ];
  assert.equal(preserveUnchangedClosedPositions(descendingPrev, mutMiddle), mutMiddle);
});

test("getPlaybackSpeedConfig & computePlaybackFrameStep: kecepatan tepat, delta clamp, dan throttle high-speed", () => {
  const SPEED_MAP = {
    "1x": 400,
    "2x": 200,
    "3x": 100,
    "5x": 50,
    "10x": 20,
    "50x": 5,
    "100x": 1,
    "1000x": 1,
  };
  assert.deepEqual(getPlaybackSpeedConfig("1x", SPEED_MAP), { msPerBar: 400, isHighSpeed: false });
  assert.deepEqual(getPlaybackSpeedConfig("2x", SPEED_MAP), { msPerBar: 200, isHighSpeed: false });
  assert.deepEqual(getPlaybackSpeedConfig("3x", SPEED_MAP), { msPerBar: 100, isHighSpeed: false });
  assert.deepEqual(getPlaybackSpeedConfig("5x", SPEED_MAP), { msPerBar: 50, isHighSpeed: false });
  assert.deepEqual(getPlaybackSpeedConfig("10x", SPEED_MAP), { msPerBar: 20, isHighSpeed: false });
  assert.deepEqual(getPlaybackSpeedConfig("50x", SPEED_MAP), { msPerBar: 5, isHighSpeed: true });
  assert.deepEqual(getPlaybackSpeedConfig("100x", SPEED_MAP), { msPerBar: 2, isHighSpeed: true });
  assert.deepEqual(getPlaybackSpeedConfig("1000x", SPEED_MAP), { msPerBar: 0.4, isHighSpeed: true });

  // Normal speed (1x): akumulasi hingga 400ms baru maju 1 bar dan langsung full sync
  const step1xWait = computePlaybackFrameStep({
    deltaMs: 16,
    accumulatorMs: 0,
    msPerBar: 400,
    isHighSpeed: false,
    currentIndex: 5,
    totalCandles: 100,
    nowMs: 1016,
    lastHeavySyncMs: 1000,
  });
  assert.equal(step1xWait.stepCount, 0);
  assert.equal(step1xWait.nextAccumulatorMs, 16);
  assert.equal(step1xWait.shouldFullSync, false);
  assert.equal(step1xWait.reachedEnd, false);

  const step1xTick = computePlaybackFrameStep({
    deltaMs: 20,
    accumulatorMs: 385,
    msPerBar: 400,
    isHighSpeed: false,
    currentIndex: 5,
    totalCandles: 100,
    nowMs: 1040,
    lastHeavySyncMs: 1000,
  });
  assert.equal(step1xTick.stepCount, 1);
  assert.equal(step1xTick.nextAccumulatorMs, 5);
  assert.equal(step1xTick.shouldFullSync, true);
  assert.equal(step1xTick.reachedEnd, false);

  // High speed (1000x = 50 bars / 20ms): 20ms maju 50 bars, throttle heavy sync jika < 100ms
  const step1000xThrottled = computePlaybackFrameStep({
    deltaMs: 20,
    accumulatorMs: 0,
    msPerBar: 0.4,
    isHighSpeed: true,
    currentIndex: 10,
    totalCandles: 1000,
    nowMs: 1020,
    lastHeavySyncMs: 1000,
  });
  assert.equal(step1000xThrottled.stepCount, 50);
  assert.equal(step1000xThrottled.shouldFullSync, false);
  assert.equal(step1000xThrottled.reachedEnd, false);

  // High speed >= 100ms sejak heavy sync terakhir: wajib full sync
  const step1000xSynced = computePlaybackFrameStep({
    deltaMs: 20,
    accumulatorMs: 0,
    msPerBar: 0.4,
    isHighSpeed: true,
    currentIndex: 250,
    totalCandles: 1000,
    nowMs: 1100,
    lastHeavySyncMs: 1000,
  });
  assert.equal(step1000xSynced.stepCount, 50);
  assert.equal(step1000xSynced.shouldFullSync, true);
  assert.equal(step1000xSynced.reachedEnd, false);

  // Tab-switch spike clamp (deltaMs = 5000ms di-clamp ke 100ms -> max 250 bars di 1000x)
  const stepClamped = computePlaybackFrameStep({
    deltaMs: 5000,
    accumulatorMs: 0,
    msPerBar: 0.4,
    isHighSpeed: true,
    currentIndex: 0,
    totalCandles: 1000,
    nowMs: 6000,
    lastHeavySyncMs: 5990,
  });
  assert.equal(stepClamped.stepCount, 250);

  // Mencapai akhir candle wajib full sync walau < 100ms
  const stepEnd = computePlaybackFrameStep({
    deltaMs: 20,
    accumulatorMs: 0,
    msPerBar: 0.4,
    isHighSpeed: true,
    currentIndex: 990,
    totalCandles: 1000,
    nowMs: 1020,
    lastHeavySyncMs: 1000,
  });
  assert.equal(stepEnd.stepCount, 10);
  assert.equal(stepEnd.shouldFullSync, true);
  assert.equal(stepEnd.reachedEnd, true);

  // Edge cases: totalCandles = 0, remaining <= 0, dan deltaMs = 0
  const stepEmpty = computePlaybackFrameStep({
    deltaMs: 16,
    accumulatorMs: 0,
    msPerBar: 400,
    isHighSpeed: false,
    currentIndex: 0,
    totalCandles: 0,
    nowMs: 1016,
    lastHeavySyncMs: 1000,
  });
  assert.equal(stepEmpty.stepCount, 0);
  assert.equal(stepEmpty.shouldFullSync, false);
  assert.equal(stepEmpty.reachedEnd, true);

  const stepPastEnd = computePlaybackFrameStep({
    deltaMs: 20,
    accumulatorMs: 0,
    msPerBar: 0.4,
    isHighSpeed: true,
    currentIndex: 105,
    totalCandles: 100,
    nowMs: 1020,
    lastHeavySyncMs: 1000,
  });
  assert.equal(stepPastEnd.stepCount, 0);
  assert.equal(stepPastEnd.shouldFullSync, false);
  assert.equal(stepPastEnd.reachedEnd, true);

  const stepZeroDelta = computePlaybackFrameStep({
    deltaMs: 0,
    accumulatorMs: 0,
    msPerBar: 0.4,
    isHighSpeed: true,
    currentIndex: 10,
    totalCandles: 100,
    nowMs: 1000,
    lastHeavySyncMs: 1000,
  });
  assert.equal(stepZeroDelta.stepCount, 0);
  assert.equal(stepZeroDelta.nextAccumulatorMs, 0);
  assert.equal(stepZeroDelta.shouldFullSync, false);
  assert.equal(stepZeroDelta.reachedEnd, false);
});
