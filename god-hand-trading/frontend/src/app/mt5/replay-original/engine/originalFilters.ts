import type {
  EntryFilterParams,
  ReplayCandle,
  ReplayData,
  ReplayTrade,
  StructureEvent,
} from "../types.ts";

export function getSimpleMovingAverage(candles: ReplayCandle[], endIndex: number, period: number) {
  if (endIndex < period - 1) return null;

  let total = 0;
  for (let index = endIndex - period + 1; index <= endIndex; index += 1) {
    total += candles[index].close;
  }
  return total / period;
}

export function getEntryStructureInfo(entryTime: number, structures: StructureEvent[], direction?: string) {
  let latestType = "";
  let latestTypeBuy = "";
  let latestTypeSell = "";
  let bosCycleBuy = 0;
  let bosCycleSell = 0;

  for (const event of structures) {
    if (event.time > entryTime) break;
    if (event.timeframe && event.timeframe.toUpperCase() !== "M15") continue;

    const type = event.type?.toUpperCase() ?? "";
    const dir = (event.direction ?? "").toUpperCase();
    const isBull = dir.includes("BULL") || type.includes("BULL");
    const isBear = dir.includes("BEAR") || type.includes("BEAR");

    if (type.includes("CHOCH")) {
      latestType = "CHOCH";
      if (isBull) {
        latestTypeBuy = "CHOCH";
        bosCycleBuy = 0;
      }
      if (isBear) {
        latestTypeSell = "CHOCH";
        bosCycleSell = 0;
      }
      if (!isBull && !isBear) {
        latestTypeBuy = "CHOCH";
        latestTypeSell = "CHOCH";
        bosCycleBuy = 0;
        bosCycleSell = 0;
      }
    } else if (type.includes("BOS")) {
      latestType = "BOS";
      if (isBull) {
        latestTypeBuy = "BOS";
        bosCycleBuy += 1;
      }
      if (isBear) {
        latestTypeSell = "BOS";
        bosCycleSell += 1;
      }
      if (!isBull && !isBear) {
        latestTypeBuy = "BOS";
        latestTypeSell = "BOS";
        bosCycleBuy += 1;
        bosCycleSell += 1;
      }
    }
  }

  const dirUpper = (direction ?? "").toUpperCase();
  const isSell = dirUpper.includes("SELL") || dirUpper.includes("BEAR");
  const isBuy = dirUpper.includes("BUY") || dirUpper.includes("BULL");
  const effectiveLatestType = isSell ? (latestTypeSell || latestType) : (isBuy ? (latestTypeBuy || latestType) : latestType);
  const bosCycle = isSell ? bosCycleSell : bosCycleBuy;

  return { latestType: effectiveLatestType, bosCycle, bosCycleBuy, bosCycleSell };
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

export function getCandleAtOrBefore(candles: ReplayCandle[], time: number) {
  for (let index = candles.length - 1; index >= 0; index--) {
    if (candles[index].time <= time) return candles[index];
  }
  return null;
}

export function getCandleIndexAtOrBefore(candles: ReplayCandle[], time: number) {
  for (let index = candles.length - 1; index >= 0; index--) {
    if (candles[index].time <= time) return index;
  }
  return -1;
}

export function passesEAEntryFilters(
  trade: ReplayTrade,
  m15Candles: ReplayCandle[],
  h1Candles: ReplayCandle[],
  h4Candles: ReplayCandle[],
  params: EntryFilterParams,
) {
  const entryTime = trade.entry_time;
  if (entryTime === null) return false;

  const isBuy = trade.type.toUpperCase() === "BUY";
  const m15Index = getCandleIndexAtOrBefore(m15Candles, entryTime);
  // The EA evaluates rates[1], the last fully closed M15 bar, rather than the bar forming at entry.
  const m15Candle = m15Index > 0 ? m15Candles[m15Index - 1] : null;
  const currentPrice = (trade.entry_price != null && trade.entry_price > 0)
    ? trade.entry_price
    : (m15Index >= 0 ? (m15Candles[m15Index].open || m15Candles[m15Index].close) : (m15Candle?.close ?? 0));
  const h1Candle = getCandleAtOrBefore(h1Candles, entryTime);
  const h4Index = getCandleIndexAtOrBefore(h4Candles, entryTime);
  const h4Candle = h4Index >= 0 ? h4Candles[h4Index] : null;

  if (params.h1_ema200_filter && h1Candles.length > 0 && h1Candle?.ema200 != null && h1Candle.ema200 > 0 && currentPrice > 0) {
    if (isBuy ? currentPrice <= h1Candle.ema200 : currentPrice >= h1Candle.ema200) return false;
  }

  if (params.h4_ema_filter && h4Candles.length > 0 && h4Candle?.ema200 != null && h4Candle.ema200 > 0 && currentPrice > 0) {
    // Matches the EA: MathMax(ema * 0.0025, 500 * _Point), where XAUUSD _Point is 0.01.
    const gapThreshold = Math.max(h4Candle.ema200 * 0.0025, 5);
    if (isBuy ? currentPrice <= h4Candle.ema200 + gapThreshold : currentPrice >= h4Candle.ema200 - gapThreshold) return false;
  }

  if (params.ema_slope_filter) {
    const previousCandle = m15Index > 1 ? m15Candles[m15Index - 2] : null;
    if (m15Candle?.ema200 === null || m15Candle?.ema200 === undefined || previousCandle?.ema200 === null || previousCandle?.ema200 === undefined) return false;
    if (isBuy ? m15Candle.ema200 <= previousCandle.ema200 : m15Candle.ema200 >= previousCandle.ema200) return false;
  }

  if (params.body_ratio_filter) {
    if (!m15Candle) return false;
    const range = m15Candle.high - m15Candle.low;
    if (range > 0) {
      const bodyRatio = Math.abs(m15Candle.close - m15Candle.open) / range;
      let effectiveMinBodyRatio = 0.4;

      // Mirror the EA's H4 stretch-aware body-ratio override. A moderate,
      // aligned H4 trend with 16-hour momentum lowers the threshold to 15%.
      const h4MomentumCandle = h4Index >= 4 ? h4Candles[h4Index - 4] : null;
      if (h4Candle?.ema200 !== null && h4Candle?.ema200 !== undefined && h4MomentumCandle) {
        const h4GapPercent = ((h4Candle.close - h4Candle.ema200) / h4Candle.ema200) * 100;
        const h4Momentum = h4Candle.close - h4MomentumCandle.close;
        const aligned = isBuy ? h4GapPercent > 0 : h4GapPercent < 0;
        const momentumAligned = isBuy ? h4Momentum > 2 : h4Momentum < -2;
        const isModerateTrend = Math.abs(h4GapPercent) >= 0.5 && Math.abs(h4GapPercent) <= 1.8;
        if (isModerateTrend && aligned && momentumAligned) effectiveMinBodyRatio = 0.15;
      }

      if (bodyRatio < effectiveMinBodyRatio) return false;
    }
  }

  if (params.session_filter && new Date(entryTime * 1000).getUTCHours() === 1) return false;

  return true;
}

export function filterTradesByEntryParams(
  trades: ReplayTrade[],
  structures: StructureEvent[],
  params: EntryFilterParams,
  m15Candles: ReplayCandle[],
  h1Candles: ReplayCandle[],
  h4Candles: ReplayCandle[],
) {
  return trades.filter((trade) => {
    if (trade.status?.toUpperCase() !== "EXECUTED") return false;
    const entryTime = trade.entry_time;
    if (entryTime === null) return false;

    const { latestType, bosCycle } = getEntryStructureInfo(entryTime, structures, trade.type);
    const matchesStructureFilter = latestType === "CHOCH"
      ? params.entry_choch
      : latestType === "BOS"
        && (bosCycle === 1
          ? params.entry_bos
          : bosCycle >= 2
            && params.entry_bos_cycle_2_plus
            && (params.max_bos_cycle === 0 || bosCycle <= params.max_bos_cycle));

    return matchesStructureFilter && passesEAEntryFilters(trade, m15Candles, h1Candles, h4Candles, params);
  });
}

export function getReplayFilterRejectReason(
  trade: ReplayTrade,
  structures: StructureEvent[],
  m15Candles: ReplayCandle[],
  h1Candles: ReplayCandle[],
  h4Candles: ReplayCandle[],
  params: EntryFilterParams,
) {
  const entryTime = trade.entry_time;
  if (entryTime === null) return "Missing entry time";

  const { latestType, bosCycle } = getEntryStructureInfo(entryTime, structures, trade.type);
  if (latestType === "CHOCH" && !params.entry_choch) return "CHoCH Filter (Disabled)";
  if (latestType === "BOS") {
    if (bosCycle === 1 && !params.entry_bos) return "BOS 1 Filter (Disabled)";
    if (bosCycle >= 2 && !params.entry_bos_cycle_2_plus) return "BOS 2+ Filter (Disabled)";
    if (params.max_bos_cycle > 0 && bosCycle > params.max_bos_cycle) return `Max BOS Cycle Limit (${params.max_bos_cycle})`;
  }

  const isBuy = trade.type.toUpperCase() === "BUY";
  const m15Index = getCandleIndexAtOrBefore(m15Candles, entryTime);
  const m15Candle = m15Index > 0 ? m15Candles[m15Index - 1] : null;
  const currentPrice = (trade.entry_price != null && trade.entry_price > 0)
    ? trade.entry_price
    : (m15Index >= 0 ? (m15Candles[m15Index].open || m15Candles[m15Index].close) : (m15Candle?.close ?? 0));
  const h1Candle = getCandleAtOrBefore(h1Candles, entryTime);
  const h4Candle = getCandleAtOrBefore(h4Candles, entryTime);

  if (params.session_filter && new Date(entryTime * 1000).getUTCHours() === 1) return "Session Filter (01:00 UTC)";
  if (params.h1_ema200_filter && h1Candles.length > 0 && h1Candle?.ema200 != null && h1Candle.ema200 > 0 && currentPrice > 0 && (isBuy ? currentPrice <= h1Candle.ema200 : currentPrice >= h1Candle.ema200)) return "H1 EMA200 Filter";
  if (params.h4_ema_filter && h4Candles.length > 0 && h4Candle?.ema200 != null && h4Candle.ema200 > 0 && currentPrice > 0) {
    const gapThreshold = Math.max(h4Candle.ema200 * 0.0025, 5);
    if (isBuy ? currentPrice <= h4Candle.ema200 + gapThreshold : currentPrice >= h4Candle.ema200 - gapThreshold) return "H4 EMA Filter";
  }
  if (params.ema_slope_filter) {
    const previousCandle = m15Index > 1 ? m15Candles[m15Index - 2] : null;
    if (m15Candle?.ema200 === null || m15Candle?.ema200 === undefined || previousCandle?.ema200 === null || previousCandle?.ema200 === undefined || (isBuy ? m15Candle.ema200 <= previousCandle.ema200 : m15Candle.ema200 >= previousCandle.ema200)) return "EMA Slope Filter";
  }
  if (params.body_ratio_filter && !passesEAEntryFilters({ ...trade }, m15Candles, h1Candles, h4Candles, { ...params, h1_ema200_filter: false, h4_ema_filter: false, ema_slope_filter: false, session_filter: false })) return "Body Ratio Filter";
  if (trade.reject_reason && trade.reject_reason !== "N/A") {
    return trade.reject_reason;
  }
  return "Filter Rejection";
}

export const getTimestampSeconds = (timeVal: any): number => {
  if (timeVal === null || timeVal === undefined) return 0;
  if (typeof timeVal === "number") return timeVal;
  if (typeof timeVal === "string") {
    const num = Number(timeVal);
    if (!isNaN(num)) return num;
    const parsed = Date.parse(timeVal);
    if (!isNaN(parsed)) return Math.floor(parsed / 1000);
  }
  return 0;
};

export function createLocalStructureCandidateTrades(
  data: ReplayData,
  m15Candles: ReplayCandle[],
  h1Candles: ReplayCandle[],
  h4Candles: ReplayCandle[],
  params: EntryFilterParams,
): ReplayTrade[] {
  const candleByTime = new Map(data.candles.map((candle) => [candle.time, candle]));
  const seenEventTimes = new Set<number>();

  return data.structures.flatMap((event) => {
    const typeUpper = event.type?.toUpperCase() ?? "";
    const isChoch = typeUpper.includes("CHOCH");
    const isBos = typeUpper.includes("BOS");
    if (!isChoch && !isBos) return [];

    const eventSec = getTimestampSeconds(event.time);
    if (eventSec === 0 || seenEventTimes.has(eventSec)) return [];
    seenEventTimes.add(eventSec);

    const candidateEntryTime = eventSec + 900; // Open of the next bar (exact MT5 execution time)

    const candleObj = candleByTime.get(eventSec);
    const rawPrice = candleObj?.close;
    const direction = event.direction?.toUpperCase() ?? "";
    if (rawPrice === undefined || (!direction.includes("BULL") && !direction.includes("BEAR"))) return [];

    const isBuy = direction.includes("BULL");
    const spreadPts = (candleObj?.spread != null && candleObj.spread > 0) ? candleObj.spread : 3;
    const entryPrice = isBuy ? Number((rawPrice + (spreadPts * 0.01)).toFixed(2)) : rawPrice;

    const candidate: ReplayTrade = {
      ticket: 0,
      type: isBuy ? "BUY" : "SELL",
      status: "EXECUTED",
      reject_reason: null,
      entry_price: entryPrice,
      exit_price: null,
      sl: null,
      tp: null,
      net_profit: null,
      session: isChoch ? "CHOCH" : "BOS",
      entry_time: candidateEntryTime,
      exit_time: null,
      lot_size: 0.01,
    };

    const { latestType, bosCycle } = getEntryStructureInfo(eventSec, data.structures, candidate.type);
    const matchesStructureFilter = latestType === "CHOCH"
      ? params.entry_choch
      : latestType === "BOS"
        && (bosCycle === 1
          ? params.entry_bos
          : bosCycle >= 2
            && params.entry_bos_cycle_2_plus
            && (params.max_bos_cycle === 0 || bosCycle <= params.max_bos_cycle));

    const passesFilters = matchesStructureFilter && passesEAEntryFilters(candidate, m15Candles, h1Candles, h4Candles, params);
    return [{
      ...candidate,
      status: passesFilters ? "EXECUTED" : "REJECTED",
      reject_reason: passesFilters ? null : getReplayFilterRejectReason(candidate, data.structures, m15Candles, h1Candles, h4Candles, params),
    }];
  });
}

export function getProcessedReplayTrades(
  data: ReplayData,
  structures: StructureEvent[],
  params: EntryFilterParams,
  m15Candles: ReplayCandle[],
  h1Candles: ReplayCandle[],
  h4Candles: ReplayCandle[],
  isLLMActive?: boolean,
): { executedTrades: ReplayTrade[]; rejectedTrades: ReplayTrade[] } {
  // When LLM mode is active, trades are governed exclusively by live LLM session decisions.
  if (isLLMActive) {
    return { executedTrades: [], rejectedTrades: [] };
  }

  const executedTrades: ReplayTrade[] = [];
  const rejectedTrades: ReplayTrade[] = [];

  // Option B: 100% Pure Independent Simulator
  // Trade positions are synthesized directly from verified market structures (CHoCH / BoS) and candle OHLC.
  const rawCandidates = createLocalStructureCandidateTrades(data, m15Candles, h1Candles, h4Candles, params);

  const seenBuckets = new Set<string>();
  const allCandidates: ReplayTrade[] = [];
  for (const t of rawCandidates) {
    if (t.entry_time === null || t.entry_time === undefined) continue;
    const ts = getTimestampSeconds(t.entry_time);
    const candleBucket = Math.round(ts / 900) * 900;
    const key = `${t.type}_${candleBucket}`;
    if (seenBuckets.has(key)) continue;
    seenBuckets.add(key);
    allCandidates.push({
      ...t,
      entry_time: ts,
    });
  }

  // Sort chronologically (ASC) and assign sequential ticket numbers 1, 2, 3, 4 ... across CHoCH & BoS
  allCandidates.sort((a, b) => (a.entry_time ?? 0) - (b.entry_time ?? 0));
  allCandidates.forEach((trade, idx) => {
    trade.ticket = idx + 1;
  });

  for (const trade of allCandidates) {
    if (trade.entry_time === null) continue;

    const { latestType, bosCycle } = getEntryStructureInfo(trade.entry_time, structures, trade.type);
    const matchesStructureFilter = latestType === "CHOCH"
      ? params.entry_choch
      : latestType === "BOS"
        && (bosCycle === 1
          ? params.entry_bos
          : bosCycle >= 2
            && params.entry_bos_cycle_2_plus
            && (params.max_bos_cycle === 0 || bosCycle <= params.max_bos_cycle));

    const passesFilters = matchesStructureFilter && passesEAEntryFilters(trade, m15Candles, h1Candles, h4Candles, params);

    if (passesFilters) {
      executedTrades.push({
        ...trade,
        status: "EXECUTED",
        reject_reason: null,
      });
    } else {
      rejectedTrades.push({
        ...trade,
        status: "REJECTED",
        reject_reason: getReplayFilterRejectReason(trade, structures, m15Candles, h1Candles, h4Candles, params),
      });
    }
  }

  return { executedTrades, rejectedTrades };
}
