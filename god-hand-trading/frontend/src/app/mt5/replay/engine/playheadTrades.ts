// Playhead trade processing (moved verbatim from replay.tsx).
import type { TradeOverlayEntry } from "@/components/valuecell/charts/trades-overlay-primitive";
import {
  shouldUseThreeBrainExecution,
  simulateThreeBrainTradeOutcome,
  type ThreeBrainConfig,
} from "../../three-brain-engine";
import {
  calculateATR,
  calculateTradeSwap,
  getActualLotSize,
  getTimestampSeconds,
  simulateLiquidityReplayTradeOutcome,
  simulateTrailingSLTP,
} from "../../replay-engine";
import type {
  LiquidityManualClose,
  ReplayCandle,
  ReplayExecutionMode,
  ReplayTrade,
  StrategyParams,
  StructureEvent,
} from "../../replay-engine";
import { liquidityTradeKey } from "../constants";

export function processTradesForPlayhead(
  executedTrades: ReplayTrade[],
  rejectedTrades: ReplayTrade[],
  llmPositions: any[],
  candle: ReplayCandle,
  candles: ReplayCandle[],
  structures: StructureEvent[],
  strategyParams: StrategyParams,
  positionManagementMode: ReplayExecutionMode,
  liquidityManualCloses: Record<string, LiquidityManualClose>,
  liquidityStrategySnapshots: Map<string, StrategyParams>,
  threeBrainConfig: ThreeBrainConfig,
  continuationObserverEnabled: boolean,
  exitTargetObserverEnabled: boolean,
  useLLMSetup: boolean,
  activePlanner: any
): {
  runningProfit: number;
  tradeStats: { total: number; wins: number; losses: number; threeBrainExits: number };
  activePositions: any[];
  overlayEntries: TradeOverlayEntry[];
} {
  let profit = 0;
  let total = 0;
  let wins = 0;
  let losses = 0;
  let threeBrainExits = 0;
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
      const tradeKey = liquidityTradeKey(t.ticket, entryTs);
      let tradeStrategyParams = strategyParams;
      if (positionManagementMode === "liquidity") {
        const cachedParams = liquidityStrategySnapshots.get(tradeKey);
        if (cachedParams) tradeStrategyParams = cachedParams;
        else {
          tradeStrategyParams = { ...strategyParams };
          liquidityStrategySnapshots.set(tradeKey, tradeStrategyParams);
        }
      }
      const actualLot = getActualLotSize(t);
      const hasCustomLot = tradeStrategyParams.lot_override > 0;
      const baseLot = hasCustomLot ? tradeStrategyParams.lot_override : actualLot;
      const entryPriceVal = t.entry_price ?? 0;
      const ratio = (tradeStrategyParams.use_price_ratio_scaling && tradeStrategyParams.base_reference_price > 0 && entryPriceVal > 0)
        ? entryPriceVal / tradeStrategyParams.base_reference_price
        : 1.0;
      // MT5 actualLot is already price-ratio scaled; only scale when user sets a custom lot_override.
      const lotSize = hasCustomLot && tradeStrategyParams.use_price_ratio_scaling
        ? Math.max(0.01, Number((baseLot / ratio).toFixed(2)))
        : baseLot;

      const simTime = candle.time;
      const manualClose = liquidityManualCloses[liquidityTradeKey(t.ticket, entryTs)] ?? null;
      const dynamicLevels = shouldUseThreeBrainExecution(
        positionManagementMode === "three-brain" ? "three-brain" : "original",
        continuationObserverEnabled,
        exitTargetObserverEnabled,
      )
        ? simulateThreeBrainTradeOutcome(t, candles, structures, tradeStrategyParams, simTime, threeBrainConfig)
        : positionManagementMode === "liquidity"
          ? simulateLiquidityReplayTradeOutcome(t, candles, structures, tradeStrategyParams, {
            currentCandleTime: simTime,
            manualClose,
          })
          : simulateTrailingSLTP(t, candles, simTime, structures, tradeStrategyParams);
      const isClosed = dynamicLevels.isClosedSimulated;

      const entryPrice = t.entry_price ?? 0;
      const typeLower = (t.type ?? "").toLowerCase();
      const initialSL = dynamicLevels.initialSL;
      const initialTP = dynamicLevels.initialTP;

      const isBEActive = dynamicLevels.beTriggered;
      const isTPMaxed = tradeStrategyParams.max_ekspansi > 0 && dynamicLevels.expansionCount >= tradeStrategyParams.max_ekspansi;
      const beTriggerPrice = tradeStrategyParams.enable_breakeven
        ? (typeLower === "buy" ? entryPrice + tradeStrategyParams.breakeven_trigger : entryPrice - tradeStrategyParams.breakeven_trigger)
        : null;
      const tpTriggerPrice = isTPMaxed
        ? null
        : (dynamicLevels.tp !== null
            ? (typeLower === "buy" ? dynamicLevels.tp - tradeStrategyParams.tp_trigger : dynamicLevels.tp + tradeStrategyParams.tp_trigger)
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

        // MT5 Net_Profit = Gross + Swap - Commission (spread is already inside Bid/Ask fill prices).
        if (typeLower === "buy") {
          tradeProfit = (finalExitPrice - entryPrice) * lotSize * 100 - commissionCost + swapCost;
        } else {
          tradeProfit = (entryPrice - finalExitPrice) * lotSize * 100 - commissionCost + swapCost;
        }
        tradeProfit = Number(tradeProfit.toFixed(2));

        profit += tradeProfit;
        if (tradeProfit > 0) wins++;
        else if (tradeProfit < 0) losses++;
        const isThreeBrainExit = dynamicLevels.closeReason === "THREE_BRAIN_EXIT"
          || dynamicLevels.closeReason === "THREE_BRAIN_LOCK_EXIT";
        if (isThreeBrainExit) threeBrainExits++;

        activePosList.push({
          ticket: t.ticket,
          type: t.type,
          entry_time: t.entry_time,
          lot_size: lotSize,
          entry_price: entryPrice,
          current_price: finalExitPrice,
          exit_price: finalExitPrice,
          exit_time: finalExitTs,
          sl: dynamicLevels.sl,
          tp: dynamicLevels.tp,
          original_sl: initialSL,
          original_tp: initialTP,
          sl_history: dynamicLevels.slHistory,
          tp_history: dynamicLevels.tpHistory,
          close_reason: dynamicLevels.closeReason,
          expansion_count: dynamicLevels.expansionCount,
          status: dynamicLevels.closeReason === "24H_FORCE" || dynamicLevels.closeReason === "THREE_BRAIN_FORCE_EXIT"
            ? "Closed (24h)"
            : dynamicLevels.closeReason === "MANUAL"
              ? "Closed (Manual)"
            : dynamicLevels.closeReason === "PROFIT_TARGET"
              ? "Closed (Target USD)"
              : isThreeBrainExit
                ? "Closed (Otak 3)"
                : "Closed",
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
          tradeProfit = (candle.close - entryPrice) * lotSize * 100 + openSwapCost;
        } else {
          tradeProfit = (entryPrice - candle.close) * lotSize * 100 + openSwapCost;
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
        protection_activated_time_ts: dynamicLevels.protectionActivatedTime ?? null,
        atr: (tradeStrategyParams.use_atr_sltp || useLLMSetup) ? calculateATR(candles, entryTs, tradeStrategyParams.atr_period) : null,
        atr_start_ts: (tradeStrategyParams.use_atr_sltp || useLLMSetup) ? entryTs - tradeStrategyParams.atr_period * 900 : null,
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
    tradeStats: { total, wins, losses, threeBrainExits },
    activePositions: activePosList.sort((a, b) => getTimestampSeconds(b.entry_time) - getTimestampSeconds(a.entry_time)),
    overlayEntries,
  };
}
