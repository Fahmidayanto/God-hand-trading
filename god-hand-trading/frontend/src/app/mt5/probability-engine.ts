export type MarketDirection = "BULLISH" | "BEARISH" | "NEUTRAL";
export type TargetSide = "UP" | "DOWN";
export type TargetStatus = "FRESH" | "SWEPT" | "BROKEN" | "PARTIAL";
export type TargetSource = "PDH" | "PDL" | "PWH" | "PWL" | "SESSION" | "EQH" | "EQL" | "CLEAR_SWING" | "FVG";

export interface ProbabilityCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  ema200?: number | null;
}

export interface ProbabilityStructure {
  time: number;
  timeframe?: string;
  type?: string;
  direction?: string;
  price: number;
}

export interface TargetMagnet {
  id: string;
  label: string;
  source: TargetSource;
  price: number;
  side: TargetSide;
  timeframe: string;
  status: TargetStatus;
  formedAt: number;
  eventTime?: number;
}

export interface BiasFactor {
  id: string;
  label: string;
  direction: Exclude<MarketDirection, "NEUTRAL">;
  weight: number;
}

export interface DirectionalBias {
  direction: MarketDirection;
  score: number;
  bullishShare: number;
  bearishShare: number;
  evidenceCoverage: number;
  factors: BiasFactor[];
}

export interface BarrierProbability {
  targetProbability: number;
  stopProbability: number;
  neitherProbability: number;
  targetFirst: number;
  stopFirst: number;
  neither: number;
  ambiguous: number;
  usableSamples: number;
  sampleSufficient: boolean;
}

export interface RankedTarget extends TargetMagnet, BarrierProbability {
  distance: number;
  distanceAtr: number;
}

export interface LiquidityEvent {
  side: TargetSide;
  price: number;
  status: "SWEPT" | "BROKEN";
  eventTime: number;
}

export interface TrailingStopRecommendation {
  action: "PROTECT_AFTER_SWEEP" | "TRAIL_AFTER_ACCEPTANCE";
  recommendedStop: number;
  reason: string;
  observerOnly: true;
}

export interface ProbabilityEngineSnapshot {
  generatedAt: number;
  timeframe: string;
  currentPrice: number;
  atr: number;
  bias: DirectionalBias;
  targets: RankedTarget[];
  trailingStop: TrailingStopRecommendation | null;
  modelStatus: "EMPIRICAL" | "INSUFFICIENT_DATA";
  observerOnly: true;
}

const TIMEFRAME_WEIGHTS: Record<string, number> = { M15: 1, H1: 2, H4: 3 };
const HORIZON_BARS: Record<string, number> = { M15: 96, H1: 24, H4: 6, D1: 5, W1: 4 };

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getStructureDirection(structure: ProbabilityStructure): Exclude<MarketDirection, "NEUTRAL"> | null {
  const direction = `${structure.direction ?? ""} ${structure.type ?? ""}`.toUpperCase();
  if (direction.includes("BULL") || direction.includes("HH") || direction.includes("HL")) return "BULLISH";
  if (direction.includes("BEAR") || direction.includes("LL") || direction.includes("LH")) return "BEARISH";
  return null;
}

export function buildDirectionalBias({
  currentTime,
  currentCandle,
  atr,
  structures,
}: {
  currentTime: number;
  currentCandle: ProbabilityCandle;
  atr: number;
  structures: ProbabilityStructure[];
}): DirectionalBias {
  const factors: BiasFactor[] = [];
  for (const timeframe of ["H4", "H1", "M15"]) {
    const latest = structures
      .filter((structure) => structure.time <= currentTime && (structure.timeframe ?? "M15").toUpperCase() === timeframe)
      .sort((a, b) => b.time - a.time)[0];
    const direction = latest ? getStructureDirection(latest) : null;
    if (latest && direction) {
      factors.push({
        id: `structure-${timeframe}`,
        label: `${timeframe} ${latest.type?.toUpperCase() || "Structure"}`,
        direction,
        weight: TIMEFRAME_WEIGHTS[timeframe],
      });
    }
  }

  if (currentCandle.ema200 != null && Number.isFinite(currentCandle.ema200)) {
    factors.push({
      id: "ema200-location",
      label: currentCandle.close >= currentCandle.ema200 ? "Harga di atas EMA200" : "Harga di bawah EMA200",
      direction: currentCandle.close >= currentCandle.ema200 ? "BULLISH" : "BEARISH",
      weight: 1,
    });
  }

  const body = Math.abs(currentCandle.close - currentCandle.open);
  if (atr > 0 && body >= atr * 0.5 && currentCandle.close !== currentCandle.open) {
    factors.push({
      id: "closed-displacement",
      label: "Displacement candle aktif",
      direction: currentCandle.close > currentCandle.open ? "BULLISH" : "BEARISH",
      weight: 1,
    });
  }

  const bullishWeight = factors
    .filter((factor) => factor.direction === "BULLISH")
    .reduce((total, factor) => total + factor.weight, 0);
  const bearishWeight = factors
    .filter((factor) => factor.direction === "BEARISH")
    .reduce((total, factor) => total + factor.weight, 0);
  const totalWeight = bullishWeight + bearishWeight;
  const score = totalWeight > 0 ? Math.round(((bullishWeight - bearishWeight) / totalWeight) * 100) : 0;

  return {
    direction: score >= 15 ? "BULLISH" : score <= -15 ? "BEARISH" : "NEUTRAL",
    score,
    bullishShare: totalWeight > 0 ? Math.round((bullishWeight / totalWeight) * 100) : 50,
    bearishShare: totalWeight > 0 ? Math.round((bearishWeight / totalWeight) * 100) : 50,
    evidenceCoverage: Math.round(clamp(totalWeight / 8, 0, 1) * 100),
    factors,
  };
}

