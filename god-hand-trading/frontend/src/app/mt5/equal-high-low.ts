import type { LiquidityPoolItem } from "@/components/valuecell/charts/liquidity-pools-primitive";

export const EQH_EQL_TOLERANCE_USD = 1.5;

interface CandlePoint {
  time: number;
  high: number;
  low: number;
}

interface StructurePoint {
  type: string;
  price: number;
  time: number;
  status?: string;
}

interface Cluster {
  side: "HIGH" | "LOW";
  prices: number[];
  times: number[];
  lowerPrice: number;
  upperPrice: number;
  sweptAt: number | null;
  discarded: boolean;
}

function getSwingSide(type: string): Cluster["side"] | null {
  const normalized = type.trim().toUpperCase().split("_")[0];
  if (normalized === "HH" || normalized === "LH") return "HIGH";
  if (normalized === "LL" || normalized === "HL") return "LOW";
  return null;
}

function isConfirmed(status?: string): boolean {
  if (!status) return true;
  const normalized = status.trim().toUpperCase();
  return normalized === "ACCEPTED" || normalized === "CONFIRMED";
}

function formatPriceRange(lowerPrice: number, upperPrice: number): string {
  if (Math.abs(upperPrice - lowerPrice) < 0.005) return lowerPrice.toFixed(2);
  return `${lowerPrice.toFixed(2)} - ${upperPrice.toFixed(2)}`;
}

/**
 * Build replay-safe EQH/EQL pools from confirmed swing events.
 * A cluster uses complete-link tolerance: its full price range must stay <= tolerance.
 */
export function calculateEqualHighLowPools(
  candles: CandlePoint[],
  structures: StructurePoint[],
  currentCandleTime: number,
  lookbackCount = 80,
  tolerance = EQH_EQL_TOLERANCE_USD,
): LiquidityPoolItem[] {
  if (!candles.length || !structures.length || tolerance < 0 || lookbackCount < 2) return [];

  const swings = structures
    .filter((event) => (
      event.time <= currentCandleTime
      && Number.isFinite(event.price)
      && Number.isFinite(event.time)
      && isConfirmed(event.status)
      && getSwingSide(event.type) !== null
    ))
    .sort((a, b) => a.time - b.time)
    .slice(-lookbackCount);

  if (swings.length < 2) return [];

  const replayCandles = candles
    .filter((candle) => candle.time <= currentCandleTime)
    .sort((a, b) => a.time - b.time);
  const clusters: Cluster[] = [];
  let candleIndex = 0;

  const updateClusterStates = (candle: CandlePoint) => {
    for (const cluster of clusters) {
      if (cluster.sweptAt !== null || cluster.discarded) continue;

      const lastTouchTime = cluster.times[cluster.times.length - 1];
      if (candle.time <= lastTouchTime) continue;

      if (cluster.times.length >= 2) {
        const swept = cluster.side === "HIGH"
          ? candle.high > cluster.upperPrice
          : candle.low < cluster.lowerPrice;
        if (swept) cluster.sweptAt = candle.time;
        continue;
      }

      const movedOutsideCandidate = cluster.side === "HIGH"
        ? candle.high > cluster.upperPrice + tolerance
        : candle.low < cluster.lowerPrice - tolerance;
      if (movedOutsideCandidate) cluster.discarded = true;
    }
  };

  for (const swing of swings) {
    while (candleIndex < replayCandles.length && replayCandles[candleIndex].time < swing.time) {
      updateClusterStates(replayCandles[candleIndex]);
      candleIndex += 1;
    }

    const side = getSwingSide(swing.type);
    if (!side) continue;

    const candidates = clusters
      .filter((cluster) => {
        if (cluster.side !== side || cluster.sweptAt !== null || cluster.discarded) return false;
        const nextLower = Math.min(cluster.lowerPrice, swing.price);
        const nextUpper = Math.max(cluster.upperPrice, swing.price);
        return nextUpper - nextLower <= tolerance;
      })
      .sort((a, b) => {
        const aCenter = (a.lowerPrice + a.upperPrice) / 2;
        const bCenter = (b.lowerPrice + b.upperPrice) / 2;
        const distanceDifference = Math.abs(swing.price - aCenter) - Math.abs(swing.price - bCenter);
        if (distanceDifference !== 0) return distanceDifference;
        return b.times[b.times.length - 1] - a.times[a.times.length - 1];
      });

    const cluster = candidates[0];
    if (cluster) {
      const isDuplicateTouch = cluster.times[cluster.times.length - 1] === swing.time;
      if (!isDuplicateTouch) {
        cluster.prices.push(swing.price);
        cluster.times.push(swing.time);
        cluster.lowerPrice = Math.min(cluster.lowerPrice, swing.price);
        cluster.upperPrice = Math.max(cluster.upperPrice, swing.price);
      }
    } else {
      clusters.push({
        side,
        prices: [swing.price],
        times: [swing.time],
        lowerPrice: swing.price,
        upperPrice: swing.price,
        sweptAt: null,
        discarded: false,
      });
    }

    while (candleIndex < replayCandles.length && replayCandles[candleIndex].time === swing.time) {
      updateClusterStates(replayCandles[candleIndex]);
      candleIndex += 1;
    }
  }

  while (candleIndex < replayCandles.length) {
    updateClusterStates(replayCandles[candleIndex]);
    candleIndex += 1;
  }

  return clusters
    .filter((cluster) => cluster.times.length >= 2)
    .map((cluster) => {
      const kind = cluster.side === "HIGH" ? "EQH" : "EQL";
      const touchCount = cluster.times.length;
      const price = cluster.side === "HIGH" ? cluster.upperPrice : cluster.lowerPrice;
      return {
        id: `${kind}-${cluster.times[0]}-${price.toFixed(2)}`,
        type: cluster.side === "HIGH" ? "BSL" : "SSL",
        kind,
        price,
        lowerPrice: cluster.lowerPrice,
        upperPrice: cluster.upperPrice,
        startTime: cluster.times[0],
        confirmedAt: cluster.times[cluster.times.length - 1],
        endTime: cluster.sweptAt ?? currentCandleTime,
        isSwept: cluster.sweptAt !== null,
        touchCount,
        label: `${kind} x${touchCount} [${formatPriceRange(cluster.lowerPrice, cluster.upperPrice)}]`,
      } satisfies LiquidityPoolItem;
    })
    .sort((a, b) => a.startTime - b.startTime);
}
