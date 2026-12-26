import type { SupplyDemandZoneItem } from "@/components/valuecell/charts/supply-demand-primitive";
import type { LiquidityPoolItem } from "@/components/valuecell/charts/liquidity-pools-primitive";
import type { TradeOverlayEntry } from "@/components/valuecell/charts/trades-overlay-primitive";
import { DEFAULT_STRATEGY_PARAMS } from "../constants.ts";
import type {
  ReplayCandle,
  ReplayTrade,
  StrategyParams,
  StructureEvent,
} from "../types.ts";
import {
  getLastAcceptedHH,
  getLastAcceptedLL,
  getTimestampSeconds,
} from "./originalFilters.ts";

export const getActualLotSize = (t: any): number => {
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
};

// Calculate ATR (Average True Range) from candles up to a given time.
// Returns the ATR value in price units (e.g. $ for XAUUSD), or null if
// there aren't enough candles.
export const calculateATR = (
  candles: any[],
  upToTime: number,
  period: number = 14,
): number | null => {
  if (!candles || candles.length <= period) return null;

  // Binary search to find index of candle at or immediately before upToTime
  let lo = 0, hi = candles.length - 1, targetIdx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time <= upToTime) {
      targetIdx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (targetIdx < period) return null;

  let sumTR = 0;
  for (let i = targetIdx; i > targetIdx - period; i--) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose),
    );
    sumTR += tr;
  }

  return sumTR / period;
};

/**
 * Calculate active and historical Supply & Demand zones from price structure.
 * - Supply Zone: Originates from Swing High (HH/LH) peak or Bearish Displacement base.
 * - Demand Zone: Originates from Swing Low (LL/HL) valley or Bullish Displacement base.
 * Extends forward until mitigated by subsequent price action.
 */
export function calculateSupplyDemandZones(
  candles: ReplayCandle[],
  structures: StructureEvent[],
  currentCandleTime: number,
  lookbackCount: number = 80,
): SupplyDemandZoneItem[] {
  if (!candles || candles.length === 0 || !structures || structures.length === 0) return [];

  const rawZones: SupplyDemandZoneItem[] = [];
  const maxTime = currentCandleTime;

  // Filter structure events up to current time
  const relevantEvents = structures
    .filter((s) => s.time <= maxTime)
    .slice(-lookbackCount);

  for (const s of relevantEvents) {
    const typeUpper = (s.type || "").toUpperCase();
    const dirUpper = (s.direction || "").toUpperCase();

    const isHhLh = typeUpper.includes("HH") || typeUpper.includes("LH");
    const isHlLl = typeUpper.includes("HL") || typeUpper.includes("LL");
    const isChochBos = typeUpper.includes("CHOCH") || typeUpper.includes("BOS");

    if (!isHhLh && !isHlLl && !isChochBos) continue;

    const isSupply = isHhLh || (isChochBos && dirUpper.includes("BEAR"));
    const isDemand = isHlLl || (isChochBos && dirUpper.includes("BULL"));
    if (!isSupply && !isDemand) continue;

    // Find closest origin candle by timestamp using binary search
    let lo = 0, hi = candles.length - 1, candleIdx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time <= s.time) {
        candleIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (candleIdx < 0 && candles.length > 0) candleIdx = 0;
    const originCandle = candleIdx >= 0 ? candles[candleIdx] : null;

    if (!originCandle) continue;

    const startTime = s.time;
    let topPrice = 0;
    let bottomPrice = 0;
    const type: "SUPPLY" | "DEMAND" = isSupply ? "SUPPLY" : "DEMAND";

    if (isSupply) {
      // Supply Zone: Originates from swing high peak down to candle body
      topPrice = Math.max(originCandle.high, s.price);
      const bodyMax = Math.max(originCandle.open, originCandle.close);
      const zoneThickness = Math.max(1.8, (originCandle.high - originCandle.low) * 0.45);
      bottomPrice = Math.max(originCandle.low, Math.min(bodyMax, topPrice - zoneThickness));
      if (topPrice - bottomPrice < 1.2) bottomPrice = topPrice - 1.8;
    } else {
      // Demand Zone: Originates from swing low valley up to candle body
      bottomPrice = Math.min(originCandle.low, s.price);
      const bodyMin = Math.min(originCandle.open, originCandle.close);
      const zoneThickness = Math.max(1.8, (originCandle.high - originCandle.low) * 0.45);
      topPrice = Math.min(originCandle.high, Math.max(bodyMin, bottomPrice + zoneThickness));
      if (topPrice - bottomPrice < 1.2) topPrice = bottomPrice + 1.8;
    }

    // Check mitigation by subsequent candles up to current playhead
    let isMitigated = false;
    let endTime = maxTime;

    const startScanIdx = candleIdx + 1;
    for (let i = startScanIdx; i < candles.length; i++) {
      const c = candles[i];
      if (c.time > maxTime) break;

      if (isSupply) {
        if (c.high > topPrice) {
          isMitigated = true;
          endTime = c.time;
          break;
        }
      } else {
        if (c.low < bottomPrice) {
          isMitigated = true;
          endTime = c.time;
          break;
        }
      }
    }

    rawZones.push({
      id: `${type}-${startTime}-${topPrice.toFixed(1)}`,
      type,
      topPrice,
      bottomPrice,
      startTime,
      endTime,
      isMitigated,
      label: `${type} [${bottomPrice.toFixed(1)} - ${topPrice.toFixed(1)}]`,
    });
  }

  // De-duplicate overlapping zones at nearly identical price levels (within 0.6 points)
  const uniqueZones: SupplyDemandZoneItem[] = [];
  const sorted = [...rawZones].sort((a, b) => b.startTime - a.startTime); // newest first

  for (const zone of sorted) {
    const isDuplicate = uniqueZones.some(
      (existing) =>
        existing.type === zone.type &&
        Math.abs(existing.topPrice - zone.topPrice) <= 0.6 &&
        Math.abs(existing.bottomPrice - zone.bottomPrice) <= 0.6
    );
    if (!isDuplicate) {
      uniqueZones.push(zone);
    }
  }

  return uniqueZones.reverse();
}