function atrAt(candles: ProbabilityCandle[], index: number, period: number): number | null {
  if (index < period) return null;
  let total = 0;
  for (let cursor = index - period + 1; cursor <= index; cursor += 1) {
    const candle = candles[cursor];
    const previousClose = candles[cursor - 1].close;
    total += Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    );
  }
  return total / period;
}

export function estimateBarrierProbabilities({
  candles,
  currentTime,
  side,
  targetAtrDistance,
  stopAtrDistance,
  horizonBars,
  atrPeriod = 14,
  sampleStride = Math.max(1, Math.floor(horizonBars / 4)),
  maximumSamples = 500,
  minimumSamples = 30,
}: {
  candles: ProbabilityCandle[];
  currentTime: number;
  side: TargetSide;
  targetAtrDistance: number;
  stopAtrDistance: number;
  horizonBars: number;
  atrPeriod?: number;
  sampleStride?: number;
  maximumSamples?: number;
  minimumSamples?: number;
}): BarrierProbability {
  const visible = candles.filter((candle) => candle.time <= currentTime).sort((a, b) => a.time - b.time);
  let targetFirst = 0;
  let stopFirst = 0;
  let neither = 0;
  let ambiguous = 0;
  let sampled = 0;
  const lastStart = visible.length - horizonBars - 1;

  for (let start = lastStart; start >= atrPeriod && sampled < maximumSamples; start -= Math.max(1, sampleStride)) {
    const historicalAtr = atrAt(visible, start, atrPeriod);
    if (historicalAtr == null || historicalAtr <= 0) continue;
    sampled += 1;
    const entry = visible[start].close;
    const target = side === "UP"
      ? entry + targetAtrDistance * historicalAtr
      : entry - targetAtrDistance * historicalAtr;
    const stop = side === "UP"
      ? entry - stopAtrDistance * historicalAtr
      : entry + stopAtrDistance * historicalAtr;
    let outcome: "TARGET" | "STOP" | "AMBIGUOUS" | null = null;

    for (let cursor = start + 1; cursor <= start + horizonBars; cursor += 1) {
      const candle = visible[cursor];
      const targetHit = side === "UP" ? candle.high >= target : candle.low <= target;
      const stopHit = side === "UP" ? candle.low <= stop : candle.high >= stop;
      if (targetHit && stopHit) {
        outcome = "AMBIGUOUS";
        break;
      }
      if (targetHit) {
        outcome = "TARGET";
        break;
      }
      if (stopHit) {
        outcome = "STOP";
        break;
      }
    }

    if (outcome === "TARGET") targetFirst += 1;
    else if (outcome === "STOP") stopFirst += 1;
    else if (outcome === "AMBIGUOUS") ambiguous += 1;
    else neither += 1;
  }

  const usableSamples = targetFirst + stopFirst + neither;
  const smoothedTotal = usableSamples + 3;
  const targetProbability = Math.round(((targetFirst + 1) / smoothedTotal) * 100);
  const stopProbability = Math.round(((stopFirst + 1) / smoothedTotal) * 100);
  const neitherProbability = 100 - targetProbability - stopProbability;

  return {
    targetProbability,
    stopProbability,
    neitherProbability,
    targetFirst,
    stopFirst,
    neither,
    ambiguous,
    usableSamples,
    sampleSufficient: usableSamples >= minimumSamples,
  };
}

