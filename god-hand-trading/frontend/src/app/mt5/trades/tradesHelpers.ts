import { filterValidStructurePoints } from "../utils/structureLineFilter.ts";
import type {
  AvailableMonthOption,
  BacktestTradeInput,
  ChartCandle,
  MonthlyPnlItem,
  MonthlyTradeDetail,
  StructureLineRenderItem,
  StructureLinesInput,
  StructurePoint,
  Trade,
  TradesStats,
} from "./types.ts";

export const AVAILABLE_MONTHS: AvailableMonthOption[] = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const TIMEFRAME_PERIOD_SECONDS: Record<string, number> = {
  M15: 900,
  M30: 1800,
  H1: 3600,
  H4: 14400,
  D1: 86400,
};

const LINE_STYLE_SOLID = 0;
const LINE_STYLE_DOTTED = 1;
const LINE_STYLE_DASHED = 2;

export function toUnixSeconds(timestamp: number): number {
  return timestamp > 1e10 ? Math.floor(timestamp / 1000) : timestamp;
}

export function formatChartTime(
  time: number,
  displayMode: string,
  brokerOffset: number
): string {
  const date = new Date(time * 1000);
  let day: string;
  let month: string;
  let year: number;
  let hours: string;
  let minutes: string;

  if (displayMode === "utc") {
    day = String(date.getUTCDate()).padStart(2, "0");
    month = INDONESIAN_MONTHS[date.getUTCMonth()];
    year = date.getUTCFullYear();
    hours = String(date.getUTCHours()).padStart(2, "0");
    minutes = String(date.getUTCMinutes()).padStart(2, "0");
  } else if (displayMode === "broker") {
    const brokerTime = new Date((time + brokerOffset * 3600) * 1000);
    day = String(brokerTime.getUTCDate()).padStart(2, "0");
    month = INDONESIAN_MONTHS[brokerTime.getUTCMonth()];
    year = brokerTime.getUTCFullYear();
    hours = String(brokerTime.getUTCHours()).padStart(2, "0");
    minutes = String(brokerTime.getUTCMinutes()).padStart(2, "0");
  } else {
    day = String(date.getDate()).padStart(2, "0");
    month = INDONESIAN_MONTHS[date.getMonth()];
    year = date.getFullYear();
    hours = String(date.getHours()).padStart(2, "0");
    minutes = String(date.getMinutes()).padStart(2, "0");
  }

  return `${day} ${month} ${year} ${hours}:${minutes}`;
}

export function getActualLotSize(t: {
  entry_price?: number;
  exit_price?: number;
  net_profit?: number;
  lot_size?: number;
}): number {
  const entry = t.entry_price ?? 0;
  const exit = t.exit_price ?? 0;
  const netProfit = t.net_profit ?? 0;
  const priceDiff = Math.abs(exit - entry);

  if (priceDiff > 0.01) {
    const calculatedLot = Math.abs(netProfit) / (priceDiff * 100);
    const roundedLot = Math.round(calculatedLot * 100) / 100;
    if (roundedLot >= 0.01 && roundedLot <= 50.0) {
      return roundedLot;
    }
  }
  return t.lot_size ?? 0.05;
}

export function processCandles(
  candles: Array<{
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    ema200?: number;
  }>
): ChartCandle[] {
  return candles.map((candle) => ({
    time: candle.time,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    ema200: candle.ema200,
  }));
}

export function getWindowStartDate(centerDate: string): string {
  const windowStart = new Date(`${centerDate}T00:00:00Z`);
  windowStart.setUTCMonth(windowStart.getUTCMonth() - 3);
  return windowStart.toISOString().split("T")[0];
}

export function getCandlesPerDay(timeframe: string): number {
  if (timeframe === "H1") return 24;
  if (timeframe === "H4") return 6;
  if (timeframe === "D1" || timeframe === "D") return 1;
  return 96;
}

