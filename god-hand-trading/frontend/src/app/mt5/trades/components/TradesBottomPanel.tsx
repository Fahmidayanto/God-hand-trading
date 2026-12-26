import { memo, useMemo, useState } from "react";
import { Briefcase, ChevronDown, ClipboardList } from "lucide-react";
import { filterMonthlyPnlList } from "../tradesHelpers";
import type { MonthlyPnlItem, Trade } from "../types";

export interface TradesBottomPanelProps {
  activeBottomTab: "recent-trades" | "monthly-summary";
  onTabChange: (tab: "recent-trades" | "monthly-summary") => void;
  filteredTrades: Trade[];
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  onLoadAllHistory: () => void;
  monthlyPNL: MonthlyPnlItem[];
  availableSummaryYears: string[];
  monthlySummaryYearFilter: string;
  onMonthlySummaryYearFilterChange: (year: string) => void;
  monthlySummaryPerformanceFilter: "all" | "profit" | "loss";
  onMonthlySummaryPerformanceFilterChange: (
    filter: "all" | "profit" | "loss"
  ) => void;
  onMonthRowClick: (year: number, monthNum: number, monthLabel: string) => void;
}

const TRADE_FILTERS = ["all", "open", "closed", "profit", "loss"] as const;
const PERFORMANCE_FILTERS = ["all", "profit", "loss"] as const;