export function recommendLiquidityTrailingStop({
  direction,
  entryPrice,
  currentPrice,
  currentStop,
  atr,
  latestProtectedSwing,
  event,
}: {
  direction: "BUY" | "SELL";
  entryPrice: number;
  currentPrice: number;
  currentStop: number;
  atr: number;
  latestProtectedSwing: number | null;
  event: LiquidityEvent | null;
}): TrailingStopRecommendation | null {
  if (!event || atr <= 0) return null;
  if ((direction === "BUY" && event.side !== "UP") || (direction === "SELL" && event.side !== "DOWN")) return null;
  const buffer = atr * 0.1;
  const accepted = event.status === "BROKEN";

  if (direction === "BUY") {
    const eventStop = accepted ? event.price - buffer : entryPrice + buffer;
    const structureStop = latestProtectedSwing != null ? latestProtectedSwing - buffer : -Infinity;
    const nextStop = Math.max(currentStop, eventStop, structureStop);
    if (nextStop <= currentStop || nextStop >= currentPrice) return null;
    return {
      action: accepted ? "TRAIL_AFTER_ACCEPTANCE" : "PROTECT_AFTER_SWEEP",
      recommendedStop: Number(nextStop.toFixed(2)),
      reason: accepted
        ? "Close diterima di atas target; proteksi dipindahkan ke belakang level tersapu."
        : "Wick menyapu target lalu kembali; lindungi posisi tanpa mempromosikan target baru.",
      observerOnly: true,
    };
  }

  const eventStop = accepted ? event.price + buffer : entryPrice - buffer;
  const structureStop = latestProtectedSwing != null ? latestProtectedSwing + buffer : Infinity;
  const nextStop = Math.min(currentStop, eventStop, structureStop);
  if (nextStop >= currentStop || nextStop <= currentPrice) return null;
  return {
    action: accepted ? "TRAIL_AFTER_ACCEPTANCE" : "PROTECT_AFTER_SWEEP",
    recommendedStop: Number(nextStop.toFixed(2)),
    reason: accepted
      ? "Close diterima di bawah target; proteksi dipindahkan ke belakang level tersapu."
      : "Wick menyapu target lalu kembali; lindungi posisi tanpa mempromosikan target baru.",
    observerOnly: true,
  };
}

export function evaluateProbabilityEngine({
  candles,
  currentTime,
  timeframe,
  structures,
  targets,
  stopDistance,
  minimumSamples = 30,
  activePosition,
  latestLiquidityEvent = null,
}: {
  candles: ProbabilityCandle[];
  currentTime: number;
  timeframe: string;
  structures: ProbabilityStructure[];
  targets: TargetMagnet[];
  stopDistance: number;
  minimumSamples?: number;
  activePosition?: {
    direction: "BUY" | "SELL";
    entryPrice: number;
    currentStop: number;
    latestProtectedSwing: number | null;
  } | null;
  latestLiquidityEvent?: LiquidityEvent | null;
}): ProbabilityEngineSnapshot | null {
  const visible = candles.filter((candle) => candle.time <= currentTime).sort((a, b) => a.time - b.time);
  const currentCandle = visible[visible.length - 1];
  if (!currentCandle || stopDistance <= 0) return null;
  const atr = atrAt(visible, visible.length - 1, 14)
    ?? Math.abs(currentCandle.close) * 0.001;
  if (!Number.isFinite(atr) || atr <= 0) return null;

  const bias = buildDirectionalBias({ currentTime, currentCandle, atr, structures });
  const horizonBars = HORIZON_BARS[timeframe.toUpperCase()] ?? 24;
  const freshTargets = targets.filter((target) => (
    (target.status === "FRESH" || target.status === "PARTIAL")
    && target.formedAt <= currentTime
    && Number.isFinite(target.price)
    && ((target.side === "UP" && target.price > currentCandle.close)
      || (target.side === "DOWN" && target.price < currentCandle.close))
  )).sort((a, b) => Math.abs(a.price - currentCandle.close) - Math.abs(b.price - currentCandle.close));
  const nearestTargets = [
    ...freshTargets.filter((target) => target.side === "UP").slice(0, 6),
    ...freshTargets.filter((target) => target.side === "DOWN").slice(0, 6),
  ];
  const alignedTargets = bias.direction === "NEUTRAL"
    ? nearestTargets
    : nearestTargets.filter((target) => target.side === (bias.direction === "BULLISH" ? "UP" : "DOWN"));

  const ranked = alignedTargets.map((target): RankedTarget => {
    const distance = Math.abs(target.price - currentCandle.close);
    const probabilities = estimateBarrierProbabilities({
      candles: visible,
      currentTime,
      side: target.side,
      targetAtrDistance: distance / atr,
      stopAtrDistance: stopDistance / atr,
      horizonBars,
      minimumSamples,
    });
    return {
      ...target,
      ...probabilities,
      distance,
      distanceAtr: distance / atr,
    };
  }).sort((a, b) => {
    if (a.sampleSufficient !== b.sampleSufficient) return a.sampleSufficient ? -1 : 1;
    if (a.targetProbability !== b.targetProbability) return b.targetProbability - a.targetProbability;
    return a.distance - b.distance;
  }).slice(0, 5);

  const trailingStop = activePosition
    ? recommendLiquidityTrailingStop({
      ...activePosition,
      currentPrice: currentCandle.close,
      atr,
      event: latestLiquidityEvent,
    })
    : null;

  return {
    generatedAt: currentTime,
    timeframe: timeframe.toUpperCase(),
    currentPrice: currentCandle.close,
    atr,
    bias,
    targets: ranked,
    trailingStop,
    modelStatus: ranked.some((target) => target.sampleSufficient) ? "EMPIRICAL" : "INSUFFICIENT_DATA",
    observerOnly: true,
  };
}
