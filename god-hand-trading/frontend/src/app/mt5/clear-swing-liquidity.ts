import type { LiquidityPoolItem } from "@/components/valuecell/charts/liquidity-pools-primitive";

export const CLEAR_SWING_STRENGTH = 2;
export const MAX_CLEAR_SWINGS_PER_SIDE = 5;

interface SwingCandle {
  time: number;
  high: number;
  low: number;
  close: number;
}

const SUPPORTED_TIMEFRAMES = new Set(["M1", "M5", "M15", "M30", "H1", "H4"]);

export function removeEqualHighLowOverlaps(
  clearLevels: LiquidityPoolItem[],
  equalLevels: LiquidityPoolItem[],
): LiquidityPoolItem[] {
  return clearLevels.filter((clearLevel) => !equalLevels.some((equalLevel) => (
    equalLevel.type === clearLevel.type
    && (equalLevel.kind === "EQH" || equalLevel.kind === "EQL")
    && clearLevel.price >= (equalLevel.lowerPrice ?? equalLevel.price)
    && clearLevel.price <= (equalLevel.upperPrice ?? equalLevel.price)
  )));
}

/**
 * Detect confirmed five-candle swing points and retain only liquidity that
 * price has not traded through. The final two candles can never be pivots.
 */
export function calculateClearSwingLiquidity(
  candles: SwingCandle[],
  currentCandleTime: number,
  timeframe: string,
  maxPerSide = MAX_CLEAR_SWINGS_PER_SIDE,
): LiquidityPoolItem[] {
  const normalizedTimeframe = timeframe.toUpperCase();
  if (!SUPPORTED_TIMEFRAMES.has(normalizedTimeframe) || maxPerSide <= 0) return [];

  const replayCandles = candles
    .filter((candle) => candle.time <= currentCandleTime)
    .sort((a, b) => a.time - b.time);
  const strength = CLEAR_SWING_STRENGTH;
  if (replayCandles.length < strength * 2 + 1) return [];

  const maxAfter = new Array<number>(replayCandles.length).fill(-Infinity);
  const minAfter = new Array<number>(replayCandles.length).fill(Infinity);
  let futureHigh = -Infinity;
  let futureLow = Infinity;
  for (let index = replayCandles.length - 1; index >= 0; index -= 1) {
    maxAfter[index] = futureHigh;
    minAfter[index] = futureLow;
    futureHigh = Math.max(futureHigh, replayCandles[index].high);
    futureLow = Math.min(futureLow, replayCandles[index].low);
  }

  const bsl: LiquidityPoolItem[] = [];
  const ssl: LiquidityPoolItem[] = [];
  for (let index = strength; index < replayCandles.length - strength; index += 1) {
    const pivot = replayCandles[index];
    const left = replayCandles.slice(index - strength, index);
    const right = replayCandles.slice(index + 1, index + strength + 1);
    const isSwingHigh = left.every((candle) => pivot.high > candle.high)
      && right.every((candle) => pivot.high > candle.high);
    const isSwingLow = left.every((candle) => pivot.low < candle.low)
      && right.every((candle) => pivot.low < candle.low);

    if (isSwingHigh && maxAfter[index] <= pivot.high) {
      bsl.push({
        id: `CLEAR-BSL-${normalizedTimeframe}-${pivot.time}-${pivot.high.toFixed(2)}`,
        type: "BSL",
        price: pivot.high,
        startTime: pivot.time,
        confirmedAt: replayCandles[index + strength].time,
        endTime: currentCandleTime,
        isSwept: false,
        isMinor: true,
        timeframe: normalizedTimeframe,
        label: `${normalizedTimeframe} BSL`,
      });
    }

    if (isSwingLow && minAfter[index] >= pivot.low) {
      ssl.push({
        id: `CLEAR-SSL-${normalizedTimeframe}-${pivot.time}-${pivot.low.toFixed(2)}`,
        type: "SSL",
        price: pivot.low,
        startTime: pivot.time,
        confirmedAt: replayCandles[index + strength].time,
        endTime: currentCandleTime,
        isSwept: false,
        isMinor: true,
        timeframe: normalizedTimeframe,
        label: `${normalizedTimeframe} SSL`,
      });
    }
  }

  const currentPrice = replayCandles[replayCandles.length - 1].close;
  const nearest = (levels: LiquidityPoolItem[]) => levels
    .sort((a, b) => Math.abs(a.price - currentPrice) - Math.abs(b.price - currentPrice))
    .slice(0, maxPerSide);

  return [...nearest(bsl), ...nearest(ssl)].sort((a, b) => a.startTime - b.startTime);
}