export function computeTradesPeriodStats(
  tradesList: BacktestTradeInput[],
  selectedYear: string,
  selectedMonth: string
): { stats: TradesStats; mappedTrades: Trade[] } {
  const startTimestamp = Date.parse(`${selectedYear}-01-01T00:00:00Z`) / 1000;

  const nextMonth = parseInt(selectedMonth, 10) + 1;
  const endYear =
    nextMonth > 12 ? parseInt(selectedYear, 10) + 1 : parseInt(selectedYear, 10);
  const endMonth = nextMonth > 12 ? 1 : nextMonth;
  const endMonthStr = String(endMonth).padStart(2, "0");
  const endTimestamp =
    Date.parse(`${endYear}-${endMonthStr}-01T00:00:00Z`) / 1000;

  const isClosedTrade = (t: BacktestTradeInput): boolean =>
    t.exit_time_ts !== null &&
    t.exit_time !== null &&
    t.exit_time !== "1970.01.01 00:00:00";

  const filteredClosed = tradesList.filter((t) => {
    if (!isClosedTrade(t)) return false;
    const exitTs = t.exit_time_ts as number;
    return exitTs >= startTimestamp && exitTs < endTimestamp;
  });

  const filteredOpen = tradesList.filter((t) => {
    if (isClosedTrade(t)) return false;
    return t.entry_time_ts >= startTimestamp && t.entry_time_ts < endTimestamp;
  });

  const totalTrades = filteredClosed.length;
  const winCount = filteredClosed.filter((t) => t.profit > 0).length;
  const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
  const totalPnL = filteredClosed.reduce((sum, t) => sum + t.profit, 0);

  const mappedTrades: Trade[] = [...filteredClosed, ...filteredOpen].map(
    (t) => {
      const ticket = t.ticket;
      const tradeId =
        t.trade_id ||
        (ticket
          ? `#TRD-${String(ticket).padStart(3, "0")}`
          : `#TRD-${t.entry_time_ts}`);
      return {
        trade_id: tradeId,
        symbol: t.symbol ?? "XAUUSD",
        type: t.type,
        entry_price: t.entry_price,
        exit_price: t.exit_price ?? null,
        lot_size: t.lot_size,
        pnl: t.profit,
        status: isClosedTrade(t) ? "CLOSED" : "OPEN",
        open_time: t.entry_time,
      };
    }
  );

  mappedTrades.sort(
    (a, b) => new Date(b.open_time).getTime() - new Date(a.open_time).getTime()
  );

  return {
    stats: {
      total_trades: totalTrades,
      win_rate: winRate,
      total_pnl: totalPnL,
      open_positions: filteredOpen.length,
    },
    mappedTrades,
  };
}

export function filterTradesList(trades: Trade[], activeFilter: string): Trade[] {
  return trades.filter((trade) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "open") return trade.status === "OPEN";
    if (activeFilter === "closed") return trade.status === "CLOSED";
    if (activeFilter === "profit") return trade.pnl > 0;
    if (activeFilter === "loss") return trade.pnl < 0;
    return true;
  });
}

export function filterMonthlyPnlList(
  monthlyPNL: MonthlyPnlItem[],
  yearFilter: string,
  performanceFilter: "all" | "profit" | "loss"
): MonthlyPnlItem[] {
  return monthlyPNL.filter((month) => {
    if (yearFilter !== "all" && String(month.year) !== yearFilter) {
      return false;
    }
    const netProfit = month.net_profit ?? 0;
    if (performanceFilter === "profit" && netProfit <= 0) {
      return false;
    }
    if (performanceFilter === "loss" && netProfit >= 0) {
      return false;
    }
    return true;
  });
}

