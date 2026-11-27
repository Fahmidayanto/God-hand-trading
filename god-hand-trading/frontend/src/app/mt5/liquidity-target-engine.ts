import {
  estimateBarrierProbabilities,
  type ProbabilityCandle,
  type TargetSide,
  type TargetSource,
  type TargetStatus,
} from "./probability-engine.ts";

export type LiquidityDirection = "BUY" | "SELL";
export type LiquidityTargetLifecycle = "PENDING" | "HIT" | "INVALID" | "MISSED";

export interface LiquidityTargetCandidate {
  id: string;
  label: string;
  source: TargetSource;
  price: number;
  side: TargetSide;
  timeframe: string;
  /** Confirmation time, not origin-pivot time. Callers must supply this to prevent lookahead. */
  formedAt: number;
  status: TargetStatus | "INVALID";
}

export interface LiquidityTargetRung {
  id: string;
  sourceIds: string[];
  ordinal: number;
  label: string;
  sources: TargetSource[];
  price: number;
  side: TargetSide;
  timeframe: string[];
  formedAt: number;
  stateAtEntry: TargetStatus;
  distance: number;
  distanceAtr: number | null;
  entryConfidence: number | null;
  rawTargetProbability: number | null;
  sampleCount: number;
  targetFirstCount: number;
  stopFirstCount: number;
  neitherCount: number;
  ambiguousCount: number;
  status: LiquidityTargetLifecycle;
  hitTime: number | null;
}

export interface LiveLiquidityCandidate extends LiquidityTargetCandidate {
  status: "NEW";
}

export interface LiquidityTradeSnapshot {
  tradeId: string;
  engineVersion: string;
  direction: LiquidityDirection;
  entryTime: number;
  entryPrice: number;
  initialStop: number;
  effectiveLot: number;
  priceRatio: number;
  entrySignal?: string;
  entryFilterSnapshot?: unknown;
  strategyParamSnapshot?: unknown;
  initialTargets: LiquidityTargetRung[];
  liveCandidates: LiveLiquidityCandidate[];
}

export interface BuildLiquidityTradeSnapshotInput {
  tradeId: string;
  engineVersion: string;
  direction: LiquidityDirection;
  entryTime: number;
  entryPrice: number;
  initialStop: number;
  effectiveLot: number;
  priceRatio: number;
  timeframe: string;
  candles: ProbabilityCandle[];
  candidates: LiquidityTargetCandidate[];
  entrySignal?: string;
  entryFilterSnapshot?: unknown;
  strategyParamSnapshot?: unknown;
  minimumSamples?: number;
  confluenceTolerance?: number;
  horizonBars?: number;
}

const DEFAULT_CONFLUENCE_TOLERANCE = 1.5;
const HORIZON_BARS: Record<string, number> = { M15: 96, H1: 24, H4: 6, D1: 5, W1: 4 };

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function roundPrice(price: number): number {
  return Number(price.toFixed(2));
}

function calculateAtr(candles: ProbabilityCandle[], currentTime: number, period = 14): number | null {
  const visible = candles
    .filter((candle) => candle.time <= currentTime)
    .sort((left, right) => left.time - right.time);
  if (visible.length <= period) return null;

  let total = 0;
  for (let index = visible.length - period; index < visible.length; index += 1) {
    const candle = visible[index];
    const previous = visible[index - 1];
    total += Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previous.close),
      Math.abs(candle.low - previous.close),
    );
  }
  const atr = total / period;
  return Number.isFinite(atr) && atr > 0 ? atr : null;
}

function isInitialTargetCandidate(
  candidate: LiquidityTargetCandidate,
  direction: LiquidityDirection,
  entryPrice: number,
  entryTime: number,
): boolean {
  if (!candidate.id || !Number.isFinite(candidate.price) || !Number.isFinite(candidate.formedAt)) return false;
  if (candidate.formedAt > entryTime) return false;
  if (candidate.status !== "FRESH" && candidate.status !== "PARTIAL") return false;
  return direction === "BUY"
    ? candidate.side === "UP" && candidate.price > entryPrice
    : candidate.side === "DOWN" && candidate.price < entryPrice;
}

function sortByPath(candidates: LiquidityTargetCandidate[], direction: LiquidityDirection): LiquidityTargetCandidate[] {
  return [...candidates].sort((left, right) => (
    direction === "BUY" ? left.price - right.price : right.price - left.price
  ) || left.id.localeCompare(right.id));
}

function confluenceGroups(
  candidates: LiquidityTargetCandidate[],
  direction: LiquidityDirection,
  tolerance: number,
): LiquidityTargetCandidate[][] {
  const groups: LiquidityTargetCandidate[][] = [];
  for (const candidate of sortByPath(candidates, direction)) {
    const group = groups.at(-1);
    if (!group) {
      groups.push([candidate]);
      continue;
    }
    const prices = group.map((item) => item.price);
    const lower = Math.min(...prices, candidate.price);
    const upper = Math.max(...prices, candidate.price);
    if (upper - lower <= tolerance) group.push(candidate);
    else groups.push([candidate]);
  }
  return groups;
}

function buildConfidence({
  candles,
  entryTime,
  entryPrice,
  initialStop,
  side,
  targetPrice,
  timeframe,
  minimumSamples,
  horizonBars,
}: {
  candles: ProbabilityCandle[];
  entryTime: number;
  entryPrice: number;
  initialStop: number;
  side: TargetSide;
  targetPrice: number;
  timeframe: string;
  minimumSamples: number;
  horizonBars?: number;
}) {
  const atr = calculateAtr(candles, entryTime) ?? Math.abs(entryPrice) * 0.001;
  const stopDistance = Math.abs(entryPrice - initialStop);
  if (!Number.isFinite(atr) || atr <= 0 || !Number.isFinite(stopDistance) || stopDistance <= 0) return null;
  return estimateBarrierProbabilities({
    candles,
    currentTime: entryTime,
    side,
    targetAtrDistance: Math.abs(targetPrice - entryPrice) / atr,
    stopAtrDistance: stopDistance / atr,
    horizonBars: horizonBars ?? HORIZON_BARS[timeframe.toUpperCase()] ?? 24,
    minimumSamples,
  });
}

