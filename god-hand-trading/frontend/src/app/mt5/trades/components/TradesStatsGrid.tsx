import { memo } from "react";
import { cn } from "@/lib/utils";
import type { TradesStats } from "../types";

export interface TradesStatsGridProps {
  stats: TradesStats;
  totalTradesBadge: string;
  totalTradesSubtitle: string;
  winRateSubtitleSuffix: string;
  totalPnlSubtitle: string;
}

export const TradesStatsGrid = memo(function TradesStatsGrid({
  stats,
  totalTradesBadge,
  totalTradesSubtitle,
  winRateSubtitleSuffix,
  totalPnlSubtitle,
}: TradesStatsGridProps) {
  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {/* Card 1: Total Trades */}
      <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Total Trades
          </span>
          <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
            {totalTradesBadge}
          </span>
        </div>
        <div className="font-sans text-2xl sm:text-[28px] font-black tracking-tight text-slate-900">
          {stats.total_trades.toLocaleString()}
        </div>
        <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
          <span>{totalTradesSubtitle}</span>
        </div>
      </div>

      {/* Card 2: Win Rate */}
      <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Win Rate
          </span>
          <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
            {stats.win_rate >= 50 ? "PROFITABLE" : "DRAWDOWN"}
          </span>
        </div>
        <div className="font-sans text-2xl sm:text-[28px] font-black tracking-tight text-slate-900">
          {stats.win_rate.toFixed(1)}%
        </div>
        <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
          <span
            className={
              stats.win_rate >= 50
                ? "text-emerald-600 font-bold"
                : "text-rose-600 font-bold"
            }
          >
            {stats.win_rate >= 50 ? "Target tercapai" : "Di bawah target"}
          </span>
          <span>•</span>
          <span>{winRateSubtitleSuffix}</span>
        </div>
      </div>

      {/* Card 3: Total P&L */}
      <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Total Net P&L
          </span>
          <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
            REALTIME
          </span>
        </div>
        <div
          className={cn(
            "font-sans text-2xl sm:text-[28px] font-black tracking-tight",
            stats.total_pnl >= 0 ? "text-slate-900" : "text-rose-600"
          )}
        >
          {stats.total_pnl >= 0
            ? `+$${stats.total_pnl.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`
            : `-$${Math.abs(stats.total_pnl).toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`}
        </div>
        <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
          <span
            className={
              stats.total_pnl >= 0
                ? "text-emerald-600 font-bold"
                : "text-rose-600 font-bold"
            }
          >
            Net PnL
          </span>
          <span>{totalPnlSubtitle}</span>
        </div>
      </div>

      {/* Card 4: Open Positions */}
      <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Open Positions
          </span>
          <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
            ACTIVE
          </span>
        </div>
        <div className="font-sans text-2xl sm:text-[28px] font-black tracking-tight text-slate-900">
          {stats.open_positions}
        </div>
        <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
          <span>
            {stats.open_positions === 0
              ? "No active trades"
              : `${stats.open_positions} active trade${
                  stats.open_positions > 1 ? "s" : ""
                }`}
          </span>
        </div>
      </div>
    </section>
  );
});
