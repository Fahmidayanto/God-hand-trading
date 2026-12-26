// Market structure line helpers (moved verbatim from replay.tsx).
import { LineStyle } from "lightweight-charts";
import type { StructureLineItem } from "@/components/valuecell/charts/structure-lines-primitive";
import type { ReplayCandle, ReplayData, StructureEvent } from "../../replay-engine";

export function getSimpleMovingAverage(candles: ReplayCandle[], endIndex: number, period: number) {
  if (endIndex < period - 1) return null;

  let total = 0;
  for (let index = endIndex - period + 1; index <= endIndex; index += 1) {
    total += candles[index].close;
  }
  return total / period;
}


export function getLastAcceptedLL(entryTime: number, structures: StructureEvent[]) {
  let lastAcceptedLL: number | null = null;
  for (const event of structures) {
    if (event.time > entryTime) break;
    if (event.type?.toUpperCase() === "LL") lastAcceptedLL = event.price;
  }
  return lastAcceptedLL;
}

export function getLastAcceptedHH(entryTime: number, structures: StructureEvent[]) {
  let lastAcceptedHH: number | null = null;
  for (const event of structures) {
    if (event.time > entryTime) break;
    if (event.type?.toUpperCase() === "HH") lastAcceptedHH = event.price;
  }
  return lastAcceptedHH;
}


/**
 * Compute active market structure lines (HH/LL/BOS/CHOCH) at the current playhead candle.
 * Strictly enforces single highest HH and lowest LL per active swing leg (discards lower internal highs or higher internal lows).
 */
