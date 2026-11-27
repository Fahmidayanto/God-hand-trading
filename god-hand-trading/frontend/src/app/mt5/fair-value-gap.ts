export type FairValueGapKind = "BULLISH" | "BEARISH";

export interface FairValueGapZone {
  id: string;
  kind: FairValueGapKind;
  bottomPrice: number;
  topPrice: number;
  originalBottomPrice: number;
  originalTopPrice: number;
  cePrice: number;
  startTime: number;
  endTime: number;
  fillPercent: number;
  timeframe: string;
  label: string;
}

interface FvgCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface FairValueGapOptions {
  minGapAtr?: number;
  lookbackBars?: number;
  maxPerDirection?: number;
}

export const DEFAULT_FVG_MIN_GAP_ATR = 0.3;
export const DEFAULT_FVG_LOOKBACK = 200;
export const MAX_FVG_PER_DIRECTION = 5;

function isValidCandle(candle: FvgCandle): boolean {
  return Number.isFinite(candle.time)
    && Number.isFinite(candle.open)
    && Number.isFinite(candle.high)
    && Number.isFinite(candle.low)
    && Number.isFinite(candle.close)
    && candle.high >= candle.low;
}

function calculateAtr(candles: FvgCandle[], period = 14): number | null {
  if (candles.length < period + 1) return null;

  const trueRanges: number[] = [];
  for (let index = 1; index < candles.length; index += 1) {
    const candle = candles[index];
    const previousClose = candles[index - 1].close;
    trueRanges.push(Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    ));
  }

  const sample = trueRanges.slice(-period);
  return sample.reduce((sum, value) => sum + value, 0) / sample.length;
}

/**
 * Detects directional three-candle imbalances at a replay playhead. A zone is
 * exposed only after candle three closes and only its unfilled remainder is
 * returned, preventing future candles from leaking into historical playback.
 */
export function calculateFairValueGaps(
  candles: FvgCandle[],
  currentCandleTime: number,
  timeframe: string,
  options: FairValueGapOptions = {},
): FairValueGapZone[] {
  const normalizedTimeframe = timeframe.trim().toUpperCase();
  const minGapAtr = options.minGapAtr ?? DEFAULT_FVG_MIN_GAP_ATR;
  const lookbackBars = options.lookbackBars ?? DEFAULT_FVG_LOOKBACK;
  const maxPerDirection = options.maxPerDirection ?? MAX_FVG_PER_DIRECTION;
  if (!normalizedTimeframe || minGapAtr < 0 || lookbackBars < 3 || maxPerDirection <= 0) return [];

  const visibleCandles = candles.filter((candle) => candle.time <= currentCandleTime);
  if (visibleCandles.some((candle) => !isValidCandle(candle))) return [];
  const replayCandles = visibleCandles.sort((a, b) => a.time - b.time);
  if (replayCandles.length < 3) return [];

  const atr = calculateAtr(replayCandles)
    ?? Math.abs(replayCandles[replayCandles.length - 1].close) * 0.001;
  const minGap = atr * minGapAtr;
  const firstMiddleIndex = Math.max(1, replayCandles.length - lookbackBars);
  const bullish: FairValueGapZone[] = [];
  const bearish: FairValueGapZone[] = [];

  for (let middleIndex = firstMiddleIndex; middleIndex < replayCandles.length - 1; middleIndex += 1) {
    const first = replayCandles[middleIndex - 1];
    const displacement = replayCandles[middleIndex];
    const third = replayCandles[middleIndex + 1];
    const formationIndex = middleIndex + 1;

    const bullishGap = third.low - first.high;
    if (displacement.close > displacement.open && bullishGap > minGap) {
      const originalBottom = first.high;
      const originalTop = third.low;
      let remainingTop = originalTop;
      let fullyFilled = false;

      for (let index = formationIndex + 1; index < replayCandles.length; index += 1) {
        const low = replayCandles[index].low;
        if (low <= originalBottom) {
          fullyFilled = true;
          break;
        }
        remainingTop = Math.min(remainingTop, low);
      }

      if (!fullyFilled) {
        const fillPercent = (originalTop - remainingTop) / (originalTop - originalBottom);
        bullish.push({
          id: `FVG-BULL-${normalizedTimeframe}-${third.time}-${originalBottom.toFixed(2)}`,
          kind: "BULLISH",
          bottomPrice: originalBottom,
          topPrice: remainingTop,
          originalBottomPrice: originalBottom,
          originalTopPrice: originalTop,
          cePrice: (originalBottom + originalTop) / 2,
          startTime: third.time,
          endTime: currentCandleTime,
          fillPercent: Math.max(0, Math.min(1, fillPercent)),
          timeframe: normalizedTimeframe,
          label: `${normalizedTimeframe} Bull FVG`,
        });
      }
    }

    const bearishGap = first.low - third.high;
    if (displacement.close < displacement.open && bearishGap > minGap) {
      const originalBottom = third.high;
      const originalTop = first.low;
      let remainingBottom = originalBottom;
      let fullyFilled = false;

      for (let index = formationIndex + 1; index < replayCandles.length; index += 1) {
        const high = replayCandles[index].high;
        if (high >= originalTop) {
          fullyFilled = true;
          break;
        }
        remainingBottom = Math.max(remainingBottom, high);
      }

      if (!fullyFilled) {
        const fillPercent = (remainingBottom - originalBottom) / (originalTop - originalBottom);
        bearish.push({
          id: `FVG-BEAR-${normalizedTimeframe}-${third.time}-${originalTop.toFixed(2)}`,
          kind: "BEARISH",
          bottomPrice: remainingBottom,
          topPrice: originalTop,
          originalBottomPrice: originalBottom,
          originalTopPrice: originalTop,
          cePrice: (originalBottom + originalTop) / 2,
          startTime: third.time,
          endTime: currentCandleTime,
          fillPercent: Math.max(0, Math.min(1, fillPercent)),
          timeframe: normalizedTimeframe,
          label: `${normalizedTimeframe} Bear FVG`,
        });
      }
    }
  }

  const currentPrice = replayCandles[replayCandles.length - 1].close;
  const nearest = (zones: FairValueGapZone[]) => zones
    .sort((a, b) => {
      const distanceA = Math.abs((a.bottomPrice + a.topPrice) / 2 - currentPrice);
      const distanceB = Math.abs((b.bottomPrice + b.topPrice) / 2 - currentPrice);
      return distanceA - distanceB;
    })
    .slice(0, maxPerDirection);

  return [...nearest(bullish), ...nearest(bearish)].sort((a, b) => a.startTime - b.startTime);
}