/**
 * Calculate active and swept Buy-Side Liquidity (BSL) and Sell-Side Liquidity (SSL) pools.
 * - BSL: Located at previous Swing Highs (HH/LH) & Equal Highs (EQH) where Buy Stops & Short SLs reside.
 * - SSL: Located at previous Swing Lows (LL/HL) & Equal Lows (EQL) where Sell Stops & Long SLs reside.
 */
export function calculateLiquidityPools(
  candles: ReplayCandle[],
  structures: StructureEvent[],
  currentCandleTime: number,
  lookbackCount: number = 80,
): LiquidityPoolItem[] {
  if (!candles || candles.length === 0 || !structures || structures.length === 0) return [];

  const rawPools: LiquidityPoolItem[] = [];
  const maxTime = currentCandleTime;

  const relevantEvents = structures
    .filter((s) => s.time <= maxTime)
    .slice(-lookbackCount);

  for (let idx = 0; idx < relevantEvents.length; idx++) {
    const s = relevantEvents[idx];
    const typeUpper = (s.type || "").toUpperCase();

    const isHigh = typeUpper.includes("HH") || typeUpper.includes("LH");
    const isLow = typeUpper.includes("LL") || typeUpper.includes("HL");
    if (!isHigh && !isLow) continue;

    const poolType: "BSL" | "SSL" = isHigh ? "BSL" : "SSL";
    const price = s.price;
    const startTime = s.time;

    // Check if there is an Equal High / Equal Low within 0.30 points
    const hasEqualLevel = relevantEvents.some(
      (other, oIdx) =>
        oIdx !== idx &&
        ((isHigh && (other.type?.toUpperCase().includes("HH") || other.type?.toUpperCase().includes("LH"))) ||
         (isLow && (other.type?.toUpperCase().includes("LL") || other.type?.toUpperCase().includes("HL")))) &&
        Math.abs(other.price - price) <= 0.30 &&
        Math.abs(other.time - startTime) > 1800
    );

    // Find candle index where this structure formed using binary search
    let lo = 0, hi = candles.length - 1, candleIdx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time <= startTime) {
        candleIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    const startScanIdx = candleIdx >= 0 ? candleIdx + 1 : 0;

    // Check if price has swept this liquidity level
    let isSwept = false;
    let endTime = maxTime;

    for (let i = startScanIdx; i < candles.length; i++) {
      const c = candles[i];
      if (c.time > maxTime) break;

      if (isHigh) {
        if (c.high >= price + 0.15) {
          isSwept = true;
          endTime = c.time;
          break;
        }
      } else {
        if (c.low <= price - 0.15) {
          isSwept = true;
          endTime = c.time;
          break;
        }
      }
    }

    const labelPrefix = hasEqualLevel ? (isHigh ? "EQH" : "EQL") : (isHigh ? "BSL" : "SSL");
    rawPools.push({
      id: `${poolType}-${startTime}-${price.toFixed(2)}`,
      type: poolType,
      price,
      startTime,
      endTime,
      isSwept,
      label: `${labelPrefix} [${price.toFixed(2)}]`,
    });
  }

  // De-duplicate pools within 0.35 points, keeping the most recent
  const uniquePools: LiquidityPoolItem[] = [];
  const sorted = [...rawPools].sort((a, b) => b.startTime - a.startTime);

  for (const pool of sorted) {
    const isDup = uniquePools.some(
      (existing) =>
        existing.type === pool.type &&
        Math.abs(existing.price - pool.price) <= 0.35
    );
    if (!isDup) {
      uniquePools.push(pool);
    }
  }

  return uniquePools.reverse();
}