export function buildLiquidityTradeSnapshot(input: BuildLiquidityTradeSnapshotInput): LiquidityTradeSnapshot {
  const minimumSamples = Math.max(1, Math.round(input.minimumSamples ?? 30));
  const tolerance = Math.max(0, input.confluenceTolerance ?? DEFAULT_CONFLUENCE_TOLERANCE);
  const valid = input.candidates.filter((candidate) => isInitialTargetCandidate(
    candidate,
    input.direction,
    input.entryPrice,
    input.entryTime,
  ));
  const atr = calculateAtr(input.candles, input.entryTime);
  let ceiling: number | null = null;
  let confidenceUnavailable = false;
  const initialTargets = confluenceGroups(valid, input.direction, tolerance).map((group, index) => {
    const price = roundPrice(group.reduce((total, candidate) => total + candidate.price, 0) / group.length);
    const probability = buildConfidence({
      candles: input.candles,
      entryTime: input.entryTime,
      entryPrice: input.entryPrice,
      initialStop: input.initialStop,
      side: input.direction === "BUY" ? "UP" : "DOWN",
      targetPrice: price,
      timeframe: input.timeframe,
      minimumSamples,
      horizonBars: input.horizonBars,
    });
    const rawConfidence = probability?.sampleSufficient ? probability.targetProbability : null;
    const entryConfidence = rawConfidence === null || confidenceUnavailable
      ? null
      : ceiling === null ? rawConfidence : Math.min(rawConfidence, ceiling);
    if (rawConfidence === null) confidenceUnavailable = true;
    if (entryConfidence !== null) ceiling = entryConfidence;
    const sources = unique(group.map((candidate) => candidate.source));
    return {
      id: `liquidity-${group.map((candidate) => candidate.id).join("+")}`,
      sourceIds: group.map((candidate) => candidate.id),
      ordinal: index + 1,
      label: sources.join(" + "),
      sources,
      price,
      side: input.direction === "BUY" ? "UP" : "DOWN",
      timeframe: unique(group.map((candidate) => candidate.timeframe)),
      formedAt: Math.max(...group.map((candidate) => candidate.formedAt)),
      stateAtEntry: group.some((candidate) => candidate.status === "PARTIAL") ? "PARTIAL" : "FRESH",
      distance: Math.abs(price - input.entryPrice),
      distanceAtr: atr && atr > 0 ? Math.abs(price - input.entryPrice) / atr : null,
      entryConfidence,
      rawTargetProbability: rawConfidence,
      sampleCount: probability?.usableSamples ?? 0,
      targetFirstCount: probability?.targetFirst ?? 0,
      stopFirstCount: probability?.stopFirst ?? 0,
      neitherCount: probability?.neither ?? 0,
      ambiguousCount: probability?.ambiguous ?? 0,
      status: "PENDING" as const,
      hitTime: null,
    } satisfies LiquidityTargetRung;
  });

  return {
    tradeId: input.tradeId,
    engineVersion: input.engineVersion,
    direction: input.direction,
    entryTime: input.entryTime,
    entryPrice: input.entryPrice,
    initialStop: input.initialStop,
    effectiveLot: input.effectiveLot,
    priceRatio: input.priceRatio,
    entrySignal: input.entrySignal,
    entryFilterSnapshot: input.entryFilterSnapshot,
    strategyParamSnapshot: input.strategyParamSnapshot,
    initialTargets,
    liveCandidates: [],
  };
}

export function advanceLiquidityTargetStatuses(
  snapshot: LiquidityTradeSnapshot,
  candle: Pick<ProbabilityCandle, "time" | "high" | "low">,
): LiquidityTradeSnapshot {
  if (!Number.isFinite(candle.time) || candle.time < snapshot.entryTime) return snapshot;
  const initialTargets = snapshot.initialTargets.map((target) => {
    if (target.status !== "PENDING") return target;
    const hit = snapshot.direction === "BUY" ? candle.high >= target.price : candle.low <= target.price;
    return hit ? { ...target, status: "HIT" as const, hitTime: candle.time } : target;
  });
  return { ...snapshot, initialTargets };
}

export function setLiquidityTargetStatus(
  snapshot: LiquidityTradeSnapshot,
  targetId: string,
  status: Exclude<LiquidityTargetLifecycle, "PENDING">,
  time: number,
): LiquidityTradeSnapshot {
  const initialTargets = snapshot.initialTargets.map((target) => (
    target.id === targetId && target.status === "PENDING"
      ? { ...target, status, hitTime: status === "HIT" ? time : target.hitTime }
      : target
  ));
  return { ...snapshot, initialTargets };
}

export function createLiveLiquidityCandidates(
  snapshot: LiquidityTradeSnapshot,
  currentTime: number,
  candidates: LiquidityTargetCandidate[],
): LiveLiquidityCandidate[] {
  const initialSourceIds = new Set(snapshot.initialTargets.flatMap((target) => target.sourceIds));
  return sortByPath(candidates.filter((candidate) => (
    !initialSourceIds.has(candidate.id)
    && candidate.formedAt > snapshot.entryTime
    && candidate.formedAt <= currentTime
    && isInitialTargetCandidate(candidate, snapshot.direction, snapshot.entryPrice, currentTime)
  )), snapshot.direction).map((candidate) => ({ ...candidate, status: "NEW" as const }));
}
