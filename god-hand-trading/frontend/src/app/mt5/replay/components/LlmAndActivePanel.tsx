// Active Positions Panel & LLM Trade Setup Recommendation Panel for the MT5 Replay module
// (moved verbatim from replay.tsx). Presentational only: all state and handlers live in ReplayTrades.
import { memo, type Dispatch, type SetStateAction } from "react";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Brain,
  Check,
  ChevronDown,
  Lightbulb,
  Loader2,
  Package,
  Target,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  getEntryStructureInfo,
  getTimestampSeconds,
  type ReplayData,
  type ReplayExecutionMode,
  type StrategyParams,
} from "../../replay-engine";

export interface LlmAndActivePanelProps {
  replayData: ReplayData | null;
  isPositionsPanelOpen: boolean;
  setIsPositionsPanelOpen: Dispatch<SetStateAction<boolean>>;
  activePositions: any[];
  useLLMSetup: boolean;
  decisionEngine: "rule" | "llm" | "off";
  llmLoading: boolean;
  decisionLoading: boolean;
  llmRecommendation: any | null;
  cancelLLMSetup: () => void;
  requestDecisionSetup: () => void | Promise<void>;
  requestLLMSetup: (structureEvent?: any) => void | Promise<void>;
  rejectLLMSetup: (reason?: string) => void;
  executeLLMSetup: () => void;
  positionManagementMode: ReplayExecutionMode;
  handleLiquidityManualClose: (position: any) => void;
  strategyParams: StrategyParams;
}

