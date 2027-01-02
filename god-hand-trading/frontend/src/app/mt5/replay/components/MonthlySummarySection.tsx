// Monthly Performance Summary + Transaction Detail Modal for the MT5 Replay module (moved verbatim from replay.tsx).
import { memo, type Dispatch, type SetStateAction } from "react";
import { CalendarDays, ChevronDown, ClipboardList, Loader2, X } from "lucide-react";
import type { ReplayExecutionMode, ReplayTrade, StrategyParams } from "../../replay-engine";

export interface MonthlySummarySectionProps {
  monthlyPNL: any[];
  monthlySummaryYearFilter: string;
  setMonthlySummaryYearFilter: Dispatch<SetStateAction<string>>;
  monthlySummaryPerformanceFilter: string;
  setMonthlySummaryPerformanceFilter: Dispatch<SetStateAction<string>>;
  isYearDropdownOpen: boolean;
  setIsYearDropdownOpen: Dispatch<SetStateAction<boolean>>;
  availableYears: string[];
  handleMonthRowClick: (year: number, monthNum: number, monthLabel: string) => void;
  strategyParams: StrategyParams;
  positionManagementMode?: ReplayExecutionMode;
  setPositionManagementMode?: Dispatch<SetStateAction<ReplayExecutionMode>>;
}

export interface TransactionDetailModalProps {
  isModalOpen: boolean;
  setIsModalOpen: Dispatch<SetStateAction<boolean>>;
  modalTitle: string;
  isLoadingTrades: boolean;
  selectedMonthTrades: any[];
  getActualLotSize: (trade: ReplayTrade) => number;
}

