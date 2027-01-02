import { memo } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  Bot,
  Loader2,
  Zap,
  ArrowRight,
  ClipboardList,
  ChevronDown,
  CalendarDays,
  X,
  Database,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Newspaper,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { LLMMSAReport } from "../../components/LLMMSAReport";
import { AGENT_PANEL_DEFS, AVAILABLE_YEARS } from "../constants";
import { getActualLotSize } from "../engine/simulationEngine";
import type { SimAgentState, SimFrame } from "../types";
import { PatternCandle3DVisualizer } from "./Simulation3DVisualizers";

export interface AgentConsensusPanelProps {
  activeFrame: SimFrame | null;
  isFrameLoading: boolean;
  onSelectAgent: (agent: any) => void;
}

export const AgentConsensusPanel = memo(function AgentConsensusPanel({
  activeFrame,
  isFrameLoading,
  onSelectAgent,
}: AgentConsensusPanelProps) {
  return (
    <div className="glass-card mt-4">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
        <h2 style={{ fontSize: "20px", fontWeight: 600, marginBottom: 0 }} className="flex items-center gap-2"><Bot size={18} aria-hidden="true" /> Agent Consensus</h2>
        {isFrameLoading && (
          <span className="text-xs text-cyan-400 animate-pulse flex items-center gap-1.5 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-full">
            <Loader2 className="size-3 animate-spin" />
            Calculating...
          </span>
        )}
      </div>

      {/* Always render the 4 agents panel directly */}
      <div className="flex flex-col gap-3">
        {AGENT_PANEL_DEFS.map((def) => {
          const agent = activeFrame?.agents?.[def.key] as SimAgentState | undefined;
          const prediction = agent?.signal || "HOLD";
          const confidence = agent?.confidence ?? 0;
          const isActive = !!activeFrame && !!agent;

          return (
            <div
              key={def.key}
              className={cn(
                "agent-row rounded-xl p-3 border transition-all duration-300 flex items-center justify-between",
                isActive
                  ? "hover:bg-[#BFDBFE]/50 cursor-pointer border-blue-200/70 bg-[#F0F6FF]/40"
                  : "opacity-40 border-blue-200/40 bg-[#F0F6FF]/30 pointer-events-none select-none"
              )}
              onClick={() => {
                if (!isActive || !agent) return;
                onSelectAgent({
                  key: def.key,
                  name: def.name,
                  icon: def.icon,
                  color: def.color,
                  bg: def.bg,
                  ...agent,
                });
              }}
            >
              <div className="agent-info flex items-center gap-3">
                <div
                  className="agent-icon size-8 rounded-lg flex items-center justify-center border font-bold text-base"
                  style={{
                    background: isActive ? def.bg : "rgba(30, 41, 59, 0.1)",
                    borderColor: isActive ? def.color : "rgba(71, 85, 105, 0.2)",
                  }}
                >
                  {def.icon && <def.icon size={16} aria-hidden="true" />}
                </div>
                <div className="agent-details">
                  <div className="agent-name font-semibold text-xs text-slate-800">{def.name}</div>
                  <div className="agent-signal text-[10px] text-slate-500 mt-0.5">
                    Signal: <span className={cn("font-bold", isActive ? "neon-text text-cyan-400" : "text-slate-600")}>{prediction}</span>
                  </div>
                </div>
              </div>

              <div style={{ minWidth: "100px" }}>
                <div style={{ fontSize: "10px", color: "var(--text-tertiary)", marginBottom: "4px" }}>
                  Confidence
                </div>
                <div className="progress-bar h-1.5 w-[100px] bg-[#DBEAFE] rounded-full overflow-hidden">
                  <div
                    className="progress-fill h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, confidence * 100))}%`,
                      backgroundColor: isActive ? def.color : "#334155",
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Consensus Summary */}
      <div style={{ marginTop: "20px", padding: "16px", background: "rgba(31, 41, 55, 0.3)", borderRadius: "12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontWeight: 600, fontSize: "12px" }} className="text-slate-600">Overall Consensus</span>
          <span className="text-sm font-bold transition-all duration-300" style={{ color: activeFrame ? "var(--neon-amber)" : "#475569" }}>
            {activeFrame?.final_signal || "HOLD"}
          </span>
        </div>
        <div className="progress-bar h-1.5 bg-[#DBEAFE] rounded-full overflow-hidden mt-3">
          <div
            className="progress-fill h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.min(100, Math.max(0, (activeFrame?.consensus_confidence ?? 0) * 100))}%`,
              background: activeFrame
                ? "linear-gradient(90deg, var(--neon-amber), var(--neon-ruby))"
                : "#1e293b",
            }}
          />
        </div>
        <div className="text-[10px] text-[var(--text-tertiary)] mt-2">
          {activeFrame?.consensus_level
            ? `${activeFrame.consensus_level} (${Math.round((activeFrame.consensus_confidence ?? 0) * 100)}%)`
            : "Consensus Standby (Start replay to view)"}
        </div>
      </div>
    </div>
  );
});

export interface ActivePositionsPanelProps {
  activePositions: any[];
}

export const ActivePositionsPanel = memo(function ActivePositionsPanel({
  activePositions,
}: ActivePositionsPanelProps) {
  return (
    <div className="glass-card flex-shrink-0">
      <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block shadow-sm"></span>
        <Zap size={15} className="inline shrink-0 text-sky-600" aria-hidden="true" /> Daftar Posisi
        {activePositions.length > 0 && (
          <span className="ml-auto text-xs font-medium text-slate-600">
            <span className="text-sky-700 font-bold">{activePositions.filter(p => !p.is_closed && !p.is_rejected).length}</span> aktif
            {" • "}
            <span className="text-slate-700 font-bold">{activePositions.filter(p => p.is_closed).length}</span> closed
            {" • "}
            <span className="text-rose-700 font-bold">{activePositions.filter(p => p.is_rejected).length}</span> rejected
          </span>
        )}
      </h2>

      {activePositions.length === 0 ? (
        <div className="py-8 text-center text-slate-600 font-medium text-sm bg-sky-50/50 rounded-lg border border-sky-200/80">
          Tidak ada posisi saat ini
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-sky-200/80 shadow-sm">
          <table className="min-w-full divide-y divide-sky-100 bg-white">
            <thead className="bg-sky-100/70 text-sky-950 text-[11px] font-bold tracking-wider uppercase border-b border-sky-200">
              <tr>
                <th className="py-3 px-4 text-left">Ticket</th>
                <th className="py-3 px-4 text-left">Signal Type</th>
                <th className="py-3 px-4 text-left">Type</th>
                <th className="py-3 px-4 text-right">Lot</th>
                <th className="py-3 px-4 text-right">Entry Price</th>
                <th className="py-3 px-4 text-right">Current Price</th>
                <th className="py-3 px-4 text-right">SL (Orig → Curr)</th>
                <th className="py-3 px-4 text-right">TP (Orig → Curr)</th>
                <th className="py-3 px-4 text-left">Triggers (BE | TP-Ex)</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Floating PnL</th>
                <th className="py-3 px-4 text-left">Reject Reason</th>
                <th className="py-3 px-4 text-left">Entry Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100 text-slate-900 text-xs font-medium">
              {[...activePositions]
                .sort((a, b) => (b.entry_time ?? 0) - (a.entry_time ?? 0))
                .map((pos) => {
                  const isWin = pos.pnl >= 0;
                  const isBuy = pos.type === "BUY";
                  const isClosed = pos.is_closed === true;
                  const isRejected = pos.is_rejected === true;

                  const hasSLChanged = pos.sl && pos.original_sl && Math.abs(pos.sl - pos.original_sl) > 0.01;
                  const hasTPChanged = pos.tp && pos.original_tp && Math.abs(pos.tp - pos.original_tp) > 0.01;

                  // Status Badge Classes
                  let badgeClass = "bg-slate-100 text-slate-700 border border-slate-300 font-bold";
                  if (isRejected) {
                    badgeClass = "bg-rose-100 text-rose-800 border border-rose-300 font-bold";
                  } else if (isClosed) {
                    badgeClass = isWin
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold"
                      : "bg-rose-100 text-rose-800 border border-rose-300 font-bold";
                  } else if (pos.status === "BE + TP Expanded") {
                    badgeClass = "bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-300 font-bold shadow-xs";
                  } else if (pos.status === "Break-Even") {
                    badgeClass = "bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold shadow-xs";
                  } else if (pos.status === "TP Expanded") {
                    badgeClass = "bg-amber-100 text-amber-900 border border-amber-300 font-bold shadow-xs";
                  } else if (pos.status === "Trailing") {
                    badgeClass = "bg-sky-100 text-sky-900 border border-sky-300 font-bold shadow-xs";
                  }

                  let rowBg = "hover:bg-sky-50/70 transition-colors";
                  if (isRejected) {
                    rowBg = "bg-slate-50/80 hover:bg-slate-100/80 text-slate-500";
                  } else if (isClosed) {
                    rowBg = isWin ? "bg-emerald-50/30 hover:bg-emerald-50/60" : "bg-rose-50/30 hover:bg-rose-50/60";
                  } else {
                    rowBg = isBuy ? "bg-emerald-50/40 hover:bg-emerald-50/80" : "bg-rose-50/40 hover:bg-rose-50/80";
                  }

                  return (
                    <tr key={pos.ticket} className={rowBg}>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-700">#{pos.ticket}</td>
                      <td className="py-3.5 px-4">
                        <span className={cn(
                          "inline-block px-2 py-0.5 rounded text-[10px] font-bold tracking-wider border",
                          pos.signal_type === "CHOCH"
                            ? "bg-purple-100 text-purple-800 border-purple-300"
                            : pos.signal_type === "BOS"
                            ? "bg-amber-100 text-amber-900 border-amber-300"
                            : "bg-slate-100 text-slate-700 border-slate-300"
                        )}>
                          {pos.signal_type || "-"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={cn(
                          "inline-block px-2.5 py-0.5 rounded text-[10px] font-bold tracking-wider border shadow-xs",
                          isBuy
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : "bg-rose-100 text-rose-800 border-rose-300"
                        )}>
                          {pos.type}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">{pos.lot_size.toFixed(2)}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">${pos.entry_price.toFixed(2)}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">${pos.current_price.toFixed(2)}</td>
                      <td className="py-3.5 px-4 text-right font-mono">
                        {hasSLChanged ? (
                          <span className="flex items-center justify-end gap-1.5">
                            <span className="text-slate-500 line-through">${pos.original_sl.toFixed(2)}</span>
                            <ArrowRight size={10} className="text-slate-400" />
                            <span className="text-rose-700 font-bold">${pos.sl.toFixed(2)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-600 font-medium">${pos.original_sl ? pos.original_sl.toFixed(2) : "-"}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono">
                        {hasTPChanged ? (
                          <span className="flex items-center justify-end gap-1.5">
                            <span className="text-slate-500 line-through">${pos.original_tp.toFixed(2)}</span>
                            <ArrowRight size={10} className="text-slate-400" />
                            <span className="text-emerald-700 font-bold">${pos.tp.toFixed(2)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-600 font-medium">${pos.original_tp ? pos.original_tp.toFixed(2) : "-"}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-left font-mono text-[10px] space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-500 font-semibold">BE:</span>
                          {pos.be_trigger_price == null ? (
                            <span className="text-slate-400">-</span>
                          ) : pos.is_be_active ? (
                            <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-bold">Active</span>
                          ) : (
                            <span className="text-slate-700 font-medium">${pos.be_trigger_price.toFixed(2)}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-500 font-semibold">TP-Ex:</span>
                          {pos.is_tp_maxed ? (
                            <span className="px-1.5 py-0.2 bg-rose-100 text-rose-800 border border-rose-300 rounded font-bold text-[9px]">Maxed</span>
                          ) : pos.tp_trigger_price == null ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            <span className="text-sky-800 font-bold">${pos.tp_trigger_price.toFixed(2)}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all duration-300 ${badgeClass}`}>
                          {pos.status}
                        </span>
                      </td>
                      <td className={cn(
                        "py-3.5 px-4 text-right font-mono font-bold text-sm",
                        isRejected ? "text-slate-500" : isWin ? "text-emerald-700" : "text-rose-700"
                      )}>
                        {isWin && !isRejected ? "+" : ""}${pos.pnl.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 text-left">
                        {pos.reject_reason ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 cursor-help">
                                {pos.reject_reason}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent
                              side="top"
                              sideOffset={8}
                              className="max-w-xs border border-rose-300 bg-white text-slate-900 shadow-md backdrop-blur-md"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-600 shadow-sm" />
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                                    {pos.reject_reason}
                                  </span>
                                </div>
                                <p className="text-[11px] leading-relaxed text-slate-700 font-medium">
                                  {pos.reject_detail || pos.reject_reason}
                                </p>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-left font-mono text-xs text-slate-600 font-medium whitespace-nowrap">
                        {pos.entry_time ? new Date(pos.entry_time * 1000).toLocaleString("en-GB", {
                          day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
                        }) : "-"}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
});

export interface MonthlySummaryPanelProps {
  monthlyPNL: any[];
  monthlySummaryYearFilter: string;
  onChangeYearFilter: (year: string) => void;
  monthlySummaryPerformanceFilter: string;
  onChangePerformanceFilter: (perf: string) => void;
  isYearDropdownOpen: boolean;
  onToggleYearDropdown: () => void;
  onCloseYearDropdown: () => void;
  onMonthRowClick: (year: number, monthNum: number, monthLabel: string) => void;
}

export const MonthlySummaryPanel = memo(function MonthlySummaryPanel({
  monthlyPNL,
  monthlySummaryYearFilter,
  onChangeYearFilter,
  monthlySummaryPerformanceFilter,
  onChangePerformanceFilter,
  isYearDropdownOpen,
  onToggleYearDropdown,
  onCloseYearDropdown,
  onMonthRowClick,
}: MonthlySummaryPanelProps) {
  return (
    <div className="glass-card mt-2 flex-shrink-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <h2 className="text-xl font-semibold inline-flex items-center gap-2"><ClipboardList size={18} aria-hidden="true" /> Monthly Performance Summary</h2>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Year Select Dropdown */}
          <div className="relative">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Tahun:</span>
              <button
                onClick={onToggleYearDropdown}
                className="flex items-center justify-between gap-2 bg-sky-50 hover:bg-sky-100 border border-sky-300/80 text-sky-950 rounded-lg px-3 py-1.5 text-xs font-bold focus:outline-none transition-all cursor-pointer shadow-sm min-w-[75px]"
              >
                <span>{monthlySummaryYearFilter}</span>
                <ChevronDown size={13} className={`text-sky-600 transition-transform duration-200 ${isYearDropdownOpen ? "rotate-180" : ""}`} />
              </button>
            </div>

            {isYearDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={onCloseYearDropdown}
                />
                <div className="absolute right-0 mt-1.5 w-24 bg-white/95 border border-sky-200 rounded-lg shadow-xl backdrop-blur-xl z-50 overflow-hidden py-1">
                  {AVAILABLE_YEARS.map((year) => (
                    <button
                      key={year}
                      onClick={() => {
                        onChangeYearFilter(year);
                        onCloseYearDropdown();
                      }}
                      className={`w-full text-left px-3 py-2 text-xs transition-colors hover:bg-sky-50 hover:text-sky-900 font-semibold cursor-pointer ${monthlySummaryYearFilter === year ? "text-sky-700 bg-sky-100/80" : "text-slate-700"
                        }`}
                    >
                      {year}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Performance Status Tabs */}
          <div className="flex bg-sky-100/40 p-1 rounded-lg border border-sky-200/80 backdrop-blur-md shadow-sm gap-1">
            {(["all", "profit", "loss"] as const).map((perfFilter) => (
              <button
                key={perfFilter}
                onClick={() => onChangePerformanceFilter(perfFilter)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${monthlySummaryPerformanceFilter === perfFilter
                  ? "bg-sky-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                  }`}
              >
                {perfFilter === "all" ? "Semua" : perfFilter === "profit" ? "Profit Only" : "Loss Only"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-hidden">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-white/60 border-b border-blue-200/70">
            <tr>
              <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">Month</th>
              <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">Trades</th>
              <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">Win Rate</th>
              <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">Profit</th>
              <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">Loss</th>
              <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">Net P&L</th>
              <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">Return %</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
              const filteredMonthlyPNL = monthlyPNL.filter((month) => {
                if (monthlySummaryYearFilter !== "all" && String(month.year) !== monthlySummaryYearFilter) {
                  return false;
                }
                const netProfit = month.net_profit ?? 0;
                if (monthlySummaryPerformanceFilter === "profit" && netProfit <= 0) {
                  return false;
                }
                if (monthlySummaryPerformanceFilter === "loss" && netProfit >= 0) {
                  return false;
                }
                return true;
              });

              if (filteredMonthlyPNL.length === 0) {
                return (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-slate-400 italic">
                      Tidak ada ringkasan bulanan yang cocok dengan kriteria filter.
                    </td>
                  </tr>
                );
              }

              return filteredMonthlyPNL.map((month, idx) => (
                <tr
                  key={idx}
                  onClick={() => onMonthRowClick(month.year, month.month_num, month.month_label || `${month.month} ${month.year}`)}
                  className="border-b border-[rgba(100,116,139,0.1)] hover:bg-cyan-500/10 cursor-pointer transition-colors"
                  title="Klik untuk melihat detail transaksi"
                >
                  <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-800">
                    {month.month_label || `${month.month ?? "N/A"}-${month.year ?? ""}`}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap font-mono">{month.executed_trades ?? month.trades ?? 0}</td>
                  <td className={`px-4 py-3.5 whitespace-nowrap font-semibold ${(month.win_rate ?? 0) > 50
                    ? "text-emerald-600"
                    : (month.win_rate ?? 0) === 50
                      ? "text-slate-700"
                      : "text-rose-600"
                    }`}>
                    {(month.win_rate ?? 0).toFixed(1)}%
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap font-mono font-semibold text-emerald-600">{(month.profit ?? 0).toFixed(2)}</td>
                  <td className="px-4 py-3.5 whitespace-nowrap font-mono font-semibold text-rose-600">{(month.loss ?? 0).toFixed(2)}</td>
                  <td className={`px-4 py-3.5 whitespace-nowrap font-mono font-semibold ${(month.net_profit ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {(month.net_profit ?? 0) >= 0 ? "+" : ""}{(month.net_profit ?? 0).toFixed(2)}
                  </td>
                  <td className={`px-4 py-3.5 whitespace-nowrap font-mono font-semibold ${((month.net_profit ?? 0) / 1000 * 100) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {((month.net_profit ?? 0) / 1000 * 100).toFixed(2)}%
                  </td>
                </tr>
              ));
            })()}
          </tbody>
        </table>
      </div>
    </div>
  );
});

export interface SimulationLoadingOverlayProps {
  visible: boolean;
  percent: number;
  step: string;
}

export const SimulationLoadingOverlay = memo(function SimulationLoadingOverlay({
  visible,
  percent,
  step,
}: SimulationLoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center pointer-events-auto">
      {/* Backdrop Blur Saja - UI Ghost Engine Tetap Terlihat */}
      <div className="absolute inset-0 bg-[#F0F6FF]/45 backdrop-blur-xl animate-in fade-in duration-700" />

      <style>{`
        @keyframes floatGhost {
          0%, 100% { transform: translateY(0px) rotate(0deg) scale(1); }
          50% { transform: translateY(-10px) rotate(4deg) scale(1.02); }
        }
      `}</style>

      {/* Lapis 2: Card Popup Glassmorphism dengan pendaran neon */}
      <div
        className="relative bg-white/[0.02] border border-white/[0.07] rounded-3xl p-10 w-[340px] text-center shadow-[0_32px_64px_rgba(0,0,0,0.5),0_0_40px_rgba(59,130,246,0.03),inset_0_1px_0_rgba(255,255,255,0.1)] transform perspective-1000 rotate-x-6 animate-in zoom-in-95 duration-500 z-10"
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* Lapis 3: Floating Ghost SVG Icon */}
        <div className="mb-6 flex justify-center">
          <svg
            className="w-14 h-14 text-blue-400 drop-shadow-[0_8px_16px_rgba(96,165,250,0.4)]"
            style={{ animation: "floatGhost 3s ease-in-out infinite" }}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 10h.01M15 10h.01" />
            <path d="M12 2a8 8 0 0 0-8 8v12l3-3 3 3 2-3 2 3 3-3 3 3V10a8 8 0 0 0-8-8z" />
          </svg>
        </div>

        {/* Spinner Berkepala Neon */}
        <div className="relative w-11 h-11 border-2 border-white/5 border-t-blue-500 rounded-full mx-auto mb-7 animate-spin shadow-[0_0_16px_rgba(59,130,246,0.4)]" />

        <h2 className="text-xs font-semibold tracking-[0.08em] text-white/90 uppercase mb-6">
          Loading 3D Engine
        </h2>

        {/* Progress Container & Bar */}
        <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden mb-4">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.6)] transition-all duration-150"
            style={{ width: `${percent}%` }}
          />
        </div>

        <span className="text-[11px] font-mono tracking-wider text-white/45">
          {percent}%
        </span>
        <div className="text-[9px] font-medium text-slate-500 max-w-[240px] truncate mt-2">
          {step}
        </div>
      </div>
    </div>
  );
});

export interface MonthlyTradesModalProps {
  isOpen: boolean;
  modalTitle: string;
  isLoadingTrades: boolean;
  selectedMonthTrades: any[];
  onClose: () => void;
}

export const MonthlyTradesModal = memo(function MonthlyTradesModal({
  isOpen,
  modalTitle,
  isLoadingTrades,
  selectedMonthTrades,
  onClose,
}: MonthlyTradesModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-white/80 backdrop-blur-xl animate-in fade-in duration-200">
      <div className="w-full max-w-[95vw] xl:max-w-[1400px] bg-white/92 border border-blue-200 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200 relative">
        {/* Premium Gradient Top Accent Line */}
        <div className="absolute top-0 left-0 w-full h-[3px] bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500" />

        {/* Header */}
        <div className="p-6 pt-7 border-b border-blue-200 flex items-center justify-between bg-white/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-300 border border-cyan-500/15">
              <CalendarDays className="size-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Detail Transaksi - {modalTitle}
              </h3>
              <p className="text-xs text-slate-400">
                Daftar transaksi yang ditutup pada bulan ini
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-[#BFDBFE] transition-all cursor-pointer hover:scale-105 active:scale-95 duration-150"
            title="Tutup"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {isLoadingTrades ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="size-8 text-cyan-500 animate-spin" />
              <span className="text-sm">Memuat data transaksi...</span>
            </div>
          ) : selectedMonthTrades.length === 0 ? (
            <div className="py-20 text-center text-slate-400 text-sm italic">
              Tidak ada transaksi yang tercatat pada bulan ini.
            </div>
          ) : (
            <>
              {/* Summary Dashboard Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                  <span className="text-xs text-slate-400 uppercase tracking-wider mb-1">Total Trades</span>
                  <span className="text-2xl font-bold text-slate-800 font-mono">{selectedMonthTrades.length}</span>
                </div>
                <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                  <span className="text-xs text-slate-400 uppercase tracking-wider mb-1">Win Rate</span>
                  <span className="text-2xl font-bold text-cyan-400 font-mono">
                    {(() => {
                      const wins = selectedMonthTrades.filter(t => (t.net_profit ?? 0) > 0).length;
                      return ((wins / selectedMonthTrades.length) * 100).toFixed(1);
                    })()}%
                  </span>
                </div>
                <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                  <span className="text-xs text-slate-400 uppercase tracking-wider mb-1">Net P&L</span>
                  <span className={`text-2xl font-bold font-mono ${selectedMonthTrades.reduce((sum, t) => sum + (t.net_profit ?? 0), 0) >= 0 ? "text-emerald-400" : "text-rose-500"
                    }`}>
                    {selectedMonthTrades.reduce((sum, t) => sum + (t.net_profit ?? 0), 0) >= 0 ? "+" : ""}
                    ${selectedMonthTrades.reduce((sum, t) => sum + (t.net_profit ?? 0), 0).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Trades Detail Table */}
              <div className="border border-blue-200/80 rounded-xl overflow-hidden bg-[#F0F6FF]/40">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-white/75 border-b border-blue-200 text-slate-400 text-xs uppercase font-semibold whitespace-nowrap">
                      <tr>
                        <th className="py-3 px-4">Ticket</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4 text-right">Lot</th>
                        <th className="py-3 px-4 text-right">Entry Price</th>
                        <th className="py-3 px-4 text-right">SL</th>
                        <th className="py-3 px-4 text-right">TP</th>
                        <th className="py-3 px-4 text-right">Exit Price</th>
                        <th className="py-3 px-4 text-right">Net Profit</th>
                        <th className="py-3 px-4">Entry Time</th>
                        <th className="py-3 px-4">Exit Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-200/70 text-slate-800">
                      {[...selectedMonthTrades]
                        .sort((a, b) => {
                          const ta = a.entry_time ?? "";
                          const tb = b.entry_time ?? "";
                          if (typeof ta === "number" && typeof tb === "number") return ta - tb;
                          return String(ta).localeCompare(String(tb));
                        })
                        .map((trade) => {
                          const isWin = (trade.net_profit ?? 0) >= 0;
                          return (
                            <tr key={trade.ticket} className="hover:bg-[#BFDBFE]/50 transition-colors whitespace-nowrap">
                              <td className="py-3 px-4 font-mono text-xs text-slate-400">#{trade.ticket}</td>
                              <td className="py-3 px-4">
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${trade.type === "BUY"
                                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                  : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                                  }`}>
                                  {trade.type}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono">{(getActualLotSize(trade)).toFixed(2)}</td>
                              <td className="py-3 px-4 text-right font-mono">${(trade.entry_price ?? 0).toFixed(2)}</td>
                              <td className="py-3 px-4 text-right font-mono text-xs text-rose-400/90">
                                {trade.sl != null ? `$${trade.sl.toFixed(2)}` : "-"}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-xs text-emerald-400/90">
                                {trade.tp != null ? `$${trade.tp.toFixed(2)}` : "-"}
                              </td>
                              <td className="py-3 px-4 text-right font-mono">${(trade.exit_price ?? 0).toFixed(2)}</td>
                              <td className={`py-3 px-4 text-right font-mono font-semibold ${isWin ? "text-emerald-400" : "text-rose-500"
                                }`}>
                                {isWin ? "+" : ""}${(trade.net_profit ?? 0).toFixed(2)}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-400 font-mono">
                                {trade.entry_time != null ? String(trade.entry_time).replace("T", " ").substring(0, 19) : "-"}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-400 font-mono">
                                {trade.exit_time != null ? String(trade.exit_time).replace("T", " ").substring(0, 19) : "-"}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-blue-200 bg-white/60 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#BFDBFE] hover:bg-slate-700 text-slate-800 text-sm font-semibold transition-all cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
});

export interface AgentDetailModalProps {
  isOpen: boolean;
  selectedAgent: any;
  activeFrame: SimFrame | null;
  selectedPattern: any;
  patternCandles: any[];
  patternStructures: any[];
  patternCandlesLoading: boolean;
  patternSort: { key: string; dir: "asc" | "desc" };
  onClose: () => void;
  onSelectPattern: (pattern: any) => void;
  onTogglePatternSort: (key: string) => void;
}

export const AgentDetailModal = memo(function AgentDetailModal({
  isOpen,
  selectedAgent,
  activeFrame,
  selectedPattern,
  patternCandles,
  patternStructures,
  patternCandlesLoading,
  patternSort,
  onClose,
  onSelectPattern,
  onTogglePatternSort,
}: AgentDetailModalProps) {
  if (!isOpen || !selectedAgent) return null;

  return createPortal((
    <div
      className="fixed left-0 top-0 z-[9999] flex h-[100dvh] w-[100dvw] items-center justify-center p-4 bg-white/80 backdrop-blur-xl animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${selectedAgent.name} detail`}
        onClick={event => event.stopPropagation()}
        className="w-[96vw] max-w-[96vw] h-[calc(100dvh-2rem)] max-h-[calc(100dvh-2rem)] bg-white/92 border border-blue-200 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 relative"
      >
        {/* Premium Gradient Top Accent Line */}
        <div
          className="absolute top-0 left-0 w-full h-[3px]"
          style={{ background: `linear-gradient(90deg, ${selectedAgent.color}, #6366f1)` }}
        />

        {/* Header */}
        <div className="shrink-0 p-6 pt-7 border-b border-blue-200 flex items-center justify-between bg-white/70">
          <div className="flex items-center gap-3">
            <div
              className="p-2.5 rounded-xl text-lg border"
              style={{ background: selectedAgent.bg, borderColor: selectedAgent.color }}
            >
              {selectedAgent.icon && <selectedAgent.icon size={18} aria-hidden="true" />}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                {selectedAgent.name}
              </h3>
              <p className="text-xs text-slate-400">
                Detail analisis dan kondisi agen saat simulasi dibentuk
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-[#BFDBFE] transition-all cursor-pointer hover:scale-105 active:scale-95 duration-150"
            title="Tutup"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-6">
          {/* Agent Status and Confidence Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col justify-between">
              <span className="text-xs text-slate-400 uppercase tracking-wider mb-2">Signal & Status</span>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-slate-800">
                  {selectedAgent.signal || "HOLD"}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase ${selectedAgent.status === "fired"
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                  : selectedAgent.status === "skipped"
                    ? "bg-slate-500/10 text-slate-400 border border-slate-500/20"
                    : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                  }`}>
                  {selectedAgent.status}
                </span>
              </div>
            </div>

            <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col justify-between">
              <span className="text-xs text-slate-400 uppercase tracking-wider mb-2">Confidence Level</span>
              <div className="flex items-center gap-3">
                <span className="text-xl font-bold font-mono text-cyan-400">
                  {Math.round((selectedAgent.confidence ?? 0) * 100)}%
                </span>
                <div className="flex-1 progress-bar h-2 bg-white/80 rounded-full overflow-hidden">
                  <div
                    className="progress-fill h-full bg-cyan-500"
                    style={{ width: `${Math.min(100, Math.max(0, (selectedAgent.confidence ?? 0) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Specific Metadata Panel (e.g. LanceDB Pattern Matching for Market Structure) */}
          {selectedAgent.key === "market_structure" && activeFrame?.llm_msa?.display_report && (
            <LLMMSAReport
              report={activeFrame.llm_msa.display_report}
              status={activeFrame.llm_msa.status}
            />
          )}

          {!activeFrame?.llm_msa?.display_report && selectedAgent.meta && (selectedAgent.meta.win_rate !== undefined || selectedAgent.meta.pattern_count !== undefined) && (
            <div className="bg-[#F0F6FF]/40 border border-blue-200 rounded-xl p-5 space-y-4">
              <h4 className="text-sm font-semibold text-slate-600 flex items-center gap-2"><Database size={14} aria-hidden="true" /> Database LanceDB Pattern Matching</h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-slate-400">Pola Serupa Terdeteksi</div>
                  <div className="text-lg font-bold font-mono text-slate-800 mt-1">
                    {selectedAgent.meta.patterns
                      ? selectedAgent.meta.patterns.length
                      : (selectedAgent.meta.pattern_count ?? 0)} pola
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Win Rate Pola Historis</div>
                  <div className={`text-lg font-bold font-mono mt-1 ${selectedAgent.meta.win_rate >= 0.60
                    ? "text-emerald-400"
                    : selectedAgent.meta.win_rate >= 0.45
                      ? "text-cyan-400"
                      : "text-rose-400"
                    }`}>
                    {((selectedAgent.meta.win_rate ?? 0) * 100).toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Matching Patterns List */}
              {selectedAgent.meta.patterns && selectedAgent.meta.patterns.length > 0 && (
                <div className="pt-4 border-t border-blue-200/80 space-y-2">
                  <div className="text-xs font-semibold text-slate-400">Semua Pola Historis Serupa:</div>
                  <div className="border border-blue-200/80 rounded-lg overflow-hidden bg-[#F0F6FF]/60 text-xs">
                    <div className="overflow-x-auto max-h-[580px]">
                      <table className="w-full text-left">
                        <thead className="bg-white/70 border-b border-blue-200/80 text-slate-400 font-semibold sticky top-0 backdrop-blur">
                          <tr>
                            {[
                              { key: "timestamp", label: "Waktu (Timestamp)", align: "left" as const },
                              { key: "session", label: "Sesi", align: "left" as const },
                              { key: "outcome", label: "Hasil", align: "right" as const },
                              { key: "profit_pips", label: "Profit", align: "right" as const },
                              { key: "similarity", label: "Kemiripan", align: "right" as const },
                            ].map(col => (
                              <th
                                key={col.key}
                                onClick={() => onTogglePatternSort(col.key)}
                                className={`py-2 px-3 cursor-pointer select-none hover:text-slate-800 transition-colors ${
                                  col.align === "right" ? "text-right" : "text-left"
                                }`}
                              >
                                <span className={`inline-flex items-center gap-1 ${col.align === "right" ? "justify-end w-full" : ""}`}>
                                  {col.label}
                                  {patternSort.key === col.key ? (
                                    patternSort.dir === "asc" ? (
                                      <ArrowUp className="size-3 text-cyan-400" />
                                    ) : (
                                      <ArrowDown className="size-3 text-cyan-400" />
                                    )
                                  ) : (
                                    <ArrowUpDown className="size-3 opacity-40" />
                                  )}
                                </span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/40 text-slate-600">
                          {[...selectedAgent.meta.patterns]
                            .sort((a: any, b: any) => {
                              const { key, dir } = patternSort;
                              const va = key === "timestamp" || key === "session" || key === "outcome"
                                ? (a[key] || "")
                                : (a[key] ?? 0);
                              const vb = key === "timestamp" || key === "session" || key === "outcome"
                                ? (b[key] || "")
                                : (b[key] ?? 0);
                              const cmp = typeof va === "string" ? va.localeCompare(vb) : va - vb;
                              return dir === "asc" ? cmp : -cmp;
                            })
                            .map((p: any, idx: number) => {
                              const isWin = p.outcome?.toUpperCase() === "WIN";
                              return (
                                <tr
                                  key={idx}
                                  className="hover:bg-[#BFDBFE]/50 transition-colors cursor-pointer"
                                  onClick={() => onSelectPattern(p)}
                                >
                                  <td className="py-2 px-3 font-mono text-[11px] text-slate-400">
                                    {p.timestamp ? p.timestamp.replace("T", " ").substring(0, 19) : "-"}
                                  </td>
                                  <td className="py-2 px-3">{p.session || "-"}</td>
                                  <td className="py-2 px-3 text-right">
                                    <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider ${isWin
                                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/10"
                                      : p.outcome?.toUpperCase() === "LOSS"
                                        ? "bg-rose-500/10 text-rose-400 border border-rose-500/10"
                                        : "bg-slate-500/10 text-slate-400 border border-slate-500/10"
                                      }`}>
                                      {p.outcome || "PENDING"}
                                    </span>
                                  </td>
                                  <td className={`py-2 px-3 text-right font-mono font-semibold ${isWin ? "text-emerald-400" : p.outcome?.toUpperCase() === "PENDING" ? "text-slate-400" : "text-rose-500"}`}>
                                    {isWin ? "+" : ""}{(p.profit_pips ?? 0).toFixed(1)} pips
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-cyan-400">
                                    {((p.similarity ?? 0) * 100).toFixed(1)}%
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Nested Pattern Detail Popup ────────────────────────────────── */}
          {selectedPattern && (
            <div
              className="fixed inset-0 z-[200] flex items-center justify-center"
              onClick={() => onSelectPattern(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                className="relative bg-[#0a0f1c] border border-blue-300/65 rounded-2xl p-6 shadow-2xl w-[640px] max-w-[90vw] space-y-4"
                onClick={e => e.stopPropagation()}
              >
                <button
                  onClick={() => onSelectPattern(null)}
                  className="absolute top-3 right-3 text-slate-500 hover:text-slate-600 transition-colors"
                >
                  <X size={14} />
                </button>
                <div className="text-sm font-semibold text-slate-800">Detail Pola Historis</div>
                <div className="text-[11px] font-mono text-slate-500">
                  {selectedPattern.timestamp ? selectedPattern.timestamp.replace("T", " ").substring(0, 19) : "-"}
                </div>

                {patternCandlesLoading ? (
                  <div className="w-full h-[320px] rounded-xl border border-blue-200/80 bg-[#F0F6FF]/80 flex items-center justify-center text-[11px] text-slate-500 animate-pulse">
                    Memuat candle historis...
                  </div>
                ) : patternCandles.length > 0 ? (
                  <PatternCandle3DVisualizer candles={patternCandles} structures={patternStructures} />
                ) : (
                  <div className="w-full h-[320px] rounded-xl border border-dashed border-blue-200/80 bg-[#F0F6FF]/60 flex items-center justify-center text-[11px] text-slate-500">
                    Data candle tidak tersedia
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500 mb-0.5">Entry Price</div>
                    <div className="font-mono font-semibold text-slate-800">
                      {selectedPattern.price != null ? Number(selectedPattern.price).toFixed(2) : "-"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-0.5">Direction</div>
                    <div className={`font-semibold ${
                      (selectedPattern.direction || "").toLowerCase().includes("bull") ? "text-emerald-400" : "text-rose-400"
                    }`}>
                      {selectedPattern.direction || "-"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-0.5">Sesi</div>
                    <div className="text-slate-800">{selectedPattern.session || "-"}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-0.5">Status</div>
                    <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider ${
                      selectedPattern.outcome?.toUpperCase() === "WIN"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        : selectedPattern.outcome?.toUpperCase() === "LOSS"
                          ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                          : "bg-slate-500/10 text-slate-400 border border-slate-500/20"
                    }`}>
                      {selectedPattern.outcome || "PENDING"}
                    </span>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-0.5">Profit</div>
                    <div className={`font-mono font-semibold ${
                      selectedPattern.outcome?.toUpperCase() === "WIN" ? "text-emerald-400" : "text-rose-500"
                    }`}>
                      {selectedPattern.outcome?.toUpperCase() === "WIN" ? "+" : ""}
                      {(selectedPattern.profit_pips ?? 0).toFixed(1)} pips
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-0.5">Kemiripan</div>
                    <div className="font-mono font-semibold text-cyan-400">
                      {((selectedPattern.similarity ?? 0) * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          )}

          {/* Sentiment Agent News & Calendar Block */}
          {selectedAgent.key === "sentiment" && activeFrame && (
            <div className="space-y-4">
              {/* News Headlines */}
              <div className="bg-[#F0F6FF]/40 border border-blue-200 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-600 flex items-center gap-2">
                  <Newspaper size={13} aria-hidden="true" /> Berita Utama Pasar (Generasi LLM)
                </h4>
                {activeFrame.debug_news && activeFrame.debug_news.length > 0 ? (
                  <div className="space-y-2.5">
                    {activeFrame.debug_news.map((item: any, idx: number) => (
                      <div key={idx} className="bg-[#F0F6FF]/60 border border-blue-200/70 rounded-xl p-3.5 flex flex-col gap-1 hover:border-blue-300/65 transition-colors">
                        <span className="text-sm text-slate-800 font-medium leading-snug">
                          {item.headline}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {item.timestamp ? item.timestamp.replace("T", " ").substring(0, 19) : "-"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 py-2.5 italic text-center bg-[#F0F6FF]/60 rounded-xl border border-dashed border-blue-200">
                    Tidak ada data berita historis untuk tanggal ini.
                  </div>
                )}
              </div>

              {/* Calendar Events */}
              <div className="bg-[#F0F6FF]/40 border border-blue-200 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-600 flex items-center gap-2">
                  <CalendarDays size={14} aria-hidden="true" /> Jadwal Rilis Data Ekonomi (Generasi LLM)
                </h4>
                {activeFrame.debug_events && activeFrame.debug_events.length > 0 ? (
                  <div className="border border-blue-200/80 rounded-xl overflow-hidden bg-[#F0F6FF]/60 text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-white/70 border-b border-blue-200/80 text-slate-400 font-semibold">
                        <tr>
                          <th className="py-2.5 px-4">Nama Peristiwa / Data</th>
                          <th className="py-2.5 px-4 text-center">Dampak</th>
                          <th className="py-2.5 px-4 text-right">Waktu Rilis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/40 text-slate-600">
                        {activeFrame.debug_events.map((item: any, idx: number) => {
                          const isHigh = item.impact?.toLowerCase() === "high";
                          return (
                            <tr key={idx} className="hover:bg-[#BFDBFE]/20 transition-colors">
                              <td className="py-2.5 px-4 font-medium text-slate-800">
                                {item.event}
                              </td>
                              <td className="py-2.5 px-4 text-center">
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isHigh
                                    ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                                    : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                                }`}>
                                  {item.impact || "medium"}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-slate-400">
                                {item.time ? item.time.replace("T", " ").substring(0, 19) : "-"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 py-2.5 italic text-center bg-[#F0F6FF]/60 rounded-xl border border-dashed border-blue-200">
                    Tidak ada peristiwa ekonomi terjadwal untuk tanggal ini.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Reasoning Block */}
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-600 flex items-center gap-2"><FileText size={14} aria-hidden="true" /> Analisis & Rationale (Reasoning)</h4>
            <div className="bg-[#F0F6FF]/60 border border-blue-200/80 rounded-xl p-4 text-sm text-slate-600 leading-relaxed font-sans min-h-[100px] whitespace-pre-wrap">
              {selectedAgent.reasoning || "Tidak ada rincian analisis dari agen."}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 p-4 border-t border-blue-200 bg-white/60 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#BFDBFE] hover:bg-slate-700 text-slate-800 text-sm font-semibold transition-all cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  ), document.body);
});
