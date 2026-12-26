// Pure deterministic 1-tick caches & signatures for MT5 Replay hot-path playback.
import {
  calculateFairValueGaps,
  type FairValueGapZone,
} from "../../fair-value-gap.ts";

export interface FairValueGapCacheOptions {
  minGapAtr?: number;
  lookbackBars?: number;
  maxPerDirection?: number;
}

export interface FairValueGapCache {
  candlesRef: unknown[] | null;
  candlesLength: number;
  playheadTime: number;
  timeframe: string;
  optionsKey: string;
  result: FairValueGapZone[];
}

export function createFairValueGapCache(): FairValueGapCache {
  return {
    candlesRef: null,
    candlesLength: -1,
    playheadTime: NaN,
    timeframe: "",
    optionsKey: "",
    result: [],
  };
}

function getFvgOptionsKey(options?: FairValueGapCacheOptions): string {
  if (!options) return "";
  return `${options.minGapAtr ?? ""}|${options.lookbackBars ?? ""}|${options.maxPerDirection ?? ""}`;
}

export function getCachedFairValueGaps(
  cache: FairValueGapCache,
  candles: Parameters<typeof calculateFairValueGaps>[0],
  playheadTime: number,
  timeframe: string,
  options?: FairValueGapCacheOptions,
): FairValueGapZone[] {
  const optionsKey = getFvgOptionsKey(options);
  if (
    cache.candlesRef === candles
    && cache.candlesLength === candles.length
    && cache.playheadTime === playheadTime
    && cache.timeframe === timeframe
    && cache.optionsKey === optionsKey
  ) {
    return cache.result;
  }

  const result = calculateFairValueGaps(candles, playheadTime, timeframe, options);
  cache.candlesRef = candles;
  cache.candlesLength = candles.length;
  cache.playheadTime = playheadTime;
  cache.timeframe = timeframe;
  cache.optionsKey = optionsKey;
  cache.result = result;
  return result;
}

export interface ClosedTradeLike {
  is_closed?: boolean;
  is_rejected?: boolean;
  ticket?: string | number | null;
  exit_time?: string | number | null;
  reject_reason?: string | null;
  status?: string | null;
  close_reason?: string | null;
  Net_Profit?: number | string | null;
  net_profit?: number | string | null;
  pnl?: number | string | null;
}

export function getClosedTradesSignature(trades: ClosedTradeLike[]): string {
  let closedCount = 0;
  let totalNetProfit = 0;
  let lastClosedTicket = "";
  let lastClosedExitTime = "";
  let rejectedCount = 0;
  let lastRejectedTicket = "";
  let lastRejectedReason = "";

  for (let i = 0; i < trades.length; i++) {
    const trade = trades[i];
    if (trade?.is_rejected) {
      rejectedCount++;
      lastRejectedTicket = String(trade.ticket ?? "");
      lastRejectedReason = String(trade.reject_reason ?? "");
    }
    if (!trade?.is_closed) continue;
    closedCount++;
    const rawNet = trade.Net_Profit ?? trade.net_profit ?? trade.pnl ?? 0;
    const netProfit = Number(rawNet);
    if (Number.isFinite(netProfit)) {
      totalNetProfit += netProfit;
    }
    lastClosedTicket = String(trade.ticket ?? "");
    lastClosedExitTime = String(trade.exit_time ?? "");
  }

  return `${closedCount}|${totalNetProfit.toFixed(6)}|${lastClosedTicket}|${lastClosedExitTime}|${rejectedCount}|${lastRejectedTicket}|${lastRejectedReason}`;
}

export function preserveUnchangedClosedPositions<T extends ClosedTradeLike & { is_rejected?: boolean }>(
  prev: T[],
  next: T[],
): T[] {
  if (prev.length !== next.length) return next;
  for (let i = 0; i < prev.length; i++) {
    const p = prev[i];
    const n = next[i];
    if ((!p.is_closed && !p.is_rejected) || (!n.is_closed && !n.is_rejected)) {
      return next;
    }
    if (
      p.ticket !== n.ticket
      || Boolean(p.is_closed) !== Boolean(n.is_closed)
      || Boolean(p.is_rejected) !== Boolean(n.is_rejected)
      || (p.exit_time ?? null) !== (n.exit_time ?? null)
      || (p.reject_reason ?? null) !== (n.reject_reason ?? null)
      || (p.status ?? null) !== (n.status ?? null)
      || (p.close_reason ?? null) !== (n.close_reason ?? null)
    ) {
      return next;
    }
    const pNet = Number(p.Net_Profit ?? p.net_profit ?? p.pnl ?? 0);
    const nNet = Number(n.Net_Profit ?? n.net_profit ?? n.pnl ?? 0);
    if (pNet !== nNet && !(Number.isNaN(pNet) && Number.isNaN(nNet))) {
      return next;
    }
  }
  return prev;
}