export const TradesBottomPanel = memo(function TradesBottomPanel({
  activeBottomTab,
  onTabChange,
  filteredTrades,
  activeFilter,
  onFilterChange,
  onLoadAllHistory,
  monthlyPNL,
  availableSummaryYears,
  monthlySummaryYearFilter,
  onMonthlySummaryYearFilterChange,
  monthlySummaryPerformanceFilter,
  onMonthlySummaryPerformanceFilterChange,
  onMonthRowClick,
}: TradesBottomPanelProps) {
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);

  const filteredMonthlyPNL = useMemo(
    () =>
      filterMonthlyPnlList(
        monthlyPNL,
        monthlySummaryYearFilter,
        monthlySummaryPerformanceFilter
      ),
    [monthlyPNL, monthlySummaryYearFilter, monthlySummaryPerformanceFilter]
  );

  return (
    <>
      {/* Tab Switcher for Bottom Section */}
      <div className="flex gap-4 mb-4">
        <button
          onClick={() => onTabChange("recent-trades")}
          className={`px-5 py-3 rounded-xl font-semibold text-sm transition-all flex items-center gap-2 cursor-pointer ${
            activeBottomTab === "recent-trades"
              ? "bg-[var(--neon-blue)] text-white shadow-[0_4px_20px_rgba(59,130,246,0.2)]"
              : "bg-white/75 text-slate-400 hover:text-slate-800 border border-blue-200"
          }`}
        >
          <Briefcase size={16} aria-hidden="true" /> Recent Trades
        </button>
        <button
          onClick={() => onTabChange("monthly-summary")}
          className={`px-5 py-3 rounded-xl font-semibold text-sm transition-all flex items-center gap-2 cursor-pointer ${
            activeBottomTab === "monthly-summary"
              ? "bg-[var(--neon-blue)] text-white shadow-[0_4px_20px_rgba(59,130,246,0.2)]"
              : "bg-white/75 text-slate-400 hover:text-slate-800 border border-blue-200"
          }`}
        >
          <ClipboardList size={16} aria-hidden="true" /> Monthly Summary
        </button>
      </div>

      {activeBottomTab === "recent-trades" ? (
        <div className="glass-card">
          <div className="flex justify-between items-center mb-6">
            <span className="text-xl font-semibold inline-flex items-center gap-2">
              <Briefcase size={18} aria-hidden="true" /> Recent Trades
            </span>

            {/* Filter Tabs */}
            <div className="flex gap-2">
              {TRADE_FILTERS.map((filter) => (
                <button
                  key={filter}
                  onClick={() => onFilterChange(filter)}
                  className={`px-4 py-2 rounded-lg text-sm transition-all capitalize ${
                    activeFilter === filter
                      ? "bg-[var(--neon-blue)] text-white shadow-[0_4px_15px_rgba(59,130,246,0.2)]"
                      : "bg-[var(--glass-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[rgba(100,116,139,0.2)]">
                  <th className="text-left py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Trade ID
                  </th>
                  <th className="text-left py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Symbol
                  </th>
                  <th className="text-left py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Type
                  </th>
                  <th className="text-right py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Entry
                  </th>
                  <th className="text-right py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Exit
                  </th>
                  <th className="text-right py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Lot Size
                  </th>
                  <th className="text-right py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    P&L
                  </th>
                  <th className="text-center py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Status
                  </th>
                  <th className="text-left py-3 px-4 text-xs uppercase tracking-wider text-[var(--text-tertiary)]">
                    Time
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredTrades.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="text-center py-16 text-[var(--text-tertiary)]"
                    >
                      <div className="flex flex-col items-center justify-center gap-3">
                        <svg
                          className="w-12 h-12 text-slate-500/80 stroke-[1.5]"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                          />
                        </svg>
                        <span className="text-sm font-medium text-slate-400">
                          Belum ada riwayat transaksi
                        </span>
                        <button
                          onClick={onLoadAllHistory}
                          className="mt-2 px-4 py-1.5 bg-[#BFDBFE] hover:bg-slate-700 text-slate-800 text-xs font-semibold rounded-lg border border-blue-300/60 transition-all cursor-pointer"
                        >
                          Muat Semua Riwayat
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredTrades.map((trade) => (
                    <tr
                      key={trade.trade_id}
                      className="border-b border-[rgba(100,116,139,0.1)] hover:bg-white/5 transition-all duration-200"
                    >
                      <td className="py-3 px-4 mono text-xs">
                        {trade.trade_id.substring(0, 8)}...
                      </td>
                      <td className="py-3 px-4 font-medium">{trade.symbol}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-1 rounded text-xs font-semibold ${
                            trade.type === "BUY"
                              ? "bg-[rgba(16,185,129,0.2)] text-[var(--neon-emerald)]"
                              : "bg-[rgba(239,68,68,0.2)] text-[var(--neon-ruby)]"
                          }`}
                        >
                          {trade.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right mono font-light">
                        {trade.entry_price.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right mono font-light">
                        {trade.exit_price ? trade.exit_price.toFixed(2) : "-"}
                      </td>
                      <td className="py-3 px-4 text-right mono font-light">
                        {trade.lot_size.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right mono font-light">
                        <span
                          className={`font-medium ${
                            trade.pnl >= 0 ? "positive" : "negative"
                          }`}
                        >
                          {trade.pnl >= 0 ? "+" : ""}${trade.pnl.toFixed(2)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-1 rounded text-xs font-semibold ${
                            trade.status === "OPEN"
                              ? "bg-[rgba(251,191,36,0.2)] text-[var(--neon-amber)]"
                              : trade.pnl >= 0
                                ? "bg-[rgba(16,185,129,0.2)] text-[var(--neon-emerald)]"
                                : "bg-[rgba(239,68,68,0.2)] text-[var(--neon-ruby)]"
                          }`}
                        >
                          {trade.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-[var(--text-tertiary)]">
                        {new Date(trade.open_time).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="glass-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-xl font-semibold inline-flex items-center gap-2">
              <ClipboardList size={18} aria-hidden="true" /> Monthly Performance
              Summary
            </h2>

            {/* Filter Controls */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Year Select Dropdown */}
              <div className="relative">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium">
                    Tahun:
                  </span>
                  <button
                    onClick={() => setIsYearDropdownOpen((prev) => !prev)}
                    className="flex items-center justify-between gap-2 bg-sky-50 hover:bg-sky-100 border border-sky-300/80 text-sky-950 rounded-lg px-3 py-1.5 text-xs font-bold focus:outline-none transition-all cursor-pointer shadow-sm min-w-[75px]"
                  >
                    <span>{monthlySummaryYearFilter}</span>
                    <ChevronDown
                      size={13}
                      className={`text-sky-600 transition-transform duration-200 ${
                        isYearDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {isYearDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsYearDropdownOpen(false)}
                    />
                    <div className="absolute right-0 mt-1.5 w-24 bg-white/95 border border-sky-200 rounded-lg shadow-xl backdrop-blur-xl z-50 overflow-hidden py-1 animate-in fade-in slide-in-from-top-1 duration-150">
                      {availableSummaryYears.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-400">
                          Kosong
                        </div>
                      ) : (
                        availableSummaryYears.map((year) => (
                          <button
                            key={year}
                            onClick={() => {
                              onMonthlySummaryYearFilterChange(year);
                              setIsYearDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs transition-colors hover:bg-sky-50 hover:text-sky-900 font-semibold cursor-pointer ${
                              monthlySummaryYearFilter === year
                                ? "text-sky-700 bg-sky-100/80"
                                : "text-slate-700"
                            }`}
                          >
                            {year}
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Performance Status Tabs */}
              <div className="flex bg-sky-100/40 p-1 rounded-lg border border-sky-200/80 backdrop-blur-md shadow-sm gap-1">
                {PERFORMANCE_FILTERS.map((perfFilter) => (
                  <button
                    key={perfFilter}
                    onClick={() =>
                      onMonthlySummaryPerformanceFilterChange(perfFilter)
                    }
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                      monthlySummaryPerformanceFilter === perfFilter
                        ? "bg-sky-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                    }`}
                  >
                    {perfFilter === "all"
                      ? "Semua"
                      : perfFilter === "profit"
                        ? "Profit Only"
                        : "Loss Only"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-hidden">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-white/60 border-b border-blue-200/70">
                <tr>
                  <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">
                    Month
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">
                    Trades
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">
                    Win Rate
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">
                    Profit
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">
                    Loss
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">
                    Net P&L
                  </th>
                  <th className="px-4 py-3.5 text-left text-xs text-[var(--text-tertiary)] uppercase tracking-wider font-semibold whitespace-nowrap">
                    Return %
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredMonthlyPNL.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-slate-400 italic"
                    >
                      Tidak ada ringkasan bulanan yang cocok dengan kriteria
                      filter.
                    </td>
                  </tr>
                ) : (
                  filteredMonthlyPNL.map((month, idx) => (
                    <tr
                      key={idx}
                      onClick={() =>
                        onMonthRowClick(
                          month.year,
                          month.month_num,
                          month.month_label || `${month.month} ${month.year}`
                        )
                      }
                      className="border-b border-[rgba(100,116,139,0.1)] hover:bg-cyan-500/10 cursor-pointer transition-all duration-200"
                      title="Klik untuk melihat detail transaksi"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-800">
                        {month.month_label ||
                          `${month.month ?? "N/A"}-${month.year ?? ""}`}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap mono font-light">
                        {month.executed_trades ?? month.trades ?? 0}
                      </td>
                      <td
                        className={`px-4 py-3.5 whitespace-nowrap font-medium ${
                          (month.win_rate ?? 0) > 50
                            ? "text-emerald-600"
                            : (month.win_rate ?? 0) === 50
                              ? "text-slate-700"
                              : "text-rose-600"
                        }`}
                      >
                        {(month.win_rate ?? 0).toFixed(1)}%
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap mono font-light text-emerald-600">
                        {(month.profit ?? 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap mono font-light text-rose-600">
                        {(month.loss ?? 0).toFixed(2)}
                      </td>
                      <td
                        className={`px-4 py-3.5 whitespace-nowrap mono font-medium ${
                          (month.net_profit ?? 0) >= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {(month.net_profit ?? 0) >= 0 ? "+" : ""}
                        {(month.net_profit ?? 0).toFixed(2)}
                      </td>
                      <td
                        className={`px-4 py-3.5 whitespace-nowrap mono font-medium ${
                          ((month.net_profit ?? 0) / 1000) * 100 >= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {(((month.net_profit ?? 0) / 1000) * 100).toFixed(2)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
});