export function computeStructureLinesForPlayhead(
  data: ReplayData,
  currentCandleTime: number,
  candleTimeArray?: number[]
): StructureLineItem[] {
  if (!data || !data.candles || data.candles.length === 0 || !data.structures) return [];

  const lowerBound = (target: number): number => {
    if (candleTimeArray && candleTimeArray.length > 0) {
      let lo = 0, hi = candleTimeArray.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (candleTimeArray[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    }
    const arr = data.candles;
    let lo = 0, hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].time < target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const isLevelBrokenAtPlayhead = (h: StructureEvent, playheadTime: number): boolean => {
    const hType = h.type?.toUpperCase();
    if (hType !== "HH" && hType !== "LL" && hType !== "LH" && hType !== "HL") {
      return false;
    }

    const breakEvent = data.structures.find((b) => {
      const bType = b.type?.toUpperCase();
      if (bType !== "BOS" && bType !== "CHOCH") return false;
      if (b.time <= h.time || b.time > playheadTime) return false;
      const bDir = b.direction?.toUpperCase();
      const isHigh = hType === "HH" || hType === "LH";
      if (isHigh && bDir === "BULLISH") {
        return Math.abs(b.price - h.price) <= 0.08 || b.previous_price === h.price;
      } else if (!isHigh && bDir === "BEARISH") {
        return Math.abs(b.price - h.price) <= 0.08 || b.previous_price === h.price;
      }
      return false;
    });

    return breakEvent ? playheadTime >= breakEvent.time : false;
  };

  // Find true candle peak/valley formation time for HH/LL lines
  const findPeakValleyFormationTime = (
    price: number,
    stype: string,
    eventTime: number
  ): number => {
    const isHigh = stype === "HH" || stype === "LH";
    const startIdx = lowerBound(eventTime);
    if (startIdx < data.candles.length && data.candles[startIdx].time === eventTime) {
      const val = isHigh ? data.candles[startIdx].high : data.candles[startIdx].low;
      if (Math.abs(val - price) <= 0.08) {
        return eventTime;
      }
    }
    for (let i = startIdx; i >= Math.max(0, startIdx - 400); i--) {
      if (i < data.candles.length) {
        const c = data.candles[i];
        const val = isHigh ? c.high : c.low;
        if (Math.abs(val - price) <= 0.08) {
          return c.time;
        }
      }
    }
    return eventTime;
  };

  const findLevelFormationTime = (
    levelPrice: number,
    direction: string,
    eventTime: number,
    timeframe: string
  ): number | undefined => {
    const isBullish = direction?.toUpperCase() === 'BULLISH';
    const targetTypes = isBullish ? ["HH", "LH"] : ["LL", "HL"];
    let bestTime: number | undefined;
    let hasCandleMatch = false;

    for (const item of data.structures) {
      const itemType = item.type?.toUpperCase();
      if (targetTypes.includes(itemType) && item.time < eventTime && item.timeframe === timeframe) {
        if (Math.abs(item.price - levelPrice) <= 0.08) {
          const cIdx = lowerBound(item.time);
          const candle = data.candles[cIdx];
          const isExactPeak = candle && candle.time === item.time &&
            (isBullish ? Math.abs(candle.high - levelPrice) <= 0.08 : Math.abs(candle.low - levelPrice) <= 0.08);

          if (isExactPeak) {
            if (!hasCandleMatch || (bestTime !== undefined && item.time > bestTime)) {
              bestTime = item.time;
              hasCandleMatch = true;
            }
          } else if (!hasCandleMatch) {
            if (bestTime === undefined || item.time > bestTime) {
              bestTime = item.time;
            }
          }
        }
      }
    }

    if (!hasCandleMatch) {
      const startSearchIdx = lowerBound(eventTime);
      for (let i = startSearchIdx - 1; i >= 0; i--) {
        const c = data.candles[i];
        if (startSearchIdx - i > 400) break;
        const match = isBullish ? Math.abs(c.high - levelPrice) <= 0.08 : Math.abs(c.low - levelPrice) <= 0.08;
        if (match) {
          return c.time;
        }
      }
    }

    return bestTime;
  };

  const linesToDraw: StructureLineItem[] = [];

  for (const s of data.structures) {
    const typeUpper = s.type?.toUpperCase() ?? "";
    const dirUpper = s.direction?.toUpperCase() ?? "";
    const isBullish = dirUpper === "BULLISH";

    if (typeUpper === "BOS" || typeUpper === "CHOCH") {
      if (currentCandleTime < s.time) {
        continue;
      }

      const levelFormationTime = findLevelFormationTime(s.price, s.direction, s.time, s.timeframe);
      const startTime = levelFormationTime ?? s.previous_time ?? (s.time - 900);
      let endTime = s.time;

      const dirUp = isBullish;
      const startIdx = lowerBound(startTime + 1);
      const endIdx = lowerBound(endTime);
      for (let i = startIdx; i < endIdx; i++) {
        const c = data.candles[i];
        const crossed = dirUp ? c.close > s.price : c.close < s.price;
        if (crossed) {
          endTime = c.time;
          break;
        }
      }

      if (startTime < endTime) {
        linesToDraw.push({
          price: s.price,
          startTime,
          endTime,
          color: isBullish ? '#10b981' : '#ef4444',
          lineWidth: 2,
          lineStyle: typeUpper === "BOS" ? LineStyle.Solid : LineStyle.Dashed,
          label: `${typeUpper} ${s.price.toFixed(2)}`,
          isResistance: isBullish,
        });
      }
    } else if (typeUpper === "HH" || typeUpper === "LL" || typeUpper === "LH" || typeUpper === "HL") {
      if (isLevelBrokenAtPlayhead(s, currentCandleTime)) {
        continue;
      }

      // 1. Verified peak/valley formation time (attaches line strictly to the actual candle peak/valley)
      const startTime = findPeakValleyFormationTime(s.price, typeUpper, s.time);
      if (startTime > currentCandleTime) continue;

      // 2. Check if a subsequent CHOCH or BOS event completed or broke this structural level
      const breakEvent = data.structures.find((b) => {
        const bType = b.type?.toUpperCase();
        if (bType !== "BOS" && bType !== "CHOCH") return false;
        if (b.time <= startTime || b.time > currentCandleTime) return false;
        const prevPrice = b.previous_price;
        const prevMatch = prevPrice != null && Math.abs(prevPrice - s.price) <= 0.08;
        const priceMatch = Math.abs(b.price - s.price) <= 0.08;
        return prevMatch || priceMatch;
      });

      const startIdx = lowerBound(startTime + 1);
      const maxIdx = Math.min(startIdx + 20, data.candles.length);

      let endTime = currentCandleTime;
      let broke = false;

      if (breakEvent) {
        endTime = Math.min(breakEvent.time, currentCandleTime);
        broke = true;
      } else {
        for (let i = startIdx; i < maxIdx; i++) {
          const c = data.candles[i];
          if (c.time > currentCandleTime) break;
          const crossed = (typeUpper === "HH" || typeUpper === "LH") ? c.close > s.price : c.close < s.price;
          if (crossed) {
            endTime = c.time;
            broke = true;
            break;
          }
        }

        if (!broke && maxIdx > startIdx) {
          const maxCandleTime = data.candles[maxIdx - 1].time;
          endTime = Math.min(maxCandleTime, currentCandleTime);
        }
      }

      if (startTime < endTime) {
        const isHigh = typeUpper === "HH" || typeUpper === "LH";
        const color = isHigh ? '#60a5fa' : '#fb923c';
        linesToDraw.push({
          price: s.price,
          startTime,
          endTime,
          color,
          lineWidth: 1.5,
          lineStyle: LineStyle.Dotted,
          label: `${typeUpper} [M15] ${s.price.toFixed(2)}`,
          isResistance: isHigh,
        });
      }
    }
  }

  // Filter linesToDraw:
  // Strictly enforce single highest HH and lowest LL per active overlapping swing leg
  const filteredLinesToDraw: StructureLineItem[] = [];
  const sortedLines = [...linesToDraw].sort((a, b) => a.startTime - b.startTime);
  for (const line of sortedLines) {
    const isHh = line.label.startsWith("HH") || line.label.startsWith("LH");
    const isLl = line.label.startsWith("LL") || line.label.startsWith("HL");

    if (isHh) {
      // 1. De-duplicate identical level with same price & same formation time
      const dup = filteredLinesToDraw.find(existing => {
        const isExHh = existing.label.startsWith("HH") || existing.label.startsWith("LH");
        return isExHh && Math.abs(existing.price - line.price) <= 0.08 && existing.startTime === line.startTime;
      });
      if (dup) continue;

      // 2. Overlapping active cycle check
      const overlappingHh = filteredLinesToDraw.find(existing => {
        const isExHh = existing.label.startsWith("HH") || existing.label.startsWith("LH");
        return isExHh && (line.startTime <= existing.endTime && line.endTime >= existing.startTime);
      });

      if (overlappingHh) {
        if (line.price <= overlappingHh.price) {
          // Lower internal high in same active leg -> discard line
          continue;
        } else {
          // Higher peak in same active leg -> replace with highest peak
          const idx = filteredLinesToDraw.indexOf(overlappingHh);
          filteredLinesToDraw[idx] = line;
          continue;
        }
      }
    } else if (isLl) {
      // 1. De-duplicate identical level with same price & same formation time
      const dup = filteredLinesToDraw.find(existing => {
        const isExLl = existing.label.startsWith("LL") || existing.label.startsWith("HL");
        return isExLl && Math.abs(existing.price - line.price) <= 0.08 && existing.startTime === line.startTime;
      });
      if (dup) continue;

      // 2. Overlapping active cycle check
      const overlappingLl = filteredLinesToDraw.find(existing => {
        const isExLl = existing.label.startsWith("LL") || existing.label.startsWith("HL");
        return isExLl && (line.startTime <= existing.endTime && line.endTime >= existing.startTime);
      });

      if (overlappingLl) {
        if (line.price >= overlappingLl.price) {
          // Higher internal low in same active leg -> discard line
          continue;
        } else {
          // Lower valley in same active leg -> replace with lowest valley
          const idx = filteredLinesToDraw.indexOf(overlappingLl);
          filteredLinesToDraw[idx] = line;
          continue;
        }
      }
    }

    filteredLinesToDraw.push(line);
  }

  return filteredLinesToDraw;
}