function MonthlySummarySectionInner({
  monthlyPNL,
  monthlySummaryYearFilter,
  setMonthlySummaryYearFilter,
  monthlySummaryPerformanceFilter,
  setMonthlySummaryPerformanceFilter,
  isYearDropdownOpen,
  setIsYearDropdownOpen,
  availableYears,
  handleMonthRowClick,
  strategyParams,
  positionManagementMode,
  setPositionManagementMode,
}: MonthlySummarySectionProps) {
  const initialBal = strategyParams.initial_balance && strategyParams.initial_balance > 0
    ? strategyParams.initial_balance
    : 1000;
  return (
    <>
        {/* â”€â”€ Monthly Summary Section (100% Identical to trades.tsx) â”€â”€ */}
        <div className="glass-card replay-no-blur mt-2 flex-shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-xl font-semibold inline-flex items-center gap-2"><ClipboardList size={18} aria-hidden="true" /> Monthly Performance Summary</h2>

            {/* Filter Controls */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Year Select Dropdown */}
              <div className="relative">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium">Tahun:</span>
                  <button
                    onClick={() => setIsYearDropdownOpen((prev) => !prev)}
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
                      onClick={() => setIsYearDropdownOpen(false)}
                    />
                    <div className="absolute right-0 mt-1.5 w-24 bg-white/95 border border-sky-200 rounded-lg shadow-xl backdrop-blur-xl z-50 overflow-hidden py-1">
                      {availableYears.map((year) => (
                        <button
                          key={year}
                          onClick={() => {
                            setMonthlySummaryYearFilter(year);
                            setIsYearDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors hover:bg-sky-50 hover:text-sky-900 font-semibold cursor-pointer ${
                            monthlySummaryYearFilter === year ? "text-sky-700 bg-sky-100/80" : "text-slate-700"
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
              <div className="flex bg-sky-100/70 p-1 rounded-lg border border-sky-200/80 shadow-sm gap-1">
                {(["all", "profit", "loss"] as const).map((perfFilter) => (
                  <button
                    key={perfFilter}
                    onClick={() => setMonthlySummaryPerformanceFilter(perfFilter)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                      monthlySummaryPerformanceFilter === perfFilter
                        ? "bg-sky-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                    }`}
                  >
                    {perfFilter === "all" ? "Semua" : perfFilter === "profit" ? "Profit Only" : "Loss Only"}
                  </button>
                ))}
              </div>

              {/* Engine Mode Selector (same line as Semua / Profit / Loss) */}
              {positionManagementMode && setPositionManagementMode && (
                <div
                  className="flex bg-white p-1 rounded-lg border border-slate-300 shadow-sm gap-1"
                  role="radiogroup"
                  aria-label="Monthly summary position management mode"
                >
                  {([
                    { mode: "original", label: "Parameter Asli", active: "bg-slate-900 text-white shadow-sm", idle: "text-slate-500 hover:bg-slate-100" },
                    { mode: "three-brain", label: "Three-Brain", active: "bg-violet-700 text-white shadow-sm", idle: "text-slate-500 hover:bg-violet-50 hover:text-violet-700" },
                    { mode: "liquidity", label: "Engine Liquidity", active: "bg-cyan-700 text-white shadow-sm", idle: "text-slate-500 hover:bg-cyan-50 hover:text-cyan-700" },
                  ] as const).map((opt) => (
                    <button
                      key={opt.mode}
                      type="button"
                      role="radio"
                      aria-checked={positionManagementMode === opt.mode}
                      onClick={() => setPositionManagementMode(opt.mode)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        positionManagementMode === opt.mode ? opt.active : opt.idle
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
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
                        <td colSpan={7} className="px-4 py-12 text-center text-slate-500 italic">
                          Tidak ada ringkasan bulanan yang cocok dengan kriteria filter.
                        </td>
                      </tr>
                    );
                  }

                  return filteredMonthlyPNL.map((month, idx) => (
                    <tr
                      key={idx}
                      onClick={() => handleMonthRowClick(month.year, month.month_num, month.month_label || `${month.month} ${month.year}`)}
                      className="border-b border-[rgba(100,116,139,0.1)] hover:bg-cyan-500/10 cursor-pointer transition-colors"
                      title="Klik untuk melihat detail transaksi"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-800">
                        {month.month_label || `${month.month ?? "N/A"}-${month.year ?? ""}`}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono">{month.executed_trades ?? month.trades ?? 0}</td>
                      <td className={`px-4 py-3.5 whitespace-nowrap font-semibold ${
                        (month.win_rate ?? 0) > 50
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
                      <td className={`px-4 py-3.5 whitespace-nowrap font-mono font-semibold ${((month.net_profit ?? 0) / initialBal * 100) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                        {((month.net_profit ?? 0) / initialBal * 100).toFixed(2)}%
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
              {/* ── TOTAL ROW ── */}
              {(() => {
                const filtered = monthlyPNL.filter((month) => {
                  if (monthlySummaryYearFilter !== "all" && String(month.year) !== monthlySummaryYearFilter) return false;
                  const net = month.net_profit ?? 0;
                  if (monthlySummaryPerformanceFilter === "profit" && net <= 0) return false;
                  if (monthlySummaryPerformanceFilter === "loss" && net >= 0) return false;
                  return true;
                });
                if (filtered.length === 0) return null;
                const totalTrades = filtered.reduce((s, m) => s + (m.executed_trades ?? m.trades ?? 0), 0);
                const totalProfit = filtered.reduce((s, m) => s + (m.profit ?? 0), 0);
                const totalLoss   = filtered.reduce((s, m) => s + (m.loss ?? 0), 0);
                const totalNet    = filtered.reduce((s, m) => s + (m.net_profit ?? 0), 0);
                const totalWins   = filtered.reduce((s, m) => s + (m.winning_trades ?? Math.round(((m.win_rate ?? 0) / 100) * (m.executed_trades ?? m.trades ?? 0))), 0);
                const avgWinRate  = totalTrades > 0 ? (totalWins / totalTrades) * 100 : 0;
                const totalReturn = (totalNet / initialBal) * 100;
                return (
                  <tfoot className="border-t-2 border-sky-300 bg-sky-50/60">
                    <tr>
                      <td className="px-4 py-3.5 text-xs font-bold text-sky-900 uppercase tracking-wider whitespace-nowrap">
                        Total ({filtered.length} bulan)
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-slate-800 whitespace-nowrap">{totalTrades}</td>
                      <td className={`px-4 py-3.5 font-mono font-bold whitespace-nowrap ${avgWinRate > 50 ? "text-emerald-600" : avgWinRate === 50 ? "text-slate-700" : "text-rose-600"}`}>
                        {avgWinRate.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-emerald-600 whitespace-nowrap">
                        +{totalProfit.toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-rose-600 whitespace-nowrap">
                        {totalLoss.toFixed(2)}
                      </td>
                      <td className={`px-4 py-3.5 font-mono font-bold whitespace-nowrap ${totalNet >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                        {totalNet >= 0 ? "+" : ""}{totalNet.toFixed(2)}
                      </td>
                      <td className={`px-4 py-3.5 font-mono font-bold whitespace-nowrap ${totalReturn >= 0 ? "text-green-400" : "text-red-400"}`}>
                        {totalReturn >= 0 ? "+" : ""}{totalReturn.toFixed(2)}%
                      </td>
                    </tr>
                  </tfoot>
                );
              })()}
            </table>
          </div>
        </div>
    </>
  );
}

export const MonthlySummarySection = memo(MonthlySummarySectionInner);

function TransactionDetailModalInner({
  isModalOpen,
  setIsModalOpen,
  modalTitle,
  isLoadingTrades,
  selectedMonthTrades,
  getActualLotSize,
}: TransactionDetailModalProps) {
  return (
    <>
      {/* â”€â”€ Transaction Detail Pop-up Modal (100% Identical to trades.tsx) â”€â”€ */}
      {isModalOpen && (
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
                  <p className="text-xs text-slate-500">
                    Daftar transaksi yang ditutup pada bulan ini
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-[#BFDBFE] transition-all cursor-pointer hover:scale-105 active:scale-95 duration-150"
                title="Tutup"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {isLoadingTrades ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
                  <Loader2 className="size-8 text-cyan-500 animate-spin" />
                  <span className="text-sm">Memuat data transaksi...</span>
                </div>
              ) : selectedMonthTrades.length === 0 ? (
                <div className="py-20 text-center text-slate-500 text-sm italic">
                  Tidak ada transaksi yang tercatat pada bulan ini.
                </div>
              ) : (
                <>
                  {/* Summary Dashboard Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-[#DBEAFE]/30 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                      <span className="text-xs text-slate-500 uppercase tracking-wider mb-1">Total Trades</span>
                      <span className="text-2xl font-bold text-slate-800 font-mono">{selectedMonthTrades.length}</span>
                    </div>
                    <div className="bg-[#DBEAFE]/30 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                      <span className="text-xs text-slate-500 uppercase tracking-wider mb-1">Win Rate</span>
                      <span className="text-2xl font-bold text-cyan-400 font-mono">
                        {(() => {
                          const wins = selectedMonthTrades.filter(t => (t.net_profit ?? 0) > 0).length;
                          return ((wins / selectedMonthTrades.length) * 100).toFixed(1);
                        })()}%
                      </span>
                    </div>
                    <div className="bg-[#DBEAFE]/30 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                      <span className="text-xs text-slate-500 uppercase tracking-wider mb-1">Net P&L</span>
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
                        <thead className="bg-white/75 border-b border-blue-200 text-slate-500 text-xs uppercase font-semibold whitespace-nowrap">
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
                                  <td className="py-3 px-4 font-mono text-xs text-slate-500">#{trade.ticket}</td>
                                  <td className="py-3 px-4">
                                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${trade.type === "BUY"
                                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                      : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                                      }`}>
                                      {trade.type}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono">{(trade.is_replay_simulated && trade.lot_size != null ? trade.lot_size : getActualLotSize(trade)).toFixed(2)}</td>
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
                                  <td className="py-3 px-4 text-xs text-slate-500">{trade.entry_time}</td>
                                  <td className="py-3 px-4 text-xs text-slate-500">{trade.exit_time}</td>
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
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-[#BFDBFE] hover:bg-slate-700 text-slate-800 text-sm font-semibold transition-all cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export const TransactionDetailModal = memo(TransactionDetailModalInner);