export function calculateTradeSwap(entryTs: number, exitTs: number, lotSize: number, isBuy: boolean): number {
  if (!entryTs || !exitTs || exitTs <= entryTs) return 0.0;
  const dailyRate = isBuy ? -12.50 : -4.50;
  const startDay = Math.floor(entryTs / 86400) * 86400;
  const endDay = Math.floor(exitTs / 86400) * 86400;

  let totalDays = 0;
  for (let t = startDay + 86400; t <= endDay; t += 86400) {
    const dt = new Date(t * 1000);
    const dow = dt.getUTCDay(); // 0: Sun, 1: Mon, 2: Tue, 3: Wed, 4: Thu, 5: Fri, 6: Sat
    if (dow === 4) { // Crossing Wednesday midnight to Thursday -> 3x swap
      totalDays += 3;
    } else if (dow === 1 || dow === 2 || dow === 3 || dow === 5) {
      totalDays += 1;
    }
  }
  return Number((totalDays * dailyRate * lotSize).toFixed(2));
}

export function simulateTrailingSLTP(
  t: ReplayTrade,
  candles: ReplayCandle[],
  currentCandleTime: number,
  structures: StructureEvent[],
  params: StrategyParams = DEFAULT_STRATEGY_PARAMS
) {
  const entryPrice = t.entry_price ?? 0;
  const typeLower = (t.type ?? "").toLowerCase();

  // Price-Ratio Dynamic Scaling (Opsi 1)
  const ratio = (params.use_price_ratio_scaling && params.base_reference_price > 0 && entryPrice > 0)
    ? entryPrice / params.base_reference_price
    : 1.0;

  const actualLot = getActualLotSize(t);
  const baseLot = params.lot_override > 0 ? params.lot_override : actualLot;
  const tradeLotSize = params.use_price_ratio_scaling
    ? Math.max(0.01, Number((baseLot / ratio).toFixed(2)))
    : baseLot;

  const effectiveTrailingDistance = params.trailing_distance * ratio;
  const effectiveTpTrigger = params.tp_trigger * ratio;
  const effectiveTpEkspansi = params.tp_ekspansi * ratio;
  const effectiveBreakevenTrigger = params.breakeven_trigger * ratio;
  const effectiveBuffer = params.breakeven_buffer * ratio;
  const effectiveInitialTpDist = params.initial_tp_dist * ratio;
  const effectiveSlSafetyBuffer = params.sl_safety_buffer * ratio;
  const effectiveMinSlDist = (params.min_sl_dist ?? 15.00) * ratio;
  const effectiveMaxSlDist = (params.max_sl_dist ?? 30.00) * ratio;

  // Compute Initial SL and Initial TP
  let initialSL: number;
  let initialTP: number | null;

  if (params.use_atr_sltp) {
    const atr = calculateATR(candles, t.entry_time ?? 0, params.atr_period);
    if (atr !== null && atr > 0) {
      const slDist = atr * params.atr_sl_multiplier;
      const tpDist = atr * params.atr_tp_multiplier;
      initialSL = typeLower === "buy" ? entryPrice - slDist : entryPrice + slDist;
      initialTP = typeLower === "buy" ? entryPrice + tpDist : entryPrice - tpDist;
    } else {
      const slDistance = Math.max(effectiveMinSlDist, Math.min(effectiveMaxSlDist, Math.abs(entryPrice - (typeLower === "buy" ? entryPrice - effectiveTrailingDistance : entryPrice + effectiveTrailingDistance))));
      initialSL = typeLower === "buy" ? entryPrice - slDistance : entryPrice + slDistance;
      initialTP = effectiveInitialTpDist > 0
        ? (typeLower === "buy" ? entryPrice + effectiveInitialTpDist : entryPrice - effectiveInitialTpDist)
        : (typeLower === "buy" ? entryPrice + 30.00 * ratio : entryPrice - 30.00 * ratio);
    }
  } else {
    const structuralSL = (typeLower === "buy"
      ? getLastAcceptedLL(t.entry_time ?? 0, structures)
      : getLastAcceptedHH(t.entry_time ?? 0, structures)) ?? (typeLower === "buy"
      ? (t.sl ?? entryPrice - effectiveTrailingDistance)
      : (t.sl ?? entryPrice + effectiveTrailingDistance));
    const bufferedSL = typeLower === "buy"
      ? structuralSL - effectiveSlSafetyBuffer
      : structuralSL + effectiveSlSafetyBuffer;
    const slDistance = Math.max(effectiveMinSlDist, Math.min(effectiveMaxSlDist, Math.abs(entryPrice - bufferedSL)));
    initialSL = typeLower === "buy" ? entryPrice - slDistance : entryPrice + slDistance;

    initialTP = effectiveInitialTpDist > 0
      ? (typeLower === "buy" ? entryPrice + effectiveInitialTpDist : entryPrice - effectiveInitialTpDist)
      : (t.tp ?? (typeLower === "buy" ? entryPrice + 30.00 * ratio : entryPrice - 30.00 * ratio));
  }

  let currentSL = initialSL;
  let currentTP = initialTP;
  const slHistory: number[] = [initialSL];
  const tpHistory: number[] = initialTP !== null ? [initialTP] : [];

  let startIdx = 0;
  let lo = 0;
  let hi = candles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time >= (t.entry_time ?? 0)) {
      startIdx = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  let endIdx = candles.length - 1;
  lo = startIdx;
  hi = candles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time <= currentCandleTime) {
      endIdx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  let expansionCount = 0;
  let beTriggered = false;
  let isClosedSimulated = false;
  let exitPriceSimulated: number | null = null;
  let exitTimeSimulated: number | null = null;
  let closeReason: "TP" | "SL" | "24H_FORCE" | "PROFIT_TARGET" | null = null;
  let maxFavorablePoints = 0;
  let maxAdversePoints = 0;

  for (let i = startIdx; i <= endIdx; i++) {
    const c = candles[i];
    const price = c.close;

    // Track MFE & MAE
    if (typeLower === "buy") {
      const fav = Math.max(0, (c.high - entryPrice) * 100);
      const adv = Math.max(0, (entryPrice - c.low) * 100);
      if (fav > maxFavorablePoints) maxFavorablePoints = Math.round(fav);
      if (adv > maxAdversePoints) maxAdversePoints = Math.round(adv);
    } else {
      const fav = Math.max(0, (entryPrice - c.low) * 100);
      const adv = Math.max(0, (c.high - entryPrice) * 100);
      if (fav > maxFavorablePoints) maxFavorablePoints = Math.round(fav);
      if (adv > maxAdversePoints) maxAdversePoints = Math.round(adv);
    }

    // 1. Force 24h Close (Hold limit 24 jam / weekend gap)
    if (params.force_24h_close && (c.time - (t.entry_time ?? 0)) >= 86400) {
      isClosedSimulated = true;
      exitPriceSimulated = c.open;
      exitTimeSimulated = c.time;
      closeReason = "24H_FORCE";
      break;
    }

    // 2. Dynamic TP Expansion pada Bar Open
    if (typeLower === "buy") {
      const canExpand = params.max_ekspansi === 0 || expansionCount < params.max_ekspansi;
      if (canExpand && currentTP !== null && (currentTP - c.open) <= effectiveTpTrigger) {
        const expandedTP = c.open + effectiveTpEkspansi;
        if (expandedTP > currentTP) {
          currentTP = expandedTP;
          expansionCount++;
          tpHistory.push(expandedTP);
        }
      }
    } else if (typeLower === "sell") {
      const canExpand = params.max_ekspansi === 0 || expansionCount < params.max_ekspansi;
      if (canExpand && currentTP !== null && (c.open - currentTP) <= effectiveTpTrigger) {
        const expandedTP = c.open - effectiveTpEkspansi;
        if (expandedTP < currentTP) {
          currentTP = expandedTP;
          expansionCount++;
          tpHistory.push(expandedTP);
        }
      }
    }

    // 3. Profit Target USD Exit
    if (params.enable_profit_target_exit && params.profit_target_exit_usd > 0) {
      const currentHighFloating = typeLower === "buy"
        ? (c.high - entryPrice) * tradeLotSize * 100
        : (entryPrice - c.low) * tradeLotSize * 100;
      if (currentHighFloating >= params.profit_target_exit_usd) {
        isClosedSimulated = true;
        const exitTargetPrice = typeLower === "buy"
          ? entryPrice + (params.profit_target_exit_usd / (tradeLotSize * 100))
          : entryPrice - (params.profit_target_exit_usd / (tradeLotSize * 100));
        exitPriceSimulated = Number(exitTargetPrice.toFixed(2));
        exitTimeSimulated = c.time;
        closeReason = "PROFIT_TARGET";
        break;
      }
    }

    // 4. Intra-Bar SL & TP Check
    if (typeLower === "buy") {
      if (c.low <= currentSL) {
        isClosedSimulated = true;
        exitPriceSimulated = currentSL;
        exitTimeSimulated = c.time;
        closeReason = "SL";
        break;
      }
      if (currentTP !== null && c.high >= currentTP) {
        isClosedSimulated = true;
        exitPriceSimulated = currentTP;
        exitTimeSimulated = c.time;
        closeReason = "TP";
        break;
      }
      if (params.enable_breakeven && c.high - entryPrice >= effectiveBreakevenTrigger) {
        beTriggered = true;
      }
      const targetSL = price - effectiveTrailingDistance;
      const minSL = entryPrice - effectiveTrailingDistance;
      const maxSL = price - 1.50;
      let newSL = Math.max(minSL, Math.min(maxSL, targetSL));
      if (beTriggered) newSL = Math.max(newSL, entryPrice + effectiveBuffer);
      newSL = Math.max(currentSL, newSL);
      if (Math.abs(newSL - currentSL) >= 0.10) {
        currentSL = newSL;
        const lastSL = slHistory[slHistory.length - 1];
        if (Math.abs(newSL - lastSL) >= 2.00) slHistory.push(newSL);
      }
    } else if (typeLower === "sell") {
      const candleSpreadVal = (c.spread != null && c.spread > 0) ? (c.spread * 0.01) : 0.04;
      // Multi-Point Ask Model: Open tick uses open + bar spread; for high/low evaluation use normal baseline spread (max 0.60 USD) to prevent rollover phantom spikes
      const normalSpreadVal = Math.min(candleSpreadVal, 0.60);
      const askHigh = Math.max(c.open + candleSpreadVal, c.high + normalSpreadVal);
      const askLow = c.low + normalSpreadVal;
      if (askHigh >= currentSL) {
        isClosedSimulated = true;
        exitPriceSimulated = currentSL;
        exitTimeSimulated = c.time;
        closeReason = "SL";
        break;
      }
      if (currentTP !== null && askLow <= currentTP) {
        isClosedSimulated = true;
        exitPriceSimulated = currentTP;
        exitTimeSimulated = c.time;
        closeReason = "TP";
        break;
      }
      if (params.enable_breakeven && entryPrice - c.low >= effectiveBreakevenTrigger) {
        beTriggered = true;
      }
      const targetSL = price + effectiveTrailingDistance;
      const maxSL = entryPrice + effectiveTrailingDistance;
      const minSL = price + 1.50;
      let newSL = Math.max(minSL, Math.min(maxSL, targetSL));
      if (beTriggered) newSL = Math.min(newSL, entryPrice - effectiveBuffer);
      newSL = Math.min(currentSL, newSL);
      if (Math.abs(newSL - currentSL) >= 0.10) {
        currentSL = newSL;
        const lastSL = slHistory[slHistory.length - 1];
        if (Math.abs(newSL - lastSL) >= 2.00) slHistory.push(newSL);
      }
    }
  }

  if (slHistory.length > 0 && Math.abs(currentSL - slHistory[slHistory.length - 1]) > 0.01) slHistory.push(currentSL);
  if (currentTP !== null && tpHistory.length > 0 && Math.abs(currentTP - tpHistory[tpHistory.length - 1]) > 0.01) tpHistory.push(currentTP);

  return {
    initialSL,
    initialTP,
    sl: currentSL,
    tp: currentTP,
    slHistory,
    tpHistory,
    closeReason,
    beTriggered,
    isClosedSimulated,
    exitPriceSimulated,
    exitTimeSimulated,
    expansionCount,
    maxFavorablePoints,
    maxAdversePoints,
  };
}