export const LlmAndActivePanel = memo(function LlmAndActivePanel({
  replayData,
  isPositionsPanelOpen,
  setIsPositionsPanelOpen,
  activePositions,
  useLLMSetup,
  decisionEngine,
  llmLoading,
  decisionLoading,
  llmRecommendation,
  cancelLLMSetup,
  requestDecisionSetup,
  requestLLMSetup,
  rejectLLMSetup,
  executeLLMSetup,
  positionManagementMode,
  handleLiquidityManualClose,
  strategyParams,
}: LlmAndActivePanelProps) {
  return (
    <>
        {/* ── Active Positions Panel ── */}
        {replayData && (
          <div className="glass-card replay-no-blur flex-shrink-0">
            <button
              type="button"
              onClick={() => setIsPositionsPanelOpen((open) => !open)}
              aria-expanded={isPositionsPanelOpen}
              aria-controls="replay-positions-panel"
              className="flex w-full cursor-pointer select-none caret-transparent items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
            >
              <span className="flex items-center gap-2 text-xl font-bold text-slate-900">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-600 shadow-sm" />
                <Zap size={15} className="shrink-0 text-sky-600" aria-hidden="true" />
                Daftar Posisi
              </span>
              <span className="flex items-center gap-3">
                {activePositions.length > 0 && (
                  <span className="text-xs font-medium text-slate-600">
                    <span className="font-bold text-sky-700">{activePositions.filter(p => !p.is_closed && !p.is_rejected).length}</span> aktif
                    {" • "}
                    <span className="font-bold text-slate-700">{activePositions.filter(p => p.is_closed).length}</span> closed
                    {" • "}
                    <span className="font-bold text-rose-700">{activePositions.filter(p => p.is_rejected).length}</span> rejected
                  </span>
                )}
                <span
                  aria-label={isPositionsPanelOpen ? "Tutup Panel" : "Buka Panel"}
                  title={isPositionsPanelOpen ? "Tutup Panel" : "Buka Panel"}
                  className="flex h-6 w-6 items-center justify-center rounded border border-blue-200 bg-[#F0F6FF]/60 text-slate-500"
                >
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 transition-transform duration-200", isPositionsPanelOpen && "rotate-180")}
                    aria-hidden="true"
                  />
                </span>
              </span>
            </button>

            {isPositionsPanelOpen && (
              <div id="replay-positions-panel" className="mt-4 border-t border-blue-200/70 pt-4">

            {/* ── LLM Trade Setup Recommendation Panel ── */}
            {(useLLMSetup || decisionEngine === "llm" || llmLoading || decisionLoading || llmRecommendation) && (
              <div className="mb-4 rounded-xl border border-purple-200 bg-purple-50/95 p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-purple-200 pb-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-purple-950">
                    <Bot size={16} className="text-purple-700" aria-hidden="true" />
                    <span>LLM Trade Setup ({decisionEngine === "llm" ? "7-Step Reasoning" : "CHoCH & BOS"})</span>
                    {llmRecommendation?.cycle_stage && (
                      <span className={cn(
                        "font-bold px-2 py-0.5 rounded text-[10px]",
                        String(llmRecommendation.cycle_stage).includes("OVEREXTENDED")
                          ? "bg-rose-100 text-rose-800 border border-rose-300"
                          : String(llmRecommendation.cycle_stage).includes("MID_CYCLE")
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : String(llmRecommendation.cycle_stage).includes("REVERSAL") || String(llmRecommendation.cycle_stage).includes("CHOCH")
                          ? "bg-purple-100 text-purple-800 border border-purple-300"
                          : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      )}>
                        {llmRecommendation.cycle_stage}
                      </span>
                    )}
                  </div>
                  {(llmLoading || decisionLoading) && (
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-purple-800 animate-pulse">
                        <Loader2 className="h-4 w-4 animate-spin text-purple-600" />
                        <span>LLM Berpikir & Menganalisis...</span>
                      </span>
                      <button
                        type="button"
                        onClick={cancelLLMSetup}
                        className="rounded-md border border-rose-300 bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-200 transition-colors cursor-pointer"
                        title="Batalkan permintaan rekomendasi LLM"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>

                {!llmRecommendation && !llmLoading && !decisionLoading && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-600 font-medium">
                      Otomatis menganalisis saat CHoCH/BOS terdeteksi, atau minta LLM menentukan Signal, SL, TP, & Lot sekarang.
                    </span>
                    <button
                      type="button"
                      onClick={() => (decisionEngine === "llm" ? requestDecisionSetup() : requestLLMSetup())}
                      className="rounded-md border border-purple-300 bg-purple-600 hover:bg-purple-700 px-3.5 py-1.5 text-xs font-bold text-white transition-all cursor-pointer shadow-sm"
                    >
                      <Brain size={13} className="inline mr-1 -mt-px" aria-hidden="true" />Analisis Sekarang (LLM)
                    </button>
                  </div>
                )}

                {llmRecommendation && (() => {
                  const sigUpper = (llmRecommendation.signal || "HOLD").toUpperCase();
                  const isTradeable = (sigUpper === "BUY" || sigUpper === "SELL") && (llmRecommendation.sl_price ?? llmRecommendation.sl ?? 0) > 0;
                  const isBlocked = sigUpper.includes("BLOCK");

                  return (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                        <div className="rounded-lg bg-white border border-sky-200 p-2.5 shadow-sm">
                          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-0.5">Signal</div>
                          <div className={`font-bold text-sm ${sigUpper === "BUY" ? "text-emerald-700" : sigUpper === "SELL" ? "text-rose-700" : isBlocked ? "text-amber-800" : "text-slate-700"}`}>
                            {sigUpper} ({Math.round((llmRecommendation.confidence ?? 0) * 100)}%)
                          </div>
                        </div>
                        <div className="rounded-lg bg-white border border-sky-200 p-2.5 shadow-sm">
                          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-0.5">Risk %</div>
                          <div className="font-mono font-bold text-amber-800 text-sm">
                            {isTradeable && llmRecommendation.risk_pct ? `${Number(llmRecommendation.risk_pct).toFixed(1)}%` : "-"}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white border border-sky-200 p-2.5 shadow-sm">
                          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-0.5">SL / TP</div>
                          <div className="font-mono text-xs font-semibold flex items-center gap-1">
                            {isTradeable ? (
                              <>
                                <span className="text-rose-700 font-bold">${llmRecommendation.sl_price?.toFixed(2)}</span>
                                <span className="text-slate-400">/</span>
                                <span className="text-emerald-700 font-bold">${llmRecommendation.tp_price?.toFixed(2)}</span>
                              </>
                            ) : (
                              <span className="text-slate-500 font-mono">- / -</span>
                            )}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white border border-sky-200 p-2.5 shadow-sm">
                          <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-0.5">Lot Size</div>
                          <div className="font-mono font-bold text-sky-950 text-sm">
                            {isTradeable ? `${Math.max(0.01, Number(llmRecommendation.lot_size || 0.01)).toFixed(2)} Lot` : "-"}
                          </div>
                        </div>
                      </div>

                      {(() => {
                        const reasoningRaw =
                          llmRecommendation.reasoning ||
                          (llmRecommendation as any).reason ||
                          (llmRecommendation as any).analysis ||
                          (llmRecommendation as any).explanation;
                        const reasoningStr =
                          typeof reasoningRaw === "string"
                            ? reasoningRaw
                            : Array.isArray(reasoningRaw)
                            ? reasoningRaw.join("\n")
                            : typeof reasoningRaw === "object" && reasoningRaw !== null
                            ? Object.entries(reasoningRaw)
                                .map(([k, v]) => `• ${k}: ${v}`)
                                .join("\n")
                            : null;

                        if (!reasoningStr) return null;

                        return (
                          <div className="rounded-lg border border-purple-200 bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-sm">
                            <div className="font-bold text-purple-900 flex items-center gap-1.5 mb-1.5 pb-1 border-b border-purple-100 text-xs">
                              <Lightbulb size={13} className="inline mr-1 -mt-px shrink-0 text-purple-600" aria-hidden="true" /> Analisis & Pertimbangan AI:
                            </div>
                            <div className="whitespace-pre-line text-slate-700 font-sans leading-relaxed text-[11px] space-y-1">
                              {reasoningStr}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2.5 pt-1">
                        {!isTradeable ? (
                          <button
                            type="button"
                            onClick={() => rejectLLMSetup(llmRecommendation.reasoning || `Ditolak oleh LLM (${sigUpper})`)}
                            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-800 transition-colors cursor-pointer active:scale-95 shadow-sm"
                          >
                            <Check size={12} className="inline shrink-0" aria-hidden="true" />
                            <span>Pahami Keputusan ({sigUpper} - Stand Aside)</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={executeLLMSetup}
                              className="flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition-all cursor-pointer shadow-sm active:scale-95"
                            >
                              <Check size={12} className="inline shrink-0" aria-hidden="true" />
                              <span>Eksekusi Trade ({sigUpper})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => rejectLLMSetup("Ditolak oleh User")}
                              className="flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-100 hover:bg-rose-200 px-4 py-2 text-xs font-bold text-rose-800 transition-all cursor-pointer active:scale-95 shadow-sm"
                            >
                              <X size={12} className="inline shrink-0" aria-hidden="true" />
                              <span>Tolak Setup</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {activePositions.length === 0 ? (
              <div className="py-8 text-center text-slate-600 font-medium text-sm bg-sky-50/50 rounded-lg border border-sky-200/80">
                Tidak ada posisi aktif saat ini
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-sky-200/80 shadow-sm">
                <table className="min-w-full divide-y divide-sky-100 bg-white">
                  <thead className="bg-sky-100/70 text-sky-950 text-[11px] font-bold tracking-wider uppercase border-b border-sky-200">
                    <tr>
                      <th className="py-3 px-4 text-left">Ticket</th>
                      <th className="py-3 px-4 text-left">Type</th>
                      <th className="py-3 px-4 text-left">Signal Type</th>
                      <th className="py-3 px-4 text-right">Lot</th>
                      <th className="py-3 px-4 text-right">Entry Price</th>
                      <th className="py-3 px-4 text-right">Current Price</th>
                      <th className="py-3 px-4 text-right">Exit Price</th>
                      <th className="py-3 px-4 text-left">Entry Time</th>
                      <th className="py-3 px-4 text-left">Close Time</th>
                      <th className="py-3 px-4 text-right">SL (Orig → Curr)</th>
                      <th className="py-3 px-4 text-right">TP (Orig → Curr)</th>
                      <th className="py-3 px-4 text-left">Triggers (BE | TP-Ex)</th>
                      <th className="py-3 px-4 text-left">Reject Reason</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Floating PnL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100 text-slate-900 text-xs font-medium">
                    {[...activePositions]
                      .sort((a, b) => getTimestampSeconds(b.entry_time) - getTimestampSeconds(a.entry_time))
                      .map((pos) => {
                      const isWin = pos.pnl >= 0;
                      const isBuy = pos.type === "BUY";
                      const isClosed = pos.is_closed === true;
                      const isRejected = pos.is_rejected === true;
                      const signalType = pos.entry_time == null
                        ? ""
                        : getEntryStructureInfo(pos.entry_time, replayData.structures, pos.type).latestType;

                      const hasSLChanged = Boolean(pos.sl && pos.original_sl && Math.abs(pos.sl - pos.original_sl) > 0.01);
                      const hasTPChanged = Boolean(pos.tp && pos.original_tp && Math.abs(pos.tp - pos.original_tp) > 0.01);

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
                        <tr
                          key={`${pos.ticket}-${pos.entry_time ?? "unknown"}-${pos.is_rejected ? "rejected" : "trade"}`}
                          className={rowBg}
                        >
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-700">#{pos.ticket}</td>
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
                          <td className="py-3.5 px-4">
                            {signalType ? (
                              <span className={cn(
                                "inline-block rounded border px-2 py-0.5 text-[10px] font-bold tracking-wider",
                                signalType === "CHOCH"
                                  ? "border-purple-300 bg-purple-100 text-purple-800"
                                  : "border-amber-300 bg-amber-100 text-amber-900"
                              )}>
                                {signalType}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">{pos.lot_size.toFixed(2)}</td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">${pos.entry_price.toFixed(2)}</td>
                          <td className={cn("py-3.5 px-4 text-right font-mono font-bold", isClosed ? "text-slate-600" : "text-slate-900")}>
                            {isRejected ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <>
                                {isClosed ? (
                                  pos.close_reason === "24H_FORCE" ? (
                                    <span className="text-[10px] text-amber-800 font-bold">24h: </span>
                                  ) : pos.close_reason === "PROFIT_TARGET" ? (
                                    <span className="text-[10px] text-sky-800 font-bold">Target: </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-500">Exit: </span>
                                  )
                                ) : null}
                                ${pos.current_price.toFixed(2)}
                              </>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-700">
                            {isClosed && pos.exit_price != null ? `$${pos.exit_price.toFixed(2)}` : <span className="text-slate-400">-</span>}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[10px] text-slate-600 font-medium whitespace-nowrap">
                            {pos.entry_time == null
                              ? "-"
                              : `${new Date(pos.entry_time * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[10px] text-slate-600 font-medium whitespace-nowrap">
                            {isClosed && pos.exit_time != null
                              ? `${new Date(pos.exit_time * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`
                              : <span className="text-slate-400">-</span>}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono">
                            {hasSLChanged ? (
                              <span className="flex items-center justify-end gap-1.5">
                                <span className="text-slate-500">${pos.original_sl.toFixed(2)}</span>
                                <ArrowRight size={10} className="text-slate-400" />
                                <span className="text-rose-700 font-bold">${pos.sl.toFixed(2)}</span>
                                {isClosed && pos.close_reason === "SL" && (
                                  <span className="ml-1 text-[9px] px-1.5 py-0.5 bg-rose-100 text-rose-800 font-bold rounded border border-rose-300">
                                    Hit SL
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="flex items-center justify-end gap-1.5">
                                <span className="text-slate-600 font-medium">${pos.original_sl ? pos.original_sl.toFixed(2) : "-"}</span>
                                {isClosed && pos.close_reason === "SL" && (
                                  <span className="ml-1 text-[9px] px-1.5 py-0.5 bg-rose-100 text-rose-800 font-bold rounded border border-rose-300">
                                    Hit SL
                                  </span>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono">
                            {(() => {
                              const tpNumber = pos.tp_history?.length || (pos.expansion_count ? pos.expansion_count + 1 : 1);
                              const tpBadge = isClosed ? (
                                pos.close_reason === "TP" ? (
                                  <span className="ml-1 text-[9px] px-1.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded border border-emerald-300">
                                    Hit TP {tpNumber}
                                  </span>
                                ) : pos.close_reason === "24H_FORCE" ? (
                                  <span className="ml-1 text-[9px] px-1.5 py-0.5 bg-amber-100 text-amber-900 font-bold rounded border border-amber-300">
                                    Hit 24h
                                  </span>
                                ) : pos.close_reason === "PROFIT_TARGET" ? (
                                  <span className="ml-1 text-[9px] px-1.5 py-0.5 bg-sky-100 text-sky-900 font-bold rounded border border-sky-300">
                                    Hit Target USD
                                  </span>
                                ) : null
                              ) : null;

                              if (pos.tp_history && pos.tp_history.length > 1) {
                                return (
                                  <div className="flex flex-wrap items-center justify-end gap-1">
                                    {pos.tp_history.map((val: number, idx: number) => {
                                      const isLast = idx === pos.tp_history.length - 1;
                                      return (
                                        <span key={idx} className="inline-flex items-center gap-1">
                                          {idx > 0 && <ArrowRight size={10} className="text-slate-400" />}
                                          <span className={isLast ? "text-emerald-700 font-bold" : "text-slate-500"}>
                                            ${val.toFixed(2)}
                                          </span>
                                        </span>
                                      );
                                    })}
                                    {tpBadge}
                                  </div>
                                );
                              }

                              if (hasTPChanged) {
                                return (
                                  <span className="flex items-center justify-end gap-1.5">
                                    <span className="text-slate-500">${pos.original_tp.toFixed(2)}</span>
                                    <ArrowRight size={10} className="text-slate-400" />
                                    <span className="text-emerald-700 font-bold">${pos.tp.toFixed(2)}</span>
                                    {tpBadge}
                                  </span>
                                );
                              }

                              return (
                                <span className="flex items-center justify-end gap-1.5">
                                  <span className="text-slate-600 font-medium">${pos.original_tp ? pos.original_tp.toFixed(2) : "-"}</span>
                                  {tpBadge}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4 text-left font-mono text-[10px] space-y-0.5">
                            {isRejected ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <>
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
                              </>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-[10px] font-medium text-rose-700">{pos.reject_reason || "-"}</td>
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex flex-col items-center gap-1.5">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all duration-300 ${badgeClass}`}>
                                {pos.status}
                              </span>
                              {positionManagementMode === "liquidity" && !isClosed && !isRejected && (
                                <button type="button" onClick={() => handleLiquidityManualClose(pos)}
                                  className="cursor-pointer rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[9px] font-bold text-rose-700 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                  aria-label={`Close manual posisi ${pos.ticket}`}>
                                  Close
                                </button>
                              )}
                            </div>
                          </td>
                          <td className={cn(
                            "py-3.5 px-4 text-right font-mono font-bold text-sm",
                            isRejected ? "text-slate-500" : isWin ? "text-emerald-700" : "text-rose-700"
                          )}>
                            {isWin && !isRejected ? "+" : ""}${pos.pnl.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {(() => {
                    const executedPositions = activePositions.filter(p => !p.is_rejected);
                    const closedPositions = executedPositions.filter(p => p.is_closed);
                    const openPositions = executedPositions.filter(p => !p.is_closed);
                    const rejectedPositions = activePositions.filter(p => p.is_rejected);

                    const totalLots = executedPositions.reduce((sum, p) => sum + (p.lot_size || 0), 0);
                    const totalPnL = executedPositions.reduce((sum, p) => sum + (p.pnl || 0), 0);
                    const realizedPnL = closedPositions.reduce((sum, p) => sum + (p.pnl || 0), 0);

                    const wins = closedPositions.filter(p => p.pnl > 0).length;
                    const losses = closedPositions.filter(p => p.pnl < 0).length;
                    const winRate = (wins + losses) > 0 ? ((wins / (wins + losses)) * 100).toFixed(1) : "0.0";
                    const isNetWin = totalPnL >= 0;

                    return (
                      <tfoot className="border-t-2 border-sky-300 bg-sky-50/90 font-bold text-xs text-slate-900">
                        <tr>
                          <td colSpan={4} className="py-3 px-4 text-left font-bold text-sky-950">
                            <div className="flex items-center gap-2">
                              <span className="text-sky-900"><BarChart3 size={13} className="inline mr-1 -mt-px" aria-hidden="true" />TOTAL REKAPITULASI:</span>
                              <span className="text-[11px] font-medium text-slate-600">
                                ({executedPositions.length} Dieksekusi • {rejectedPositions.length} Ditolak)
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-sky-950">
                            {totalLots.toFixed(2)}
                          </td>
                          <td colSpan={7} className="py-3 px-4 text-right font-mono text-[11px] text-slate-600">
                            <span>Win Rate: </span>
                            <span className="text-emerald-700 font-bold">{winRate}%</span>
                            <span className="mx-2">•</span>
                            <span>Realized: </span>
                            <span className={realizedPnL >= 0 ? "text-emerald-700 font-bold" : "text-rose-700 font-bold"}>
                              {realizedPnL >= 0 ? "+" : ""}${realizedPnL.toFixed(2)}
                            </span>
                          </td>
                          <td className={`py-3 px-4 text-right font-mono font-bold text-base ${isNetWin ? "text-emerald-700" : "text-rose-700"}`}>
                            {isNetWin ? "+" : ""}${totalPnL.toFixed(2)}
                          </td>
                        </tr>
                      </tfoot>
                    );
                  })()}
                </table>
              </div>
            )}

            {/* ── Summary Performance Cards Deck ── */}
            {activePositions.length > 0 && (() => {
              const executedPositions = activePositions.filter(p => !p.is_rejected);
              const closedPositions = executedPositions.filter(p => p.is_closed);
              const openPositions = executedPositions.filter(p => !p.is_closed);
              const rejectedPositions = activePositions.filter(p => p.is_rejected);

              const totalLots = executedPositions.reduce((sum, p) => sum + (p.lot_size || 0), 0);
              const totalPnL = executedPositions.reduce((sum, p) => sum + (p.pnl || 0), 0);

              const wins = closedPositions.filter(p => p.pnl > 0).length;
              const losses = closedPositions.filter(p => p.pnl < 0).length;
              const winRate = (wins + losses) > 0 ? ((wins / (wins + losses)) * 100).toFixed(1) : "0.0";
              const isNetWin = totalPnL >= 0;
              const initialBal = strategyParams.initial_balance ?? 1000;
              const finalEquity = initialBal + totalPnL;

              return (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-sky-200 bg-white p-3.5 shadow-sm">
                    <div className="text-[10px] uppercase tracking-wider text-slate-600 font-bold mb-1">
                      <Target size={13} className="inline mr-1 -mt-px shrink-0 text-sky-600" aria-hidden="true" />Total Posisi
                    </div>
                    <div className="flex items-baseline gap-1.5 font-bold text-lg text-slate-900 font-mono">
                      <span>{activePositions.length}</span>
                      <span className="text-xs font-medium text-slate-500">Trade</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600 flex items-center gap-1.5 font-medium">
                      <span className="text-emerald-700 font-bold">{wins}W</span>
                      <span>•</span>
                      <span className="text-rose-700 font-bold">{losses}L</span>
                      <span>•</span>
                      <span className="text-slate-600">{openPositions.length} Open</span>
                      {rejectedPositions.length > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-rose-700 font-bold">{rejectedPositions.length} Rej</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-sky-200 bg-white p-3.5 shadow-sm">
                    <div className="text-[10px] uppercase tracking-wider text-slate-600 font-bold mb-1">
                      <BarChart3 size={13} className="inline mr-1 -mt-px shrink-0 text-sky-600" aria-hidden="true" />Win Rate
                    </div>
                    <div className="flex items-baseline gap-1.5 font-bold text-lg text-emerald-700 font-mono">
                      <span>{winRate}%</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600 font-medium">
                      {wins} Menang dari {wins + losses} Posisi Closed
                    </div>
                  </div>

                  <div className="rounded-xl border border-sky-200 bg-white p-3.5 shadow-sm">
                    <div className="text-[10px] uppercase tracking-wider text-slate-600 font-bold mb-1">
                      <Package size={13} className="inline mr-1 -mt-px shrink-0 text-sky-600" aria-hidden="true" />Volume Lot
                    </div>
                    <div className="flex items-baseline gap-1.5 font-bold text-lg text-sky-950 font-mono">
                      <span>{totalLots.toFixed(2)}</span>
                      <span className="text-xs font-medium text-slate-500">Lot</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600 font-medium">
                      Rata-rata: {executedPositions.length > 0 ? (totalLots / executedPositions.length).toFixed(2) : "0.00"} Lot/Trade
                    </div>
                  </div>

                  <div className={cn(
                    "rounded-xl border p-3.5 shadow-sm bg-white",
                    isNetWin
                      ? "border-emerald-300"
                      : "border-rose-300"
                  )}>
                    <div className="text-[10px] uppercase tracking-wider text-slate-600 font-bold mb-1">
                      <Wallet size={13} className="inline mr-1 -mt-px shrink-0 text-sky-600" aria-hidden="true" />Total Net Profit
                    </div>
                    <div className={cn(
                      "flex items-baseline gap-1.5 font-bold text-lg font-mono",
                      isNetWin ? "text-emerald-700" : "text-rose-700"
                    )}>
                      <span>{isNetWin ? "+" : ""}${totalPnL.toFixed(2)}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600 flex items-center justify-between font-medium">
                      <span>Saldo Akhir:</span>
                      <span className="font-mono font-bold text-slate-950">${finalEquity.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              );
            })()}
              </div>
            )}
          </div>
        )}
    </>
  );
});