export function computeMonthlyModalSummary(trades: MonthlyTradeDetail[]): {
  totalTrades: number;
  winRate: number;
  netPnl: number;
  sortedTrades: MonthlyTradeDetail[];
} {
  const totalTrades = trades.length;
  const wins = trades.filter((t) => t.net_profit > 0).length;
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const netPnl = trades.reduce((sum, t) => sum + t.net_profit, 0);
  const sortedTrades = [...trades].sort((a, b) => {
    const ta = a.entry_time ?? "";
    const tb = b.entry_time ?? "";
    if (typeof ta === "number" && typeof tb === "number") return ta - tb;
    return String(ta).localeCompare(String(tb));
  });
  return { totalTrades, winRate, netPnl, sortedTrades };
}

export function lowerBound(sortedNumbers: number[], target: number): number {
  let lo = 0;
  let hi = sortedNumbers.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedNumbers[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function buildCandleTimeIndex(candles: ChartCandle[]): {
  candleTimeMap: Map<number, ChartCandle>;
  candleTimeArray: number[];
} {
  const candleTimeMap = new Map<number, ChartCandle>();
  const candleTimeArray: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    candleTimeMap.set(c.time, c);
    candleTimeArray.push(c.time);
  }
  return { candleTimeMap, candleTimeArray };
}

export function computeStructureHash(
  activeTimeframe: string,
  candles: ChartCandle[],
  structureLines: StructureLinesInput
): string {
  const shouldFilterByTimeframe = activeTimeframe === "M15";
  const filterCount = (items?: Array<{ timeframe?: string }>) => {
    if (!items) return 0;
    return shouldFilterByTimeframe
      ? items.filter((item) => item.timeframe === "M15").length
      : items.length;
  };
  const lastCandleTime =
    candles.length > 0 ? candles[candles.length - 1].time : 0;
  return `${activeTimeframe}|${candles.length}|${lastCandleTime}|${structureLines.total_points}|${filterCount(structureLines.bos_lines)}|${filterCount(structureLines.choch_lines)}|${filterCount(structureLines.hh_points)}|${filterCount(structureLines.ll_points)}`;
}

export function parseTradeEntryTimestamp(entryTime: string): {
  year: string;
  month: string;
  timestamp: number;
} {
  const timeParts = entryTime.split(" ")[0].split(".");
  const year = timeParts[0];
  const month = timeParts[1];
  const formattedTime =
    entryTime.replace(/\./g, "-").replace(" ", "T") + "Z";
  const timestamp = Date.parse(formattedTime) / 1000;
  return { year, month, timestamp };
}

export function buildStructureOverlayLines(params: {
  candlesToUse: ChartCandle[];
  structureLines: StructureLinesInput;
  activeTimeframe: string;
  chartFromDate: string;
  priceDecimals: number;
  structurePriceTolerance: number;
}): StructureLineRenderItem[] {
  const {
    candlesToUse,
    structureLines,
    activeTimeframe,
    chartFromDate,
    priceDecimals,
    structurePriceTolerance,
  } = params;

  const shouldFilterByTimeframe = activeTimeframe === "M15";
  const filterByTimeframe = <T extends { timeframe?: string }>(
    items: T[] | undefined | null
  ): T[] => {
    if (!items) return [];
    return shouldFilterByTimeframe
      ? items.filter((item) => item.timeframe === "M15")
      : items;
  };

  const fromTimestamp =
    candlesToUse.length > 0
      ? candlesToUse[0].time
      : Date.parse(chartFromDate) / 1000;
  const filterByDateRange = <T extends { timestamp: number }>(
    items: T[] | undefined | null
  ): T[] => {
    if (!items) return [];
    const threshold = fromTimestamp - 7 * 24 * 3600;
    return items.filter((item) => toUnixSeconds(item.timestamp) >= threshold);
  };

  const filteredBosLines = filterByDateRange(
    filterByTimeframe(structureLines.bos_lines)
  );
  const filteredChochLines = filterByDateRange(
    filterByTimeframe(structureLines.choch_lines)
  );
  const rawFilteredHhPoints = filterByDateRange(
    filterByTimeframe(structureLines.hh_points)
  );
  const rawFilteredLlPoints = filterByDateRange(
    filterByTimeframe(structureLines.ll_points)
  );

  const { candleTimeMap, candleTimeArray } = buildCandleTimeIndex(candlesToUse);

  const PRICE_TOLERANCE_VAL = structurePriceTolerance;
  const filteredHhPoints = filterValidStructurePoints(rawFilteredHhPoints, {
    lineType: "HH",
    activeTimeframe,
    candles: candlesToUse,
    candleTimeMap,
    tolerance: PRICE_TOLERANCE_VAL,
  });
  const filteredLlPoints = filterValidStructurePoints(rawFilteredLlPoints, {
    lineType: "LL",
    activeTimeframe,
    candles: candlesToUse,
    candleTimeMap,
    tolerance: PRICE_TOLERANCE_VAL,
  });

  const getPriceBucket = (p: number) => Math.round(p / PRICE_TOLERANCE_VAL);

  const hhFormationMap = new Map<number, number>();
  filteredHhPoints.forEach((point: StructurePoint) => {
    const bucket = getPriceBucket(point.price);
    const t = toUnixSeconds(point.timestamp);
    const existing = hhFormationMap.get(bucket);
    if (existing === undefined || t < existing) {
      hhFormationMap.set(bucket, t);
    }
  });

  const llFormationMap = new Map<number, number>();
  filteredLlPoints.forEach((point: StructurePoint) => {
    const bucket = getPriceBucket(point.price);
    const t = toUnixSeconds(point.timestamp);
    const existing = llFormationMap.get(bucket);
    if (existing === undefined || t < existing) {
      llFormationMap.set(bucket, t);
    }
  });

  const findLevelFormationTime = (
    levelPrice: number,
    direction: string
  ): number | undefined => {
    const isBullish = (direction || "").toUpperCase() === "BULLISH";
    const bucket = getPriceBucket(levelPrice);
    let matchTime: number | undefined;
    const mapToUse = isBullish ? hhFormationMap : llFormationMap;

    for (const b of [bucket - 1, bucket, bucket + 1]) {
      const t = mapToUse.get(b);
      if (t !== undefined) {
        if (matchTime === undefined || t < matchTime) {
          matchTime = t;
        }
      }
    }
    return matchTime;
  };

  const linesToDraw: StructureLineRenderItem[] = [];

  const createHorizontalLine = (
    price: number,
    timestamp: number,
    color: string,
    lineWidth: number,
    lineStyle: number,
    label: string,
    lineType?: "HH" | "LL" | "BOS_CHOCH",
    levelFormationTime?: number
  ) => {
    const eventTimeSeconds = toUnixSeconds(timestamp);

    let startTimeSeconds: number;
    let endTimeSeconds: number;

    const lastCandleTime: number | null =
      candlesToUse.length > 0
        ? candlesToUse[candlesToUse.length - 1].time
        : null;

    if (lineType === "BOS_CHOCH") {
      const timeframePeriod = TIMEFRAME_PERIOD_SECONDS[activeTimeframe] ?? 900;
      const formationFallback = Math.max(0, eventTimeSeconds - timeframePeriod);
      startTimeSeconds = levelFormationTime ?? formationFallback;
      endTimeSeconds = eventTimeSeconds;

      const dirUp = color === "#10b981";
      const bosStart = lowerBound(candleTimeArray, startTimeSeconds + 1);
      for (let i = bosStart; i < candleTimeArray.length; i++) {
        const candle = candlesToUse[i];
        if (candle.time > endTimeSeconds) break;
        const crossed = dirUp ? candle.high > price : candle.low < price;
        if (crossed) {
          endTimeSeconds = candle.time;
          break;
        }
      }
    } else {
      startTimeSeconds = eventTimeSeconds;
      endTimeSeconds = lastCandleTime ?? eventTimeSeconds;
    }

    if (lineType === "HH" || lineType === "LL") {
      const hhStart = lowerBound(candleTimeArray, startTimeSeconds + 1);
      const endIdx = Math.min(hhStart + 20, candleTimeArray.length);
      let broke = false;
      for (let i = hhStart; i < endIdx; i++) {
        const candle = candlesToUse[i];
        if (lineType === "HH" ? candle.high > price : candle.low < price) {
          endTimeSeconds = candle.time;
          broke = true;
          break;
        }
      }
      if (!broke && endIdx > hhStart) {
        endTimeSeconds = candlesToUse[endIdx - 1].time;
      }
    }

    let actualStartTime = startTimeSeconds;
    const matchingCandle = candleTimeMap.get(startTimeSeconds);

    if (!matchingCandle) {
      const idx = lowerBound(candleTimeArray, startTimeSeconds);
      if (idx > 0) {
        actualStartTime = candleTimeArray[idx - 1];
      } else if (idx < candleTimeArray.length) {
        actualStartTime = candleTimeArray[idx];
      }
    }

    if (actualStartTime >= endTimeSeconds) {
      return false;
    }

    linesToDraw.push({
      price,
      startTime: actualStartTime,
      endTime: endTimeSeconds,
      color,
      lineWidth,
      lineStyle,
      label,
      isResistance: lineType !== "LL",
    });
    return true;
  };

  filteredBosLines.forEach((bos) => {
    const color =
      (bos.direction || "").toUpperCase() === "BULLISH" ? "#10b981" : "#ef4444";
    const formationTime = bos.price
      ? findLevelFormationTime(bos.price, bos.direction)
      : undefined;
    createHorizontalLine(
      bos.price,
      bos.timestamp,
      color,
      2,
      LINE_STYLE_SOLID,
      `BoS ${bos.price.toFixed(priceDecimals)}`,
      "BOS_CHOCH",
      formationTime
    );
  });

  filteredChochLines.forEach((choch) => {
    const eventTime = choch.timestamp;
    const formationTime = choch.price
      ? findLevelFormationTime(choch.price, choch.direction)
      : undefined;
    const color =
      (choch.direction || "").toUpperCase() === "BULLISH"
        ? "#10b981"
        : "#ef4444";
    createHorizontalLine(
      choch.price,
      eventTime,
      color,
      2,
      LINE_STYLE_DASHED,
      `CHoCH ${choch.price.toFixed(priceDecimals)}`,
      "BOS_CHOCH",
      formationTime
    );
  });

  const bosChochPrices = new Set<number>();
  const PRICE_TOLERANCE = structurePriceTolerance;
  [...filteredBosLines, ...filteredChochLines].forEach((evt) => {
    if (evt.price != null) {
      bosChochPrices.add(Math.round(evt.price / PRICE_TOLERANCE));
    }
  });
  const priceMatchesBosChoch = (price: number): boolean => {
    if (bosChochPrices.size === 0) return false;
    const key = Math.round(price / PRICE_TOLERANCE);
    return (
      bosChochPrices.has(key) ||
      bosChochPrices.has(key - 1) ||
      bosChochPrices.has(key + 1)
    );
  };

  if (filteredHhPoints && filteredHhPoints.length > 0) {
    filteredHhPoints.forEach((hh) => {
      if (priceMatchesBosChoch(hh.price)) return;
      const isH1 = hh.timeframe === "H1";
      const color = isH1 ? "#1e40af" : "#60a5fa";
      const lineWidth = isH1 ? 2 : 1.5;
      const lineStyle = isH1 ? LINE_STYLE_DASHED : LINE_STYLE_DOTTED;
      const label = `HH [${hh.timeframe}] ${hh.price.toFixed(priceDecimals)}`;
      createHorizontalLine(
        hh.price,
        hh.timestamp,
        color,
        lineWidth,
        lineStyle,
        label,
        "HH"
      );
    });
  }

  if (filteredLlPoints && filteredLlPoints.length > 0) {
    filteredLlPoints.forEach((ll) => {
      if (priceMatchesBosChoch(ll.price)) return;
      const isH1 = ll.timeframe === "H1";
      const color = isH1 ? "#c2410c" : "#fb923c";
      const lineWidth = isH1 ? 2 : 1.5;
      const lineStyle = isH1 ? LINE_STYLE_DASHED : LINE_STYLE_DOTTED;
      const label = `LL [${ll.timeframe}] ${ll.price.toFixed(priceDecimals)}`;
      createHorizontalLine(
        ll.price,
        ll.timestamp,
        color,
        lineWidth,
        lineStyle,
        label,
        "LL"
      );
    });
  }

  return linesToDraw;
}

export function buildRongsokanStructureOverlayLines(params: {
  candlesToUse: ChartCandle[];
  structureLines: StructureLinesInput;
  activeTimeframe: string;
  chartFromDate: string;
}): StructureLineRenderItem[] {
  const { candlesToUse, structureLines, activeTimeframe, chartFromDate } = params;

  const shouldFilterByTimeframe = activeTimeframe === "M15";
  const filterByTimeframe = <T extends { timeframe?: string }>(
    items: T[] | undefined | null
  ): T[] => {
    if (!items) return [];
    return shouldFilterByTimeframe
      ? items.filter((item) => item.timeframe === "M15")
      : items;
  };

  const fromTimestamp = Date.parse(chartFromDate) / 1000;
  const filterByDateRange = <T extends { timestamp: number }>(
    items: T[] | undefined | null
  ): T[] => {
    if (!items) return [];
    const threshold = fromTimestamp - 7 * 24 * 3600;
    return items.filter((item) => toUnixSeconds(item.timestamp) >= threshold);
  };

  const filteredBosLines = filterByDateRange(
    filterByTimeframe(structureLines.bos_lines)
  );
  const filteredChochLines = filterByDateRange(
    filterByTimeframe(structureLines.choch_lines)
  );
  const filteredHhPoints = filterByDateRange(
    filterByTimeframe(structureLines.hh_points)
  );
  const filteredLlPoints = filterByDateRange(
    filterByTimeframe(structureLines.ll_points)
  );

  const { candleTimeMap, candleTimeArray } = buildCandleTimeIndex(candlesToUse);
  const linesToPrimitive: StructureLineRenderItem[] = [];

  const createHorizontalLine = (
    price: number,
    timestamp: number,
    color: string,
    lineWidth: number,
    lineStyle: number,
    label: string,
    lineType?: "HH" | "LL" | "BOS_CHOCH",
    levelFormationTime?: number
  ) => {
    const eventTimeSeconds = toUnixSeconds(timestamp);

    let startTimeSeconds: number;
    let endTimeSeconds: number;

    const lastCandleTime: number | null =
      candlesToUse.length > 0
        ? candlesToUse[candlesToUse.length - 1].time
        : null;

    if (lineType === "BOS_CHOCH") {
      const timeframePeriod = TIMEFRAME_PERIOD_SECONDS[activeTimeframe] ?? 900;
      const formationFallback = Math.max(0, eventTimeSeconds - timeframePeriod);
      startTimeSeconds = levelFormationTime ?? formationFallback;
      endTimeSeconds = eventTimeSeconds;

      const dirUp = color === "#10b981";
      const bosStart = lowerBound(candleTimeArray, startTimeSeconds + 1);
      for (let i = bosStart; i < candleTimeArray.length; i++) {
        const candle = candlesToUse[i];
        if (candle.time > endTimeSeconds) break;
        const crossed = dirUp ? candle.high > price : candle.low < price;
        if (crossed) {
          endTimeSeconds = candle.time;
          break;
        }
      }
    } else {
      startTimeSeconds = eventTimeSeconds;
      endTimeSeconds = lastCandleTime ?? eventTimeSeconds;
    }

    if (lineType === "HH" || lineType === "LL") {
      const hhStart = lowerBound(candleTimeArray, startTimeSeconds + 1);
      const endIdx = Math.min(hhStart + 20, candleTimeArray.length);
      let broke = false;
      for (let i = hhStart; i < endIdx; i++) {
        const candle = candlesToUse[i];
        if (lineType === "HH" ? candle.high > price : candle.low < price) {
          endTimeSeconds = candle.time;
          broke = true;
          break;
        }
      }
      if (!broke && endIdx > hhStart) {
        endTimeSeconds = candlesToUse[endIdx - 1].time;
      }
    }

    let actualStartTime = startTimeSeconds;
    const matchingCandle = candleTimeMap.get(startTimeSeconds);

    if (!matchingCandle) {
      const idx = lowerBound(candleTimeArray, startTimeSeconds);
      if (idx > 0) {
        actualStartTime = candleTimeArray[idx - 1];
      } else if (idx < candleTimeArray.length) {
        actualStartTime = candleTimeArray[idx];
      }
    }

    if (actualStartTime >= endTimeSeconds) {
      return false;
    }

    linesToPrimitive.push({
      price,
      startTime: actualStartTime,
      endTime: endTimeSeconds,
      color,
      lineWidth,
      lineStyle,
      label,
      isResistance: lineType !== "LL",
    });
    return true;
  };

  const PRICE_TOLERANCE_VAL = 0.05;
  const getPriceBucket = (p: number) => Math.round(p / PRICE_TOLERANCE_VAL);

  const hhFormationMap = new Map<number, number>();
  filteredHhPoints.forEach((point) => {
    const bucket = getPriceBucket(point.price);
    const t = toUnixSeconds(point.timestamp);
    const existing = hhFormationMap.get(bucket);
    if (existing === undefined || t < existing) {
      hhFormationMap.set(bucket, t);
    }
  });

  const llFormationMap = new Map<number, number>();
  filteredLlPoints.forEach((point) => {
    const bucket = getPriceBucket(point.price);
    const t = toUnixSeconds(point.timestamp);
    const existing = llFormationMap.get(bucket);
    if (existing === undefined || t < existing) {
      llFormationMap.set(bucket, t);
    }
  });

  const findLevelFormationTime = (
    levelPrice: number,
    direction: string
  ): number | undefined => {
    const isBullish = direction === "BULLISH";
    const bucket = getPriceBucket(levelPrice);
    let matchTime: number | undefined;
    const mapToUse = isBullish ? hhFormationMap : llFormationMap;

    for (const b of [bucket - 1, bucket, bucket + 1]) {
      const t = mapToUse.get(b);
      if (t !== undefined) {
        if (matchTime === undefined || t < matchTime) {
          matchTime = t;
        }
      }
    }
    return matchTime;
  };

  const linesToDraw: Array<{
    price: number;
    timestamp: number;
    color: string;
    lineWidth: number;
    lineStyle: number;
    label: string;
    lineType?: "HH" | "LL" | "BOS_CHOCH";
    levelFormationTime?: number;
  }> = [];

  filteredBosLines.forEach((bos) => {
    const color = bos.direction === "BULLISH" ? "#10b981" : "#ef4444";
    const formationTime = bos.price
      ? findLevelFormationTime(bos.price, bos.direction)
      : undefined;
    linesToDraw.push({
      price: bos.price,
      timestamp: bos.timestamp,
      color,
      lineWidth: 2,
      lineStyle: LINE_STYLE_SOLID,
      label: `BoS ${bos.price.toFixed(2)}`,
      lineType: "BOS_CHOCH",
      levelFormationTime: formationTime,
    });
  });

  filteredChochLines.forEach((choch) => {
    const color = choch.direction === "BULLISH" ? "#10b981" : "#ef4444";
    const formationTime = choch.price
      ? findLevelFormationTime(choch.price, choch.direction)
      : undefined;
    linesToDraw.push({
      price: choch.price,
      timestamp: choch.timestamp,
      color,
      lineWidth: 2,
      lineStyle: LINE_STYLE_DASHED,
      label: `CHoCH ${choch.price.toFixed(2)}`,
      lineType: "BOS_CHOCH",
      levelFormationTime: formationTime,
    });
  });

  const PRICE_TOLERANCE = 0.05;
  const DEDUP_TIME_WINDOW_SEC = 7 * 24 * 3600;
  const bosChochByBucket = new Map<number, number[]>();
  [...filteredBosLines, ...filteredChochLines].forEach((evt) => {
    if (evt.price == null || evt.timestamp == null) return;
    const key = Math.round(evt.price / PRICE_TOLERANCE);
    const arr = bosChochByBucket.get(key);
    if (arr) arr.push(toUnixSeconds(evt.timestamp));
    else bosChochByBucket.set(key, [toUnixSeconds(evt.timestamp)]);
  });
  const priceMatchesBosChoch = (price: number, levelTime: number): boolean => {
    if (bosChochByBucket.size === 0) return false;
    const key = Math.round(price / PRICE_TOLERANCE);
    const lt = toUnixSeconds(levelTime);
    for (const k of [key - 1, key, key + 1]) {
      const arr = bosChochByBucket.get(k);
      if (!arr) continue;
      for (const ts of arr) {
        if (ts >= lt && ts - lt <= DEDUP_TIME_WINDOW_SEC) return true;
      }
    }
    return false;
  };

  const dedupKeepOldest = <T extends { price: number; timestamp: number }>(
    points: T[]
  ): T[] => {
    const byPrice = new Map<number, T>();
    for (const p of points) {
      const key = Math.round(p.price / PRICE_TOLERANCE);
      const existing = byPrice.get(key);
      if (!existing || p.timestamp < existing.timestamp) byPrice.set(key, p);
    }
    return Array.from(byPrice.values());
  };
  const dedupedHhPoints = dedupKeepOldest(filteredHhPoints);
  const dedupedLlPoints = dedupKeepOldest(filteredLlPoints);

  dedupedHhPoints.forEach((hh) => {
    if (priceMatchesBosChoch(hh.price, hh.timestamp)) return;
    const isH1 = hh.timeframe === "H1";
    linesToDraw.push({
      price: hh.price,
      timestamp: hh.timestamp,
      color: isH1 ? "#1e40af" : "#60a5fa",
      lineWidth: isH1 ? 2 : 1.5,
      lineStyle: isH1 ? LINE_STYLE_DASHED : LINE_STYLE_DOTTED,
      label: `HH [${hh.timeframe}] ${hh.price.toFixed(2)}`,
      lineType: "HH",
    });
  });

  dedupedLlPoints.forEach((ll) => {
    if (priceMatchesBosChoch(ll.price, ll.timestamp)) return;
    const isH1 = ll.timeframe === "H1";
    linesToDraw.push({
      price: ll.price,
      timestamp: ll.timestamp,
      color: isH1 ? "#c2410c" : "#fb923c",
      lineWidth: isH1 ? 2 : 1.5,
      lineStyle: isH1 ? LINE_STYLE_DASHED : LINE_STYLE_DOTTED,
      label: `LL [${ll.timeframe}] ${ll.price.toFixed(2)}`,
      lineType: "LL",
    });
  });

  for (let j = 0; j < linesToDraw.length; j++) {
    const line = linesToDraw[j];
    createHorizontalLine(
      line.price,
      line.timestamp,
      line.color,
      line.lineWidth,
      line.lineStyle,
      line.label,
      line.lineType,
      line.levelFormationTime
    );
  }

  return linesToPrimitive;
}