export function processTradesForPlayhead(
  executedTrades: ReplayTrade[],
  rejectedTrades: ReplayTrade[],
  llmPositions: any[],
  candle: ReplayCandle,
  candles: ReplayCandle[],
  structures: StructureEvent[],
  strategyParams: StrategyParams,
  useLLMSetup: boolean,
  activePlanner: any
): {
  runningProfit: number;
  tradeStats: { total: number; wins: number; losses: number };
  activePositions: any[];
  overlayEntries: TradeOverlayEntry[];
} {
  let profit = 0;
  let total = 0;
  let wins = 0;
  let losses = 0;
  const activePosList: any[] = [];
  const overlayEntries: TradeOverlayEntry[] = [];
  const isAtrEnabled = strategyParams.use_atr_sltp || useLLMSetup;

  const llmEntryTimes = new Set(llmPositions.map(p => p.entry_time ?? 0));
  for (const trade of rejectedTrades) {
    if ((trade.entry_time ?? 0) > candle.time) continue;
    if (llmEntryTimes.has(trade.entry_time ?? 0)) continue;
    activePosList.push({
      ticket: trade.ticket,
      type: trade.type,
      entry_time: trade.entry_time,
      lot_size: trade.lot_size ?? 0,
      entry_price: trade.entry_price ?? 0,
      current_price: null,
      sl: null,
      tp: null,
      original_sl: null,
      original_tp: null,
      status: "Rejected",
      reject_reason: trade.reject_reason,
      pnl: 0,
      is_rejected: true,
    });
  }

  for (const t of executedTrades) {
    const entryTs = t.entry_time ?? 0;
    if (entryTs <= candle.time) {
      total++;
      const actualLot = getActualLotSize(t);
      const baseLot = strategyParams.lot_override > 0 ? strategyParams.lot_override : actualLot;
      const entryPriceVal = t.entry_price ?? 0;
      const ratio = (strategyParams.use_price_ratio_scaling && strategyParams.base_reference_price > 0 && entryPriceVal > 0)
        ? entryPriceVal / strategyParams.base_reference_price
        : 1.0;
      const lotSize = strategyParams.use_price_ratio_scaling
        ? Math.max(0.01, Number((baseLot / ratio).toFixed(2)))
        : baseLot;

      const simTime = candle.time;
      const dynamicLevels = simulateTrailingSLTP(t, candles, simTime, structures, strategyParams);
      const isClosed = dynamicLevels.isClosedSimulated;

      const entryPrice = t.entry_price ?? 0;
      const typeLower = (t.type ?? "").toLowerCase();
      const initialSL = dynamicLevels.initialSL;
      const initialTP = dynamicLevels.initialTP;

      const isBEActive = dynamicLevels.beTriggered;
      const isTPMaxed = strategyParams.max_ekspansi > 0 && dynamicLevels.expansionCount >= strategyParams.max_ekspansi;
      const beTriggerPrice = strategyParams.enable_breakeven
        ? (typeLower === "buy" ? entryPrice + strategyParams.breakeven_trigger : entryPrice - strategyParams.breakeven_trigger)
        : null;
      const tpTriggerPrice = isTPMaxed
        ? null
        : (dynamicLevels.tp !== null
            ? (typeLower === "buy" ? dynamicLevels.tp - strategyParams.tp_trigger : dynamicLevels.tp + strategyParams.tp_trigger)
            : null
          );

      let finalExitPrice = entryPrice;
      let finalExitTs: number | null = null;
      let tradeProfit = 0;

      if (isClosed) {
        finalExitPrice = dynamicLevels.exitPriceSimulated ?? entryPrice;
        finalExitTs = dynamicLevels.exitTimeSimulated ?? null;

        const entryCandle = candles.find(c => c.time === entryTs) || candles.find(c => c.time === (entryTs - 900));
        const entrySpreadPts = (entryCandle?.spread != null && entryCandle.spread > 0) ? entryCandle.spread : 4;
        const spreadCost = (t.spread_cost != null && t.spread_cost > 0)
          ? t.spread_cost
          : (entrySpreadPts * 0.01) * lotSize * 100;
        const commissionCost = t.commission ?? 0;
        const swapCost = t.swap != null && t.swap !== 0
          ? t.swap
          : calculateTradeSwap(entryTs, finalExitTs ?? candle.time, lotSize, typeLower === "buy");

        if (typeLower === "buy") {
          tradeProfit = (finalExitPrice - entryPrice) * lotSize * 100 - spreadCost - commissionCost + swapCost;
        } else {
          tradeProfit = (entryPrice - finalExitPrice) * lotSize * 100 - spreadCost - commissionCost + swapCost;
        }
        tradeProfit = Number(tradeProfit.toFixed(2));

        profit += tradeProfit;
        if (tradeProfit > 0) wins++;
        else if (tradeProfit < 0) losses++;

        activePosList.push({
          ticket: t.ticket,
          type: t.type,
          entry_time: t.entry_time,
          lot_size: lotSize,
          entry_price: entryPrice,
          current_price: finalExitPrice,
          sl: dynamicLevels.sl,
          tp: dynamicLevels.tp,
          original_sl: initialSL,
          original_tp: initialTP,
          sl_history: dynamicLevels.slHistory,
          tp_history: dynamicLevels.tpHistory,
          close_reason: dynamicLevels.closeReason,
          expansion_count: dynamicLevels.expansionCount,
          status: dynamicLevels.closeReason === "24H_FORCE" ? "Closed (24h)" : dynamicLevels.closeReason === "PROFIT_TARGET" ? "Closed (Target USD)" : "Closed",
          pnl: tradeProfit,
          be_trigger_price: beTriggerPrice,
          is_be_active: isBEActive,
          tp_trigger_price: tpTriggerPrice,
          is_tp_maxed: isTPMaxed,
          is_closed: true,
        });
      } else {
        const entryCandle = candles.find(c => c.time === entryTs) || candles.find(c => c.time === (entryTs - 900));
        const entrySpreadPts = (entryCandle?.spread != null && entryCandle.spread > 0) ? entryCandle.spread : 4;
        const spreadCost = t.spread_cost != null && t.spread_cost > 0
          ? t.spread_cost
          : ((entrySpreadPts * 0.01) * lotSize * 100);
        const openSwapCost = t.swap != null && t.swap !== 0
          ? t.swap
          : calculateTradeSwap(entryTs, candle.time, lotSize, typeLower === "buy");

        if (typeLower === "buy") {
          tradeProfit = (candle.close - entryPrice) * lotSize * 100 - spreadCost + openSwapCost;
        } else {
          tradeProfit = (entryPrice - candle.close) * lotSize * 100 - spreadCost + openSwapCost;
        }
        tradeProfit = Number(tradeProfit.toFixed(2));
        profit += tradeProfit;

        const isTPExpanded = dynamicLevels.tp !== null && Math.abs(dynamicLevels.tp - initialTP) > 0.01;
        const isSLTrailing = dynamicLevels.sl !== null && Math.abs(dynamicLevels.sl - initialSL) > 0.01;

        let statusText = "Normal";
        if (isBEActive && isTPExpanded) {
          statusText = "BE + TP Expanded";
        } else if (isBEActive) {
          statusText = "Break-Even";
        } else if (isTPExpanded) {
          statusText = "TP Expanded";
        } else if (isSLTrailing) {
          statusText = "Trailing";
        }

        activePosList.push({
          ticket: t.ticket,
          type: t.type,
          entry_time: t.entry_time,
          lot_size: lotSize,
          entry_price: entryPrice,
          current_price: candle.close,
          sl: dynamicLevels.sl,
          tp: dynamicLevels.tp,
          original_sl: initialSL,
          original_tp: initialTP,
          sl_history: dynamicLevels.slHistory,
          tp_history: dynamicLevels.tpHistory,
          close_reason: dynamicLevels.closeReason,
          expansion_count: dynamicLevels.expansionCount,
          status: statusText,
          pnl: tradeProfit,
          be_trigger_price: beTriggerPrice,
          is_be_active: isBEActive,
          tp_trigger_price: tpTriggerPrice,
          is_tp_maxed: isTPMaxed,
        });
      }

      overlayEntries.push({
        type: t.type,
        entry_price: entryPrice,
        sl: dynamicLevels.sl,
        tp: dynamicLevels.tp,
        profit: tradeProfit,
        entry_time_ts: entryTs,
        exit_time_ts: isClosed ? finalExitTs : null,
        atr: isAtrEnabled ? calculateATR(candles, entryTs, strategyParams.atr_period) : null,
        atr_start_ts: isAtrEnabled ? entryTs - strategyParams.atr_period * 900 : null,
        atr_end_ts: isAtrEnabled ? entryTs : null,
      });
    }
  }

  // Active Planner
  if (activePlanner) {
    const exitTs = activePlanner.exitTime ?? (activePlanner.entryTime + (activePlanner.durationBars || 15) * 900);
    overlayEntries.push({
      type: activePlanner.type === "long" ? "BUY" : "SELL",
      entry_price: activePlanner.entryPrice,
      sl: activePlanner.slPrice,
      tp: activePlanner.tpPrice,
      profit: 0,
      entry_time_ts: activePlanner.entryTime,
      exit_time_ts: exitTs,
      atr: null,
      atr_start_ts: null,
      atr_end_ts: null,
    });
  }

  // LLM Positions
  for (const llmPos of llmPositions) {
    const entryTs = llmPos.entry_time ?? 0;
    if (entryTs <= candle.time) {
      if (llmPos.is_rejected) {
        activePosList.push({
          ticket: llmPos.ticket,
          type: llmPos.type,
          entry_time: llmPos.entry_time,
          lot_size: llmPos.lot_size ?? 0,
          entry_price: llmPos.entry_price ?? 0,
          current_price: null,
          sl: null,
          tp: null,
          original_sl: null,
          original_tp: null,
          status: "Rejected",
          reject_reason: llmPos.reject_reason || "Ditolak / HOLD",
          pnl: 0,
          is_rejected: true,
          is_llm: true,
        });
        continue;
      }

      total++;
      const typeUpper = (llmPos.type ?? "BUY").toUpperCase();
      const isBuy = typeUpper === "BUY";
      const lotSize = llmPos.lot_size ?? 0.01;
      const entryPrice = llmPos.entry_price ?? 0;
      const slPrice = llmPos.sl ?? 0;
      const tpPrice = llmPos.tp ?? 0;

      let isClosed = false;
      let exitPrice = candle.close;
      let exitTime: number | null = null;
      let statusText = "Running";

      // Binary search start index
      let startIdx = 0, lo = 0, hi = candles.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (candles[mid].time >= entryTs) {
          startIdx = mid;
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }

      let endIdx = candles.length - 1;
      lo = startIdx;
      hi = candles.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (candles[mid].time <= candle.time) {
          endIdx = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      for (let i = startIdx; i <= endIdx; i++) {
        const c = candles[i];
        if (!c) continue;

        if (strategyParams.force_24h_close && (c.time - entryTs) >= 86400) {
          isClosed = true;
          exitPrice = c.close;
          exitTime = c.time;
          statusText = "Closed (24h)";
          break;
        }

        if (isBuy) {
          if (slPrice > 0 && c.low <= slPrice) {
            isClosed = true;
            exitPrice = slPrice;
            exitTime = c.time;
            statusText = "Closed (SL)";
            break;
          } else if (tpPrice > 0 && c.high >= tpPrice) {
            isClosed = true;
            exitPrice = tpPrice;
            exitTime = c.time;
            statusText = "Closed (TP)";
            break;
          }
        } else {
          const candleSpreadVal = (c.spread != null && c.spread > 0) ? (c.spread * 0.01) : 0.04;
          const normalSpreadVal = Math.min(candleSpreadVal, 0.60);
          const askHigh = Math.max(c.open + candleSpreadVal, c.high + normalSpreadVal);
          const askLow = c.low + normalSpreadVal;

          if (slPrice > 0 && askHigh >= slPrice) {
            isClosed = true;
            exitPrice = slPrice;
            exitTime = c.time;
            statusText = "Closed (SL)";
            break;
          } else if (tpPrice > 0 && askLow <= tpPrice) {
            isClosed = true;
            exitPrice = tpPrice;
            exitTime = c.time;
            statusText = "Closed (TP)";
            break;
          }
        }
      }

      let pnl = 0;
      if (isClosed) {
        if (isBuy) {
          pnl = (exitPrice - entryPrice) * lotSize * 100;
        } else {
          pnl = (entryPrice - exitPrice) * lotSize * 100;
        }
        if (pnl > 0) wins++;
        else if (pnl < 0) losses++;
      } else {
        if (isBuy) {
          pnl = (candle.close - entryPrice) * lotSize * 100;
        } else {
          pnl = (entryPrice - candle.close) * lotSize * 100;
        }
      }
      profit += pnl;

      activePosList.push({
        ticket: llmPos.ticket,
        type: typeUpper,
        entry_time: entryTs,
        lot_size: lotSize,
        entry_price: entryPrice,
        current_price: isClosed ? exitPrice : candle.close,
        sl: slPrice,
        tp: tpPrice,
        original_sl: llmPos.original_sl ?? slPrice,
        original_tp: llmPos.original_tp ?? tpPrice,
        sl_history: [llmPos.original_sl ?? slPrice, ...(slPrice !== (llmPos.original_sl ?? slPrice) ? [slPrice] : [])],
        tp_history: [llmPos.original_tp ?? tpPrice, ...(tpPrice !== (llmPos.original_tp ?? tpPrice) ? [tpPrice] : [])],
        close_reason: isClosed ? (statusText.includes("TP") ? "TP" : statusText.includes("SL") ? "SL" : null) : null,
        status: statusText,
        pnl: pnl,
        be_trigger_price: null,
        is_be_active: false,
        tp_trigger_price: null,
        is_tp_maxed: false,
        is_closed: isClosed,
        is_llm: true,
        exit_time: exitTime,
      });

      overlayEntries.push({
        type: llmPos.type,
        entry_price: llmPos.entry_price,
        sl: llmPos.sl,
        tp: llmPos.tp,
        profit: pnl,
        entry_time_ts: entryTs,
        exit_time_ts: isClosed ? exitTime : null,
        atr: isAtrEnabled ? calculateATR(candles, entryTs, strategyParams.atr_period) : null,
        atr_start_ts: isAtrEnabled ? entryTs - strategyParams.atr_period * 900 : null,
        atr_end_ts: isAtrEnabled ? entryTs : null,
      });
    }
  }

  return {
    runningProfit: profit,
    tradeStats: { total, wins, losses },
    activePositions: activePosList.sort((a, b) => getTimestampSeconds(b.entry_time) - getTimestampSeconds(a.entry_time)),
    overlayEntries,
  };
}
