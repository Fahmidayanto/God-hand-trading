export interface StructurePointInput {
  timestamp: number;
  price: number;
  timeframe?: string;
}

export interface CandleBounds {
  time: number;
  high: number;
  low: number;
}

const TIMEFRAME_SECONDS: Record<string, number> = {
  M1: 60,
  M5: 300,
  M15: 900,
  M30: 1800,
  H1: 3600,
  H4: 14400,
  D1: 86400,
};

function normalizeUnixSeconds(ts: number): number {
  return ts > 1e10 ? Math.floor(ts / 1000) : ts;
}

function findEnclosingCandle(
  candles: CandleBounds[],
  targetTs: number,
  activePeriod: number
): CandleBounds | undefined {
  let lo = 0;
  let hi = candles.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time <= targetTs) lo = mid + 1;
    else hi = mid;
  }
  const idx = lo - 1;
  if (idx < 0) return undefined;
  const candidate = candles[idx];
  if (targetTs >= candidate.time && targetTs < candidate.time + activePeriod) {
    return candidate;
  }
  return undefined;
}

export function filterValidStructurePoints<T extends StructurePointInput>(
  points: T[],
  options: {
    lineType: "HH" | "LL";
    activeTimeframe: string;
    candles: CandleBounds[];
    candleTimeMap: Map<number, CandleBounds>;
    tolerance: number;
    overlapCandles?: number;
  }
): T[] {
  const {
    lineType,
    activeTimeframe,
    candles,
    candleTimeMap,
    tolerance,
    overlapCandles = 20,
  } = options;

  const activeTf = activeTimeframe.toUpperCase();
  const activePeriod = TIMEFRAME_SECONDS[activeTf] ?? 900;
  const sorted = [...points].sort(
    (a, b) => normalizeUnixSeconds(a.timestamp) - normalizeUnixSeconds(b.timestamp)
  );

  const lastAcceptedByKey = new Map<string, number>();
  const result: T[] = [];

  for (const point of sorted) {
    const t = normalizeUnixSeconds(point.timestamp);
    const ptTf = (point.timeframe ?? activeTf).toUpperCase();
    const tfPeriod = TIMEFRAME_SECONDS[ptTf] ?? activePeriod;

    // 1. Wick reality check against loaded candles
    if (ptTf === activeTf) {
      const exactCandle = candleTimeMap.get(t);
      if (exactCandle) {
        const wickPrice = lineType === "HH" ? exactCandle.high : exactCandle.low;
        if (Math.abs(wickPrice - point.price) > tolerance) {
          continue;
        }
      }
    } else if (candles.length > 0) {
      const enclosing = findEnclosingCandle(candles, t, activePeriod);
      if (enclosing) {
        const impossible =
          lineType === "HH"
            ? enclosing.high < point.price - tolerance
            : enclosing.low > point.price + tolerance;
        if (impossible) {
          continue;
        }
      }
    }

    // 2. Overlap cooldown dedup per (timeframe, priceBucket)
    const bucket = Math.round(point.price / tolerance);
    const key = `${ptTf}:${bucket}`;
    const prevTime = lastAcceptedByKey.get(key);
    const cooldownSeconds = overlapCandles * tfPeriod;

    if (prevTime !== undefined && t - prevTime < cooldownSeconds) {
      continue;
    }

    lastAcceptedByKey.set(key, t);
    result.push(point);
  }

  return result;
}
