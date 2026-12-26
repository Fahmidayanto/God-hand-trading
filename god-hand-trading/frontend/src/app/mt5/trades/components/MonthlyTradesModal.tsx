import { memo, useMemo } from "react";
import { CalendarDays, Loader2, X } from "lucide-react";
import { computeMonthlyModalSummary, getActualLotSize } from "../tradesHelpers";
import type { MonthlyTradeDetail } from "../types";

export interface MonthlyTradesModalProps {
  isOpen: boolean;
  modalTitle: string;
  isLoadingTrades: boolean;
  selectedMonthTrades: MonthlyTradeDetail[];
  onClose: () => void;
  onTradeClick: (trade: MonthlyTradeDetail) => void;
}

export const MonthlyTradesModal = memo(function MonthlyTradesModal({
  isOpen,
  modalTitle,
  isLoadingTrades,
  selectedMonthTrades,
  onClose,
  onTradeClick,
}: MonthlyTradesModalProps) {
  const summary = useMemo(
    () => computeMonthlyModalSummary(selectedMonthTrades),
    [selectedMonthTrades]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-white/80 backdrop-blur-xl animate-in fade-in duration-300 ease-out">
      <div className="w-full max-w-[95vw] xl:max-w-[1400px] bg-white/92 border border-blue-200 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in slide-in-from-bottom-12 duration-300 ease-out relative">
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
          ) : summary.totalTrades === 0 ? (
            <div className="py-20 text-center text-slate-400 text-sm italic">
              Tidak ada transaksi yang tercatat pada bulan ini.
            </div>
          ) : (
            <>
              {/* Summary Dashboard Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                  <span className="text-xs text-slate-400 uppercase tracking-wider mb-1">
                    Total Trades
                  </span>
                  <span className="text-2xl font-bold text-slate-800 mono">
                    {summary.totalTrades}
                  </span>
                </div>
                <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                  <span className="text-xs text-slate-400 uppercase tracking-wider mb-1">
                    Win Rate
                  </span>
                  <span className="text-2xl font-bold text-cyan-400 mono">
                    {summary.winRate.toFixed(1)}%
                  </span>
                </div>
                <div className="bg-[#F0F6FF]/55 border border-blue-200/70 rounded-xl p-4 flex flex-col">
                  <span className="text-xs text-slate-400 uppercase tracking-wider mb-1">
                    Net P&L
                  </span>
                  <span
                    className={`text-2xl font-semibold mono ${
                      summary.netPnl >= 0
                        ? "text-[var(--neon-emerald)]"
                        : "text-[var(--neon-ruby)]"
                    }`}
                  >
                    {summary.netPnl >= 0 ? "+" : ""}${summary.netPnl.toFixed(2)}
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
                        <th className="py-3 px-4 text-right">Exit Price</th>
                        <th className="py-3 px-4 text-right">Net Profit</th>
                        <th className="py-3 px-4">Entry Time</th>
                        <th className="py-3 px-4">Exit Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-200/70 text-slate-800">
                      {summary.sortedTrades.map((trade) => {
                        const isWin = trade.net_profit >= 0;
                        return (
                          <tr
                            key={trade.ticket}
                            onClick={() => onTradeClick(trade)}
                            className="hover:bg-white/5 transition-all duration-200 cursor-pointer whitespace-nowrap"
                            title="Klik untuk melihat transaksi di chart"
                          >
                            <td className="py-3 px-4 mono font-light text-xs text-slate-400">
                              #{trade.ticket}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${
                                  trade.type === "BUY"
                                    ? "bg-emerald-500/10 text-[var(--neon-emerald)] border border-emerald-500/20"
                                    : "bg-rose-500/10 text-[var(--neon-ruby)] border border-rose-500/20"
                                }`}
                              >
                                {trade.type}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right mono font-light">
                              {getActualLotSize(trade).toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right mono font-light">
                              ${trade.entry_price.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right mono font-light">
                              ${trade.exit_price.toFixed(2)}
                            </td>
                            <td
                              className={`py-3 px-4 text-right mono font-medium ${
                                isWin
                                  ? "text-[var(--neon-emerald)]"
                                  : "text-[var(--neon-ruby)]"
                              }`}
                            >
                              {isWin ? "+" : ""}${trade.net_profit.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-400">
                              {trade.entry_time}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-400">
                              {trade.exit_time}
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
