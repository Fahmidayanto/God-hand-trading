// Strategy Settings & Parameters panel for the MT5 Replay module (moved verbatim from replay.tsx).
import { memo, type Dispatch, type RefObject, type SetStateAction } from "react";
import {
  ArrowRight,
  Bot,
  Brain,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  MapPin,
  Scale,
  Settings,
  Tag,
  Target,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { FairValueGapPrimitive } from "@/components/valuecell/charts/fvg-primitive";
import type { LiquidityLevelsPrimitive } from "@/components/valuecell/charts/liquidity-levels-primitive";
import type { LiquidityPoolsPrimitive } from "@/components/valuecell/charts/liquidity-pools-primitive";
import type { SupplyDemandPrimitive } from "@/components/valuecell/charts/supply-demand-primitive";
import type { ContinuationStrengthResult, ContinuationTrendStatus } from "../../continuation-strength";
import type { ExitTargetObserverResult } from "../../exit-target-observer";
import { getTimestampSeconds } from "../../replay-engine";
import type {
  EntryFilterParams,
  ReplayCandle,
  ReplayData,
  ReplayExecutionMode,
  StrategyParams,
} from "../../replay-engine";
import type { LiquidityTargetToggles } from "../types";
import {
  EntryToggle,
  SlideOnOffToggle,
  StructureSchemaMap,
  StrategyTooltip,
} from "./ReplayPrimitives";

interface PositionManagementComparisonStat {
  netProfit: number;
  wins: number;
  losses: number;
  winRate: number;
  threeBrainExits: number;
}

export interface StrategySettingsPanelProps {
  replayData: ReplayData | null;
  isStrategyPanelOpen: boolean;
  setIsStrategyPanelOpen: Dispatch<SetStateAction<boolean>>;
  positionManagementMode: ReplayExecutionMode;
  setPositionManagementMode: Dispatch<SetStateAction<ReplayExecutionMode>>;
  positionManagementComparison: {
    original: PositionManagementComparisonStat;
    threeBrain: PositionManagementComparisonStat;
    liquidity: PositionManagementComparisonStat;
    deltaNetProfit: number;
    deltaWinRate: number;
  } | null;
  liquidityTargetToggles: LiquidityTargetToggles;
  setLiquidityTargetToggles: Dispatch<SetStateAction<LiquidityTargetToggles>>;
  strategyParameterSlide: 0 | 1;
  setStrategyParameterSlide: Dispatch<SetStateAction<0 | 1>>;
  activeStrategyBrain: 1 | 2 | 3;
  setActiveStrategyBrain: Dispatch<SetStateAction<1 | 2 | 3>>;
  decisionEngine: "rule" | "llm" | "off";
  setDecisionEngine: Dispatch<SetStateAction<"rule" | "llm" | "off">>;
  useLLMSetup: boolean;
  setUseLLMSetup: Dispatch<SetStateAction<boolean>>;
  setAutoDecisionEnabled: Dispatch<SetStateAction<boolean>>;
  isAutoDecisionActive: boolean;
  continuationObserverEnabled: boolean;
  setContinuationObserverEnabled: Dispatch<SetStateAction<boolean>>;
  exitTargetObserverEnabled: boolean;
  setExitTargetObserverEnabled: Dispatch<SetStateAction<boolean>>;
  exitTargetObserver: ExitTargetObserverResult | null;
  observerPosition: any;
  observerStructureAligned: boolean | null;
  continuationStrength: ContinuationStrengthResult | null;
  continuationTrend: { scores: number[]; status: ContinuationTrendStatus; change: number } | null;
  currentCandle: ReplayCandle | undefined;
  strategyParams: StrategyParams;
  setStrategyParams: Dispatch<SetStateAction<StrategyParams>>;
  entryFilterParams: EntryFilterParams;
  setEntryFilterParams: Dispatch<SetStateAction<EntryFilterParams>>;
  isMa20Visible: boolean;
  setIsMa20Visible: Dispatch<SetStateAction<boolean>>;
  isMa50Visible: boolean;
  setIsMa50Visible: Dispatch<SetStateAction<boolean>>;
  supplyDemandPrimitiveRef: RefObject<SupplyDemandPrimitive | null>;
  liquidityPoolsPrimitiveRef: RefObject<LiquidityPoolsPrimitive | null>;
  clearSwingPrimitiveRef: RefObject<LiquidityPoolsPrimitive | null>;
  fvgPrimitiveRef: RefObject<FairValueGapPrimitive | null>;
  liquidityLevelsPrimitiveRef: RefObject<LiquidityLevelsPrimitive | null>;
  atrPeriodInput: string;
  setAtrPeriodInput: Dispatch<SetStateAction<string>>;
  atrSlMultInput: string;
  setAtrSlMultInput: Dispatch<SetStateAction<string>>;
  atrTpMultInput: string;
  setAtrTpMultInput: Dispatch<SetStateAction<string>>;
  baseRefPriceInput: string;
  setBaseRefPriceInput: Dispatch<SetStateAction<string>>;
  beTriggerInput: string;
  setBeTriggerInput: Dispatch<SetStateAction<string>>;
  beBufferInput: string;
  setBeBufferInput: Dispatch<SetStateAction<string>>;
  initialBalanceInput: string;
  setInitialBalanceInput: Dispatch<SetStateAction<string>>;
  initialTpDistInput: string;
  setInitialTpDistInput: Dispatch<SetStateAction<string>>;
  lotSizeInput: string;
  setLotSizeInput: Dispatch<SetStateAction<string>>;
  trailingDistanceInput: string;
  setTrailingDistanceInput: Dispatch<SetStateAction<string>>;
  tpTriggerInput: string;
  setTpTriggerInput: Dispatch<SetStateAction<string>>;
  tpEkspansiInput: string;
  setTpEkspansiInput: Dispatch<SetStateAction<string>>;
  maxEkspansiInput: string;
  setMaxEkspansiInput: Dispatch<SetStateAction<string>>;
  slSafetyBufferInput: string;
  setSlSafetyBufferInput: Dispatch<SetStateAction<string>>;
  minSlDistInput: string;
  setMinSlDistInput: Dispatch<SetStateAction<string>>;
  maxSlDistInput: string;
  setMaxSlDistInput: Dispatch<SetStateAction<string>>;
  profitTargetExitInput: string;
  setProfitTargetExitInput: Dispatch<SetStateAction<string>>;
  maxBosCycleInput: string;
  setMaxBosCycleInput: Dispatch<SetStateAction<string>>;
}

export const StrategySettingsPanel = memo(function StrategySettingsPanel({
  replayData,
  isStrategyPanelOpen,
  setIsStrategyPanelOpen,
  positionManagementMode,
  setPositionManagementMode,
  positionManagementComparison,
  liquidityTargetToggles,
  setLiquidityTargetToggles,
  strategyParameterSlide,
  setStrategyParameterSlide,
  activeStrategyBrain,
  setActiveStrategyBrain,
  decisionEngine,
  setDecisionEngine,
  useLLMSetup,
  setUseLLMSetup,
  setAutoDecisionEnabled,
  isAutoDecisionActive,
  continuationObserverEnabled,
  setContinuationObserverEnabled,
  exitTargetObserverEnabled,
  setExitTargetObserverEnabled,
  exitTargetObserver,
  observerPosition,
  observerStructureAligned,
  continuationStrength,
  continuationTrend,
  currentCandle,
  strategyParams,
  setStrategyParams,
  entryFilterParams,
  setEntryFilterParams,
  isMa20Visible,
  setIsMa20Visible,
  isMa50Visible,
  setIsMa50Visible,
  supplyDemandPrimitiveRef,
  liquidityPoolsPrimitiveRef,
  clearSwingPrimitiveRef,
  fvgPrimitiveRef,
  liquidityLevelsPrimitiveRef,
  atrPeriodInput,
  setAtrPeriodInput,
  atrSlMultInput,
  setAtrSlMultInput,
  atrTpMultInput,
  setAtrTpMultInput,
  baseRefPriceInput,
  setBaseRefPriceInput,
  beTriggerInput,
  setBeTriggerInput,
  beBufferInput,
  setBeBufferInput,
  initialBalanceInput,
  setInitialBalanceInput,
  initialTpDistInput,
  setInitialTpDistInput,
  lotSizeInput,
  setLotSizeInput,
  trailingDistanceInput,
  setTrailingDistanceInput,
  tpTriggerInput,
  setTpTriggerInput,
  tpEkspansiInput,
  setTpEkspansiInput,
  maxEkspansiInput,
  setMaxEkspansiInput,
  slSafetyBufferInput,
  setSlSafetyBufferInput,
  minSlDistInput,
  setMinSlDistInput,
  maxSlDistInput,
  setMaxSlDistInput,
  profitTargetExitInput,
  setProfitTargetExitInput,
  maxBosCycleInput,
  setMaxBosCycleInput,
}: StrategySettingsPanelProps) {
  return (
    <>
        {/* â”€â”€ Strategy Settings & Parameters â”€â”€ */}
        {replayData && (
          <section className="flex-shrink-0 rounded-xl border border-blue-200/80 bg-white/70 p-5 shadow-[0_8px_32px_rgba(0,0,0,.28)]">
            <button
              type="button"
              onClick={() => setIsStrategyPanelOpen((open) => !open)}
              aria-expanded={isStrategyPanelOpen}
              className="flex w-full cursor-pointer items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
            >
              <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-cyan-500/25 bg-cyan-500/10 text-cyan-400">
                  <Settings className="h-4 w-4" />
                </span>
                Strategy Settings &amp; Parameters
              </span>
              <span className="flex items-center gap-1.5 rounded border border-blue-200 bg-[#F0F6FF]/60 px-2 py-1 text-[10px] font-semibold text-slate-500">
                {isStrategyPanelOpen ? "Tutup Panel" : "Buka Panel"}
                <ChevronDown
                  className={cn("h-3 w-3 transition-transform duration-200", isStrategyPanelOpen && "rotate-180")}
                  aria-hidden="true"
                />
              </span>
            </button>

            {isStrategyPanelOpen && (
              <div className="mt-5 border-t border-blue-200/70 pt-5">
                <div className="mb-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Position Management Mode</div>
                    <p className="mt-1 text-[10px] leading-relaxed text-slate-600">
                      {positionManagementMode === "original"
                        ? "Parameter Asli mengendalikan breakeven, trailing SL, TP expansion, dan force close."
                        : positionManagementMode === "three-brain"
                          ? "Three-Brain mengendalikan protect, target extension, dan exit berdasarkan evaluasi per candle."
                          : "Engine Liquidity memakai entry dan SL Parameter Asli. Target liquidity hanya visual; close profit dilakukan manual."}
                    </p>
                  </div>
                  <div className="flex rounded-md border border-slate-300 bg-white p-1" role="radiogroup" aria-label="Position management mode">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={positionManagementMode === "original"}
                      onClick={() => setPositionManagementMode("original")}
                      className={cn(
                        "cursor-pointer rounded px-3 py-2 text-left text-[10px] font-bold transition",
                        positionManagementMode === "original"
                          ? "bg-slate-900 text-white shadow-sm"
                          : "text-slate-500 hover:bg-slate-100"
                      )}
                    >
                      <span className="block">Parameter Asli</span>
                      <span className={cn("block text-[8px] font-medium", positionManagementMode === "original" ? "text-slate-300" : "text-slate-400")}>Original Engine</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={positionManagementMode === "three-brain"}
                      onClick={() => setPositionManagementMode("three-brain")}
                      className={cn(
                        "cursor-pointer rounded px-3 py-2 text-left text-[10px] font-bold transition",
                        positionManagementMode === "three-brain"
                          ? "bg-violet-700 text-white shadow-sm"
                          : "text-slate-500 hover:bg-violet-50 hover:text-violet-700"
                      )}
                    >
                      <span className="block">Three-Brain</span>
                      <span className={cn("block text-[8px] font-medium", positionManagementMode === "three-brain" ? "text-violet-200" : "text-violet-500")}>Execution Engine</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={positionManagementMode === "liquidity"}
                      onClick={() => setPositionManagementMode("liquidity")}
                      className={cn(
                        "cursor-pointer rounded px-3 py-2 text-left text-[10px] font-bold transition",
                        positionManagementMode === "liquidity"
                          ? "bg-cyan-700 text-white shadow-sm"
                          : "text-slate-500 hover:bg-cyan-50 hover:text-cyan-700"
                      )}
                    >
                      <span className="block">Engine Liquidity</span>
                      <span className={cn("block text-[8px] font-medium", positionManagementMode === "liquidity" ? "text-cyan-100" : "text-cyan-600")}>Target Probability</span>
                    </button>
                  </div>
                </div>
                {positionManagementMode === "liquidity" && (
                  <div className="mb-4 rounded-lg border border-cyan-200 bg-cyan-50/50 p-3">
                    <div className="mb-2 text-[10px] font-bold uppercase text-cyan-900">Sumber Target Aktif</div>
                    <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
                      {([
                        ["PDH / PDL", "pdhPdl"], ["PWH / PWL", "pwhPwl"], ["Session High / Low", "session"],
                        ["EQH / EQL", "equalHighLow"], ["Clear Swing", "clearSwing"], ["Imbalance / FVG", "fvg"],
                      ] as const).map(([label, key]) => (
                        <EntryToggle key={key} label={label} checked={liquidityTargetToggles[key]}
                          onChange={() => setLiquidityTargetToggles((previous) => ({ ...previous, [key]: !previous[key] }))} />
                      ))}
                    </div>
                  </div>
                )}
                {positionManagementComparison && (
                  <div className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                    {([
                      ["Parameter Asli", positionManagementComparison.original, "slate", "original"],
                      ["Three-Brain", positionManagementComparison.threeBrain, "violet", "three-brain"],
                      ["Engine Liquidity", positionManagementComparison.liquidity, "cyan", "liquidity"],
                    ] as const).map(([label, result, tone, mode]) => (
                      <div
                        key={label}
                        className={cn(
                          "rounded-md border bg-white p-3",
                          tone === "violet" ? "border-violet-200" : tone === "cyan" ? "border-cyan-200" : "border-slate-200"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-slate-700">{label}</span>
                          <span className={cn(
                            "rounded px-1.5 py-0.5 text-[8px] font-bold uppercase",
                            positionManagementMode === mode
                              ? tone === "violet" ? "bg-violet-100 text-violet-700" : tone === "cyan" ? "bg-cyan-100 text-cyan-700" : "bg-slate-200 text-slate-700"
                              : "bg-slate-100 text-slate-400"
                          )}>
                            {positionManagementMode === mode ? "Active" : "Compared"}
                          </span>
                        </div>
                        <div className={cn(
                          "mt-2 font-mono text-lg font-black",
                          result.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                        )}>
                          {result.netProfit >= 0 ? "+" : ""}{result.netProfit.toFixed(2)} USD
                        </div>
                        <div className="mt-1 text-[9px] font-medium text-slate-500">
                          Win rate {result.winRate.toFixed(1)}% | {result.wins}W / {result.losses}L
                        </div>
                        {tone === "violet" && (
                          <div className="mt-1 text-[9px] font-semibold text-violet-700">
                            {result.threeBrainExits} guarded exit Otak 3
                          </div>
                        )}
                      </div>
                    ))}
                    <div className={cn(
                      "flex min-h-20 flex-col justify-center rounded-md border p-3",
                      positionManagementComparison.deltaNetProfit >= 0
                        ? "border-emerald-200 bg-emerald-50"
                        : "border-rose-200 bg-rose-50"
                    )}>
                      <div className="text-[9px] font-bold uppercase text-slate-500">Three-Brain Delta</div>
                      <div className={cn(
                        "mt-1 font-mono text-base font-black",
                        positionManagementComparison.deltaNetProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                      )}>
                        {positionManagementComparison.deltaNetProfit >= 0 ? "+" : ""}{positionManagementComparison.deltaNetProfit.toFixed(2)} USD
                      </div>
                    </div>
                    <div className={cn(
                      "flex min-h-20 flex-col justify-center rounded-md border p-3",
                      positionManagementComparison.deltaWinRate >= 0
                        ? "border-emerald-200 bg-emerald-50"
                        : "border-rose-200 bg-rose-50"
                    )}>
                      <div className="text-[9px] font-bold uppercase text-slate-500">Win Rate Delta</div>
                      <div className={cn(
                        "mt-1 font-mono text-base font-black",
                        positionManagementComparison.deltaWinRate >= 0 ? "text-emerald-700" : "text-rose-700"
                      )}>
                        {positionManagementComparison.deltaWinRate >= 0 ? "+" : ""}{positionManagementComparison.deltaWinRate.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                )}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-[#F0F6FF]/70 p-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStrategyParameterSlide(0)}
                      disabled={strategyParameterSlide === 0}
                      aria-label="Buka slide parameter sebelumnya"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-blue-200 bg-white text-slate-700 transition hover:border-cyan-400 hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrategyParameterSlide(1)}
                      disabled={strategyParameterSlide === 1}
                      aria-label="Buka slide parameter berikutnya"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-blue-200 bg-white text-slate-700 transition hover:border-cyan-400 hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="font-mono text-[10px] font-bold text-slate-500">
                      {strategyParameterSlide + 1} / 2
                    </span>
                  </div>
                  <div className="flex rounded-md border border-blue-200 bg-white p-1" role="tablist" aria-label="Slide strategy parameters">
                    {(["Parameter Asli", "Three-Brain"] as const).map((label, index) => (
                      <button
                        key={label}
                        type="button"
                        role="tab"
                        aria-selected={strategyParameterSlide === index}
                        onClick={() => setStrategyParameterSlide(index as 0 | 1)}
                        className={cn(
                          "cursor-pointer rounded px-3 py-1.5 text-[10px] font-bold transition",
                          strategyParameterSlide === index
                            ? "bg-blue-600 text-white shadow-sm"
                            : "text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {strategyParameterSlide === 0 ? (
                  <div className="space-y-3" role="tabpanel" aria-label="Parameter strategi asli">
                  <div className="flex items-center gap-1.5 border-b border-blue-200/50 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <Target className="h-3.5 w-3.5 text-fuchsia-400" />
                    Trend &amp; Cycle Schema Map
                  </div>
                  <StructureSchemaMap params={entryFilterParams} />
                  <div className="grid border-t border-blue-200/50 lg:grid-cols-2">
                    {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
                    {/* â”€â”€ KOLOM KIRI: ENTRY, FILTER & AI ANALYSIS â”€â”€ */}
                    {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
                    <div className="divide-y divide-slate-800/50 py-2 lg:pr-5">
                      {/* 1. Entry Settings & Structure */}
                      <div className="px-1 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Entry Settings &amp; Structure
                      </div>
                      <EntryToggle
                        label="CHoCH Entries"
                        description="Change of Character patterns"
                        checked={entryFilterParams.entry_choch}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_choch: !prev.entry_choch }))}
                        disabled={isAutoDecisionActive}
                        disabledReason={isAutoDecisionActive ? "Nonaktif â€” LLM auto-thinking aktif" : undefined}
                      />
                      <EntryToggle
                        label="BOS Cycle 1 Entries"
                        description="First BOS after CHoCH"
                        checked={entryFilterParams.entry_bos}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_bos: !prev.entry_bos }))}
                        disabled={isAutoDecisionActive}
                        disabledReason={isAutoDecisionActive ? "Nonaktif â€” LLM auto-thinking aktif" : undefined}
                      />
                      <EntryToggle
                        label="BOS Cycle 2+ Entries"
                        description="Second and subsequent BOS cycles"
                        checked={entryFilterParams.entry_bos_cycle_2_plus}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_bos_cycle_2_plus: !prev.entry_bos_cycle_2_plus }))}
                        disabled={isAutoDecisionActive}
                        disabledReason={isAutoDecisionActive ? "Nonaktif â€” LLM auto-thinking aktif" : undefined}
                      />
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Max Cycle BOS</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">0 means unlimited cycles</span>
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          aria-label="Max Cycle BOS"
                          value={maxBosCycleInput}
                          onChange={(event) => {
                            const digits = event.target.value.replace(/\D/g, "");
                            const normalized = digits === "" ? "" : String(Number(digits));
                            setMaxBosCycleInput(normalized);
                            if (normalized === "") return;
                            const value = Number(normalized);
                            setEntryFilterParams((prev) => ({ ...prev, max_bos_cycle: value }));
                          }}
                          onBlur={() => {
                            if (maxBosCycleInput !== "") return;
                            setMaxBosCycleInput("0");
                            setEntryFilterParams((prev) => ({ ...prev, max_bos_cycle: 0 }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>

                      {/* 2. EA Trend & Entry Filters */}
                      <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        EA Trend &amp; Entry Filters
                      </div>
                      <EntryToggle
                        label="H1 EMA200 Filter"
                        description="H1 close must be above/below EMA200 by trade direction"
                        checked={entryFilterParams.h1_ema200_filter}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, h1_ema200_filter: !prev.h1_ema200_filter }))}
                      />
                      <EntryToggle
                        label="H4 EMA Filter"
                        description="H4 EMA trend with EA gap threshold"
                        checked={entryFilterParams.h4_ema_filter}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, h4_ema_filter: !prev.h4_ema_filter }))}
                      />
                      <EntryToggle
                        label="EMA Slope Filter"
                        description="M15 EMA200 must move in the trade direction"
                        checked={entryFilterParams.ema_slope_filter}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, ema_slope_filter: !prev.ema_slope_filter }))}
                      />
                      <EntryToggle
                        label="Body Ratio Filter"
                        description="M15 candle body must be at least 40% of its range"
                        checked={entryFilterParams.body_ratio_filter}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, body_ratio_filter: !prev.body_ratio_filter }))}
                      />
                      <EntryToggle
                        label="Session Filter"
                        description="Block entries recorded at 01:00 UTC"
                        checked={entryFilterParams.session_filter}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, session_filter: !prev.session_filter }))}
                      />
                      <EntryToggle
                        label=" EMA Stretch Filter"
                        description="Peringatkan/HOLD jika jarak harga >3.5x ATR dari M15 EMA200"
                        checked={entryFilterParams.ema_stretch_filter}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, ema_stretch_filter: !prev.ema_stretch_filter }))}
                      />
                      <EntryToggle
                        label=" BOS Cycle Stage Filter"
                        description="Peringatkan/HOLD jika sudah mencapai BOS ke-4+ berturut-turut tanpa pullback"
                        checked={entryFilterParams.bos_cycle_filter}
                        onChange={() => setEntryFilterParams((prev) => ({ ...prev, bos_cycle_filter: !prev.bos_cycle_filter }))}
                      />

                      {/* 3. Mesin Keputusan & AI Analysis */}
                      <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Mesin Keputusan &amp; AI Analysis
                      </div>
                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-cyan-300">
                            <Settings size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />SmartRule Engine
                            <StrategyTooltip
                              fungsi="Menggunakan aturan baku Smart Money Concepts (SMC) dan filter teknikal deterministik secara instan tanpa memanggil AI."
                              contoh="Entry otomatis dievaluasi berdasarkan break struktur CHoCH/BOS dan filter EMA200."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Eksekusi deterministik cepat berbasis aturan indikator &amp; filter
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={decisionEngine === "rule"}
                          aria-label="Aktifkan SmartRule Engine"
                          onClick={() => {
                            setDecisionEngine((prev) => (prev === "rule" ? "off" as any : "rule"));
                          }}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
                            decisionEngine === "rule" ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              decisionEngine === "rule" ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-purple-300">
                            <Brain size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />LLM 7-Step Reasoning
                            <StrategyTooltip
                              fungsi="AI melakukan analisis kontekstual mendalam melalui 7 tahapan: Regime, Structure, Catalyst, Risk Asymmetry, Path Dependency, Decision, & Invalidation."
                              contoh="Menganalisis multi-timeframe M15/H1/H4 dan memberikan justifikasi komprehensif sebelum merumuskan trade setup."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Analisis institusional mendalam 7 langkah berbasis AI multi-tier
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={decisionEngine === "llm"}
                          aria-label="Aktifkan LLM 7-Step Reasoning"
                          onClick={() => {
                            setDecisionEngine((prev) => (prev === "llm" ? "off" as any : "llm"));
                          }}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70",
                            decisionEngine === "llm" ? "border-purple-400/50 bg-purple-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              decisionEngine === "llm" ? "translate-x-4 bg-purple-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-purple-300">
                            <Bot size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Gunakan LLM untuk SL/TP/Lot
                            <StrategyTooltip
                              fungsi="Saat terdeteksi struktur CHoCH atau BOS, AI langsung menganalisis dan memunculkan kartu rekomendasi setup posisi (Signal, SL, TP, & Lot) di Daftar Posisi dengan tombol Eksekusi dan Tolak."
                              contoh="Struktur CHoCH muncul â†’ LLM thinking â†’ Muncul kartu rekomendasi BUY, SL $4419.70, TP $4509.60, Lot 0.01 â†’ Anda klik 'Eksekusi' untuk membuka posisi atau 'Tolak'."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Auto-thinking saat CHoCH/BOS dengan kartu rekomendasi SL, TP, &amp; Lot
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={useLLMSetup}
                          aria-label="Gunakan LLM untuk SL/TP/Lot"
                          onClick={() => {
                            setUseLLMSetup((prev) => {
                              const next = !prev;
                              setAutoDecisionEnabled(next);
                              return next;
                            });
                          }}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70",
                            useLLMSetup ? "border-purple-400/50 bg-purple-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              useLLMSetup ? "translate-x-4 bg-purple-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      {/* 4. Chart Visuals & SMC Elements */}
                      <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Chart Visuals &amp; SMC Elements
                      </div>
                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-purple-300">
                            <Tag size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Visual Supply &amp; Demand
                            <StrategyTooltip
                              fungsi="Menampilkan zona Order Block / Resistance (Ungu) dan Support (Emas) berdasarkan struktur pasar secara visual di grafik tanpa bertubrukan dengan warna SL (Merah) dan TP (Hijau)."
                              contoh="Puncak swing high membentuk kotak Ungu Supply Zone. Lembah swing low membentuk kotak Emas Demand Zone."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Kotak Supply / Resistance (Ungu) &amp; Demand / Support (Emas)
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.show_supply_demand}
                          aria-label="Tampilkan Visual Supply & Demand"
                          onClick={() => {
                            setStrategyParams((prev) => {
                              const next = !prev.show_supply_demand;
                              if (supplyDemandPrimitiveRef.current) {
                                supplyDemandPrimitiveRef.current.setVisible(next);
                              }
                              return { ...prev, show_supply_demand: next };
                            });
                          }}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70",
                            strategyParams.show_supply_demand ? "border-purple-400/50 bg-purple-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.show_supply_demand ? "translate-x-4 bg-purple-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-sky-300">
                            <Target size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Equal High / Low (EQH / EQL)
                            <StrategyTooltip
                              fungsi="Menampilkan cluster minimal 2 swing high atau swing low terkonfirmasi dengan rentang harga maksimum 1.50 USD."
                              contoh="Dua swing high berdekatan tampil sebagai garis ganda Cyan berlabel EQH x2. Sentuhan ketiga mengubah counter menjadi EQH x3."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Garis ganda Cyan, toleransi 150 poin (1.50 USD)
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.show_liquidity_pools}
                          aria-label="Tampilkan Equal High dan Equal Low"
                          onClick={() => {
                            setStrategyParams((prev) => {
                              const next = !prev.show_liquidity_pools;
                              if (liquidityPoolsPrimitiveRef.current) {
                                liquidityPoolsPrimitiveRef.current.setVisible(next);
                              }
                              return { ...prev, show_liquidity_pools: next };
                            });
                          }}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70",
                            strategyParams.show_liquidity_pools ? "border-sky-400/50 bg-sky-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.show_liquidity_pools ? "translate-x-4 bg-sky-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-slate-300">
                            <MapPin size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Clear Swing Liquidity
                            <StrategyTooltip
                              fungsi="Menampilkan maksimal 5 level unmitigated terdekat per sisi dari swing fractal 5 candle terkonfirmasi pada M15, H1, atau H4."
                              contoh="M15 BSL menandai likuiditas di atas swing high. H1 SSL menandai likuiditas di bawah swing low. Level hilang setelah harga memperdagangkannya."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Magnet minor BSL / SSL yang belum tersapu
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.show_clear_swings}
                          aria-label="Tampilkan Clear Swing Liquidity"
                          onClick={() => {
                            setStrategyParams((prev) => {
                              const next = !prev.show_clear_swings;
                              clearSwingPrimitiveRef.current?.setVisible(next);
                              return { ...prev, show_clear_swings: next };
                            });
                          }}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/70",
                            strategyParams.show_clear_swings ? "border-slate-400/50 bg-slate-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.show_clear_swings ? "translate-x-4 bg-slate-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-slate-300">
                            <Layers size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Fair Value Gap
                            <StrategyTooltip
                              fungsi="Menampilkan imbalance tiga candle terkonfirmasi yang belum tertutup, dengan filter minimum 0.30 x ATR untuk mengurangi noise."
                              contoh="Bull FVG terbentuk saat low candle ketiga > high candle pertama. Bear FVG terbentuk saat high candle ketiga < low candle pertama."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Zona rebalancing menyusut mengikuti fill
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.show_fvg}
                          aria-label="Tampilkan Fair Value Gap"
                          onClick={() => {
                            setStrategyParams((prev) => {
                              const next = !prev.show_fvg;
                              fvgPrimitiveRef.current?.setVisible(next);
                              return { ...prev, show_fvg: next };
                            });
                          }}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70",
                            strategyParams.show_fvg ? "border-blue-400/50 bg-blue-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.show_fvg ? "translate-x-4 bg-blue-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-slate-300">
                            <Target size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Probability Target Radar
                            <StrategyTooltip
                              fungsi="Observer mandiri untuk bias arah, ranking magnet, peluang target lebih dahulu daripada SL, dan rekomendasi proteksi setelah sweep."
                              contoh="Probability hanya tampil jika tersedia minimum 30 sampel barrier historis sebelum replay playhead."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Tidak mengubah Three-Brain atau order
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.show_probability_radar}
                          aria-label="Tampilkan Probability Target Radar"
                          onClick={() => setStrategyParams((prev) => ({
                            ...prev,
                            show_probability_radar: !prev.show_probability_radar,
                          }))}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
                            strategyParams.show_probability_radar ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.show_probability_radar ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      {/* 3 Toggle Baru Slide ON/OFF: PDH/L, PWH/L, Session H/L */}
                      <div className="my-2 space-y-1 rounded-lg border border-slate-200 bg-slate-50/60 p-2">
                        <div className="flex items-center justify-between px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <span>SMC Liquidity Levels</span>
                          <span className="text-[9px] font-semibold text-slate-400">Slide On / Off</span>
                        </div>

                        <SlideOnOffToggle
                          label="PDH/L (Daily High & Low)"
                          badgeText="D-1"
                          description="Garis horizontal level Previous Day High & Low Sapphire Blue dengan status real-time FRESH, SWEPT ⚡, dan BROKEN."
                          checked={strategyParams.show_pdh_pdl}
                          onChange={() => {
                            setStrategyParams((prev) => {
                              const next = !prev.show_pdh_pdl;
                              if (liquidityLevelsPrimitiveRef.current) {
                                liquidityLevelsPrimitiveRef.current.setVisible(next || prev.show_pwh_pwl || prev.show_session_hl);
                              }
                              return { ...prev, show_pdh_pdl: next };
                            });
                          }}
                          accent="sky"
                          tooltipFungsi="Menampilkan garis level Previous Day High (PDH) dan Previous Day Low (PDL) dengan badge pill Sapphire Blue dan update status real-time."
                          tooltipContoh="Garis Sapphire Blue PDH/PDL dari jam 00:00 server. Berubah kuning saat tertembus ekor (Swept), dan hijau transparan saat tembus body candle (Broken)."
                        />

                        <SlideOnOffToggle
                          label="PWH/L (Weekly High & Low)"
                          badgeText="W-1"
                          description="Garis horizontal level Previous Week High & Low Royal Purple dengan pill status mingguan."
                          checked={strategyParams.show_pwh_pwl}
                          onChange={() => {
                            setStrategyParams((prev) => {
                              const next = !prev.show_pwh_pwl;
                              if (liquidityLevelsPrimitiveRef.current) {
                                liquidityLevelsPrimitiveRef.current.setVisible(next || prev.show_pdh_pdl || prev.show_session_hl);
                              }
                              return { ...prev, show_pwh_pwl: next };
                            });
                          }}
                          accent="purple"
                          tooltipFungsi="Menampilkan garis level Previous Week High (PWH) dan Previous Week Low (PWL) dengan badge pill Royal Purple dan status real-time."
                          tooltipContoh="Garis Royal Purple tebal [10, 5] PWH/PWL yang berlaku selama satu minggu penuh. Berubah kuning saat swept dan merah saat broken."
                        />

                        <SlideOnOffToggle
                          label="Session H/L (Asia, London, NY)"
                          badgeText="SESSIONS"
                          description="Garis level likuiditas sesi Asia (00:00-08:00), London (08:00-14:00), dan NY (14:00-21:00 UTC) beraksen Amber Gold."
                          checked={strategyParams.show_session_hl}
                          onChange={() => {
                            setStrategyParams((prev) => {
                              const next = !prev.show_session_hl;
                              if (liquidityLevelsPrimitiveRef.current) {
                                liquidityLevelsPrimitiveRef.current.setVisible(next || prev.show_pdh_pdl || prev.show_pwh_pwl);
                              }
                              return { ...prev, show_session_hl: next };
                            });
                          }}
                          accent="amber"
                          tooltipFungsi="Menampilkan garis level High & Low dari 3 sesi perdagangan utama: Asia/Tokyo, London, dan New York dengan badge pill Amber Gold."
                          tooltipContoh="Garis putus-putus halus Amber Gold [4, 4] ASIA H/L, LON H/L, NY H/L. Otomatis disembunyikan di timeframe D1 & W1 untuk kebersihan chart."
                        />
                      </div>

                      <EntryToggle
                        label="MA 20"
                        description="20-period simple moving average"
                        checked={isMa20Visible}
                        onChange={() => setIsMa20Visible((visible) => !visible)}
                      />
                      <EntryToggle
                        label="MA 50"
                        description="50-period simple moving average"
                        checked={isMa50Visible}
                        onChange={() => setIsMa50Visible((visible) => !visible)}
                      />
                    </div>

                    {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
                    {/* â”€â”€ KOLOM KANAN: POSITION, SL/TP, TRAILING, BE & SCALING â”€â”€ */}
                    {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
                    <div className="divide-y divide-slate-800/50 border-t border-blue-200/50 py-2 lg:border-l lg:border-t-0 lg:pl-5">
                      {/* 1. Position & Account Sizing */}
                      <div className="px-1 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Position &amp; Account Sizing
                      </div>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Initial Balance ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Modal awal akun replay</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Initial Balance"
                          value={initialBalanceInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setInitialBalanceInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const balance = Number(nextValue);
                            if (!Number.isFinite(balance) || balance < 0) return;
                            setStrategyParams((prev) => ({ ...prev, initial_balance: balance }));
                          }}
                          onBlur={() => {
                            const balance = Math.max(0, Number(initialBalanceInput) || 1000);
                            setInitialBalanceInput(String(balance));
                            setStrategyParams((prev) => ({ ...prev, initial_balance: balance }));
                          }}
                          className="h-8 w-24 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Lot Size</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">0 = Auto Risk Manager</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Lot Size"
                          value={lotSizeInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setLotSizeInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const lotSize = Math.min(50, Number(nextValue));
                            if (!Number.isFinite(lotSize)) return;
                            setStrategyParams((prev) => ({ ...prev, lot_override: lotSize }));
                          }}
                          onBlur={() => {
                            const lotSize = Math.min(50, Math.max(0, Number(lotSizeInput) || 0));
                            setLotSizeInput(String(lotSize));
                            setStrategyParams((prev) => ({ ...prev, lot_override: lotSize }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <EntryToggle
                        label="Force 24h Close"
                        description="Automatically close open trades after 24 hours"
                        checked={strategyParams.force_24h_close}
                        onChange={() => setStrategyParams((prev) => ({ ...prev, force_24h_close: !prev.force_24h_close }))}
                      />
                      <EntryToggle
                        label="Profit Target Exit (USD)"
                        description="Tutup posisi otomatis saat floating profit mencapai target nominal USD"
                        checked={strategyParams.enable_profit_target_exit}
                        onChange={() => setStrategyParams((prev) => ({ ...prev, enable_profit_target_exit: !prev.enable_profit_target_exit }))}
                      />
                      {strategyParams.enable_profit_target_exit && (
                        <label className="flex items-center justify-between gap-4 px-1 py-3 bg-white/50 rounded-md border border-blue-200 my-1">
                          <span>
                            <span className="block text-xs font-semibold text-emerald-300">Target Profit Amount ($)</span>
                            <span className="mt-0.5 block text-[10px] text-slate-500">Nominal profit untuk auto-close (USD)</span>
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label="Profit Target Exit Amount"
                            value={profitTargetExitInput}
                            onChange={(event) => {
                              const nextValue = event.target.value.replace(",", ".");
                              if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                              setProfitTargetExitInput(nextValue);
                              if (nextValue === "" || nextValue === ".") return;
                              const val = Math.max(1, Number(nextValue));
                              setStrategyParams((prev) => ({ ...prev, profit_target_exit_usd: val }));
                            }}
                            onBlur={() => {
                              const val = Math.max(1, Number(profitTargetExitInput) || 300);
                              setProfitTargetExitInput(String(val));
                              setStrategyParams((prev) => ({ ...prev, profit_target_exit_usd: val }));
                            }}
                            className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-emerald-300 outline-none focus:border-emerald-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </label>
                      )}

                      {/* 2. Custom SL, TP & Trailing Stop */}
                      <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Custom SL, TP &amp; Trailing Stop
                      </div>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Initial TP Distance ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Target Profit awal (30 USD = 3000 poin)</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Initial TP Distance"
                          value={initialTpDistInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setInitialTpDistInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const val = Math.max(1, Number(nextValue));
                            setStrategyParams((prev) => ({ ...prev, initial_tp_dist: val }));
                          }}
                          onBlur={() => {
                            const val = Math.max(1, Number(initialTpDistInput) || 30);
                            setInitialTpDistInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, initial_tp_dist: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-emerald-300 outline-none focus:border-emerald-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">SL Safety Buffer ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Jarak aman di luar LL/HH (10 USD = 1000 poin)</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="SL Safety Buffer"
                          value={slSafetyBufferInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setSlSafetyBufferInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const val = Math.max(0, Number(nextValue));
                            setStrategyParams((prev) => ({ ...prev, sl_safety_buffer: val }));
                          }}
                          onBlur={() => {
                            const val = Math.max(0, Number(slSafetyBufferInput) || 10);
                            setSlSafetyBufferInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, sl_safety_buffer: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-rose-300 outline-none focus:border-rose-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Min SL Distance ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Batas minimum jarak SL (15 USD = 1500 poin)</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Min SL Distance"
                          value={minSlDistInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setMinSlDistInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const val = Math.max(1, Number(nextValue));
                            setStrategyParams((prev) => ({ ...prev, min_sl_dist: val }));
                          }}
                          onBlur={() => {
                            const val = Math.max(1, Number(minSlDistInput) || 15);
                            setMinSlDistInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, min_sl_dist: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-amber-300 outline-none focus:border-amber-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Max SL Distance ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Batas maksimum jarak SL (30 USD = 3000 poin)</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Max SL Distance"
                          value={maxSlDistInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setMaxSlDistInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const val = Math.max(1, Number(nextValue));
                            setStrategyParams((prev) => ({ ...prev, max_sl_dist: val }));
                          }}
                          onBlur={() => {
                            const val = Math.max(1, Number(maxSlDistInput) || 30);
                            setMaxSlDistInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, max_sl_dist: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-rose-400 outline-none focus:border-rose-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Trailing SL Distance ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Jarak Dynamic Trailing Stop (30 USD = 3000 poin)</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Trailing Distance"
                          value={trailingDistanceInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setTrailingDistanceInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const val = Math.max(1, Number(nextValue));
                            setStrategyParams((prev) => ({ ...prev, trailing_distance: val }));
                          }}
                          onBlur={() => {
                            const val = Math.max(1, Number(trailingDistanceInput) || 30);
                            setTrailingDistanceInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, trailing_distance: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">TP Expansion Trigger ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Sisa jarak ke TP untuk melebarkan target ($10)</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="TP Trigger"
                          value={tpTriggerInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setTpTriggerInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const val = Math.max(1, Number(nextValue));
                            setStrategyParams((prev) => ({ ...prev, tp_trigger: val }));
                          }}
                          onBlur={() => {
                            const val = Math.max(1, Number(tpTriggerInput) || 10);
                            setTpTriggerInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, tp_trigger: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-amber-300 outline-none focus:border-amber-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">TP Expansion Amount ($)</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">Tambahan jarak saat TP diperlebar ($20)</span>
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="TP Ekspansi"
                          value={tpEkspansiInput}
                          onChange={(event) => {
                            const nextValue = event.target.value.replace(",", ".");
                            if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                            setTpEkspansiInput(nextValue);
                            if (nextValue === "" || nextValue === ".") return;
                            const val = Math.max(1, Number(nextValue));
                            setStrategyParams((prev) => ({ ...prev, tp_ekspansi: val }));
                          }}
                          onBlur={() => {
                            const val = Math.max(1, Number(tpEkspansiInput) || 20);
                            setTpEkspansiInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, tp_ekspansi: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-amber-300 outline-none focus:border-amber-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-4 px-1 py-3">
                        <span>
                          <span className="block text-xs font-semibold text-slate-800">Max TP Expansion Count</span>
                          <span className="mt-0.5 block text-[10px] text-slate-500">0 = Unlimited expansion</span>
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          aria-label="Max Ekspansi"
                          value={maxEkspansiInput}
                          onChange={(event) => {
                            const digits = event.target.value.replace(/\D/g, "");
                            setMaxEkspansiInput(digits);
                            if (digits === "") return;
                            const val = Number(digits);
                            setStrategyParams((prev) => ({ ...prev, max_ekspansi: val }));
                          }}
                          onBlur={() => {
                            const val = Number(maxEkspansiInput) || 0;
                            setMaxEkspansiInput(String(val));
                            setStrategyParams((prev) => ({ ...prev, max_ekspansi: val }));
                          }}
                          className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-slate-600 outline-none focus:border-slate-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </label>

                      {/* 3. Break-Even Protection */}
                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-slate-800">
                            Break-Even (BE) Lock
                            <StrategyTooltip
                              fungsi="Mengunci SL ke atas harga entry saat running profit telah mencapai target trigger, melindungi posisi dari pembalikan arah."
                              contoh="Profit sudah mencapai $15.00 â†’ SL otomatis digeser ke Entry + $1.00."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Kunci SL ke harga entry saat profit tertentu tercapai
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.enable_breakeven}
                          aria-label="Aktifkan Break-Even Lock"
                          onClick={() => setStrategyParams((prev) => ({ ...prev, enable_breakeven: !prev.enable_breakeven }))}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
                            strategyParams.enable_breakeven ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.enable_breakeven ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>

                      {strategyParams.enable_breakeven && (
                        <>
                          <label className="flex items-center justify-between gap-4 px-1 py-3">
                            <span>
                              <span className="block text-xs font-semibold text-slate-800">BE Trigger Profit ($)</span>
                              <span className="mt-0.5 block text-[10px] text-slate-500">Jarak profit running untuk memicu BE ($15)</span>
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="BE Trigger"
                              value={beTriggerInput}
                              onChange={(event) => {
                                const nextValue = event.target.value.replace(",", ".");
                                if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                setBeTriggerInput(nextValue);
                                if (nextValue === "" || nextValue === ".") return;
                                const val = Math.max(1, Number(nextValue));
                                setStrategyParams((prev) => ({ ...prev, breakeven_trigger: val }));
                              }}
                              onBlur={() => {
                                const val = Math.max(1, Number(beTriggerInput) || 15);
                                setBeTriggerInput(String(val));
                                setStrategyParams((prev) => ({ ...prev, breakeven_trigger: val }));
                              }}
                              className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-4 px-1 py-3">
                            <span>
                              <span className="block text-xs font-semibold text-slate-800">BE Buffer Profit ($)</span>
                              <span className="mt-0.5 block text-[10px] text-slate-500">Jarak aman SL di atas entry ($1.00)</span>
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="BE Buffer"
                              value={beBufferInput}
                              onChange={(event) => {
                                const nextValue = event.target.value.replace(",", ".");
                                if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                setBeBufferInput(nextValue);
                                if (nextValue === "" || nextValue === ".") return;
                                const val = Math.max(0, Number(nextValue));
                                setStrategyParams((prev) => ({ ...prev, breakeven_buffer: val }));
                              }}
                              onBlur={() => {
                                const val = Math.max(0, Number(beBufferInput) || 1);
                                setBeBufferInput(String(val));
                                setStrategyParams((prev) => ({ ...prev, breakeven_buffer: val }));
                              }}
                              className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </label>
                        </>
                      )}

                      {/* 4. Price-Ratio Scaling */}
                      <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Price-Ratio Scaling (Multi-Price Level)
                      </div>
                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-emerald-300">
                            <Scale size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Price-Ratio Dynamic Scaling (Opsi 1)
                            <StrategyTooltip
                              fungsi="Menyesuaikan jarak SL, TP, buffer ayunan struktur, dan ukuran lot secara proporsional dari harga patokan dasar (mis. 2000 USD). Menjaga risiko dolar ($) tetap konstan di semua era harga Gold (1000 vs 2000 vs 5000 USD) tanpa lagging indikator."
                              contoh="Harga Emas $5000 (2.5x dari $2000) â†’ SL & TP otomatis melebar 2.5x ($75), lot mengecil dari 0.05 ke 0.02 â†’ Total risiko kerugian tetap konstan $150 USD."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Skalakan SL, TP &amp; Lot proporsional terhadap harga pasar (Risiko $ konstan)
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.use_price_ratio_scaling}
                          aria-label="Gunakan Price-Ratio Dynamic Scaling"
                          onClick={() => setStrategyParams((prev) => ({ ...prev, use_price_ratio_scaling: !prev.use_price_ratio_scaling }))}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70",
                            strategyParams.use_price_ratio_scaling ? "border-emerald-400/50 bg-emerald-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.use_price_ratio_scaling ? "translate-x-4 bg-emerald-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>
                      {strategyParams.use_price_ratio_scaling && (
                        <>
                          <label className="flex items-center justify-between gap-4 px-1 py-3">
                            <span>
                              <span className="block text-xs font-semibold text-slate-800">Base Reference Price ($)</span>
                              <span className="mt-0.5 block text-[10px] text-slate-500">Harga patokan dasar (1.0x skala, default 2000)</span>
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="Base Reference Price"
                              value={baseRefPriceInput}
                              onChange={(event) => {
                                const nextValue = event.target.value.replace(",", ".");
                                if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                setBaseRefPriceInput(nextValue);
                                if (nextValue === "" || nextValue === ".") return;
                                const val = Math.max(100, Number(nextValue));
                                setStrategyParams((prev) => ({ ...prev, base_reference_price: val }));
                              }}
                              onBlur={() => {
                                const val = Math.max(100, Number(baseRefPriceInput) || 2000);
                                setBaseRefPriceInput(String(val));
                                setStrategyParams((prev) => ({ ...prev, base_reference_price: val }));
                              }}
                              className="h-8 w-24 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-emerald-300 outline-none focus:border-emerald-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </label>

                          {/* âš¡ Quick Presets Range Harga XAUUSD */}
                          <div className="mt-1 mb-3 rounded-xl border border-cyan-500/25 bg-cyan-950/20 p-2.5">
                            <div className="mb-2 flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                                <Zap size={13} className="inline mr-1 -mt-px" aria-hidden="true" />Quick Presets Range Emas (Data Teruji)
                              </span>
                              <span className="text-[9px] text-slate-500">Auto-fill SL, TP &amp; Lot</span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                              {[
                                {
                                  key: "1500-2000",
                                  label: "1.500 - 2.000",
                                  sub: "Era 2020-21",
                                  base: 1650,
                                  lot: 0.05,
                                  tp: 25,
                                  slMin: 12,
                                  slMax: 25,
                                  trail: 25,
                                  buf: 8,
                                  trig: 8,
                                  exp: 15,
                                  badge: "+1.3k$",
                                },
                                {
                                  key: "2000",
                                  label: "2.000 (Standard)",
                                  sub: "Universal",
                                  base: 2000,
                                  lot: 0.05,
                                  tp: 40,
                                  slMin: 15,
                                  slMax: 30,
                                  trail: 30,
                                  buf: 10,
                                  trig: 10,
                                  exp: 20,
                                  badge: "+5.9k$",
                                },
                                {
                                  key: "3500",
                                  label: "3.500 (Mid)",
                                  sub: "Era 2024-25",
                                  base: 3500,
                                  lot: 0.05,
                                  tp: 45,
                                  slMin: 22,
                                  slMax: 45,
                                  trail: 45,
                                  buf: 15,
                                  trig: 15,
                                  exp: 30,
                                  badge: "+12k$",
                                },
                                {
                                  key: "4500",
                                  label: "4.500 (Juara 1)",
                                  sub: "Era 2026",
                                  base: 4500,
                                  lot: 0.05,
                                  tp: 60,
                                  slMin: 30,
                                  slMax: 60,
                                  trail: 60,
                                  buf: 20,
                                  trig: 20,
                                  exp: 40,
                                  badge: " +15.3k$",
                                },
                              ].map((preset) => {
                                const isCurrent = strategyParams.base_reference_price === preset.base &&
                                  strategyParams.initial_tp_dist === preset.tp &&
                                  strategyParams.min_sl_dist === preset.slMin;
                                return (
                                  <button
                                    key={preset.key}
                                    type="button"
                                    onClick={() => {
                                      setBaseRefPriceInput(String(preset.base));
                                      setLotSizeInput(String(preset.lot));
                                      setInitialTpDistInput(String(preset.tp));
                                      setSlSafetyBufferInput(String(preset.buf));
                                      setMinSlDistInput(String(preset.slMin));
                                      setMaxSlDistInput(String(preset.slMax));
                                      setTrailingDistanceInput(String(preset.trail));
                                      setTpTriggerInput(String(preset.trig));
                                      setTpEkspansiInput(String(preset.exp));

                                      setStrategyParams((prev) => ({
                                        ...prev,
                                        base_reference_price: preset.base,
                                        lot_override: preset.lot,
                                        initial_tp_dist: preset.tp,
                                        sl_safety_buffer: preset.buf,
                                        min_sl_dist: preset.slMin,
                                        max_sl_dist: preset.slMax,
                                        trailing_distance: preset.trail,
                                        tp_trigger: preset.trig,
                                        tp_ekspansi: preset.exp,
                                      }));
                                    }}
                                    className={cn(
                                      "group relative flex flex-col items-start rounded-lg border p-2 text-left transition-all cursor-pointer",
                                      isCurrent
                                        ? "border-cyan-400/80 bg-cyan-500/20 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.25)]"
                                        : "border-blue-200 bg-white/85 text-slate-600 hover:border-blue-300 hover:bg-[#BFDBFE]/80"
                                    )}
                                  >
                                    <div className="flex w-full items-center justify-between gap-1">
                                      <span className="font-mono text-xs font-bold">{preset.label}</span>
                                      {preset.badge && (
                                        <span className={cn(
                                          "rounded px-1 py-0.5 text-[9px] font-bold font-mono",
                                          preset.key === "4500"
                                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                            : "bg-emerald-500/15 text-emerald-300"
                                        )}>
                                          {preset.badge}
                                        </span>
                                      )}
                                    </div>
                                    <span className="mt-0.5 text-[9px] text-slate-500">{preset.sub}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}

                      {/* 5. ATR Adaptive SL/TP (Alternatif) */}
                      <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        ATR Adaptive SL/TP (Alternatif)
                      </div>
                      <div className="flex items-center justify-between gap-4 px-1 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center text-xs font-semibold text-slate-800">
                            Gunakan ATR untuk SL/TP
                            <StrategyTooltip
                              fungsi="Jarak SL/TP dihitung dari ATR (Average True Range) sehingga menyesuaikan volatilitas pasar. Saat harga tinggi (mis. 5000), SL/TP otomatis lebih lebar; saat harga rendah (mis. 1000), SL/TP lebih ketat. Ini mencegah SL/TP terlalu sempit di harga tinggi."
                              contoh="Entry $5000, ATR $40 â†’ SL = 40 Ã— 1.5 = $60 (600 pips), TP = 40 Ã— 2.0 = $80 (800 pips). Entry $1000, ATR $8 â†’ SL = 8 Ã— 1.5 = $12 (120 pips), TP = 8 Ã— 2.0 = $16 (160 pips)."
                            />
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Jarak SL/TP menyesuaikan volatilitas (ATR), proporsional di harga 1000 maupun 5000
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={strategyParams.use_atr_sltp}
                          aria-label="Gunakan ATR untuk SL/TP"
                          onClick={() => setStrategyParams((prev) => ({ ...prev, use_atr_sltp: !prev.use_atr_sltp }))}
                          className={cn(
                            "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
                            strategyParams.use_atr_sltp ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                              strategyParams.use_atr_sltp ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500"
                            )}
                          />
                        </button>
                      </div>
                      {strategyParams.use_atr_sltp && (
                        <>
                          <label className="flex items-center justify-between gap-4 px-1 py-3">
                            <span>
                              <span className="block text-xs font-semibold text-slate-800">ATR Period</span>
                              <span className="mt-0.5 block text-[10px] text-slate-500">Jumlah candle untuk hitung ATR</span>
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              aria-label="ATR Period"
                              value={atrPeriodInput}
                              onChange={(event) => {
                                const digits = event.target.value.replace(/\D/g, "");
                                setAtrPeriodInput(digits);
                                if (digits === "") return;
                                const value = Math.max(2, Number(digits));
                                setStrategyParams((prev) => ({ ...prev, atr_period: value }));
                              }}
                              onBlur={() => {
                                const value = Math.max(2, Number(atrPeriodInput) || 14);
                                setAtrPeriodInput(String(value));
                                setStrategyParams((prev) => ({ ...prev, atr_period: value }));
                              }}
                              className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-4 px-1 py-3">
                            <span>
                              <span className="block text-xs font-semibold text-slate-800">SL Multiplier</span>
                              <span className="mt-0.5 block text-[10px] text-slate-500">SL = ATR Ã— pengali (default 1.5)</span>
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="ATR SL Multiplier"
                              value={atrSlMultInput}
                              onChange={(event) => {
                                const nextValue = event.target.value.replace(",", ".");
                                if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                setAtrSlMultInput(nextValue);
                                if (nextValue === "" || nextValue === ".") return;
                                const value = Math.max(0.1, Number(nextValue));
                                setStrategyParams((prev) => ({ ...prev, atr_sl_multiplier: value }));
                              }}
                              onBlur={() => {
                                const value = Math.max(0.1, Number(atrSlMultInput) || 1.5);
                                setAtrSlMultInput(String(value));
                                setStrategyParams((prev) => ({ ...prev, atr_sl_multiplier: value }));
                              }}
                              className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-4 px-1 py-3">
                            <span>
                              <span className="block text-xs font-semibold text-slate-800">TP Multiplier</span>
                              <span className="mt-0.5 block text-[10px] text-slate-500">TP = ATR Ã— pengali (default 2.0)</span>
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="ATR TP Multiplier"
                              value={atrTpMultInput}
                              onChange={(event) => {
                                const nextValue = event.target.value.replace(",", ".");
                                if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                setAtrTpMultInput(nextValue);
                                if (nextValue === "" || nextValue === ".") return;
                                const value = Math.max(0.1, Number(nextValue));
                                setStrategyParams((prev) => ({ ...prev, atr_tp_multiplier: value }));
                              }}
                              onBlur={() => {
                                const value = Math.max(0.1, Number(atrTpMultInput) || 2.0);
                                setAtrTpMultInput(String(value));
                                setStrategyParams((prev) => ({ ...prev, atr_tp_multiplier: value }));
                              }}
                              className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </label>
                        </>
                      )}
                    </div>
                  </div>
                  </div>
                ) : (
                  <div className="space-y-4" role="tabpanel" aria-label="Three-Brain strategy parameters">
                    <div className="flex flex-col gap-4 rounded-lg border border-blue-200 bg-white/80 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <Brain className="h-4 w-4 text-cyan-600" aria-hidden="true" />
                          Three-Brain Settings &amp; Parameters
                        </div>
                        <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-slate-500">
                          Otak 1 mencari entry. Otak 2 mengamati continuation strength. Otak 3 mengelola hold, proteksi, target, dan exit.
                        </p>
                      </div>
                      <div className="flex rounded-md border border-blue-200 bg-[#F0F6FF] p-1" role="tablist" aria-label="Parameter berdasarkan otak strategi">
                        {([1, 2, 3] as const).map((brain) => (
                          <button
                            key={brain}
                            type="button"
                            role="tab"
                            aria-selected={activeStrategyBrain === brain}
                            onClick={() => setActiveStrategyBrain(brain)}
                            className={cn(
                              "cursor-pointer rounded px-3 py-1.5 text-[10px] font-bold transition",
                              activeStrategyBrain === brain
                                ? "bg-white text-blue-700 shadow-sm"
                                : "text-slate-500 hover:text-blue-700"
                            )}
                          >
                            Otak {brain}
                          </button>
                        ))}
                      </div>
                    </div>

                    {activeStrategyBrain === 1 ? (
                      <div className="space-y-4">
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-bold text-emerald-900">Otak 1 - Entry &amp; Structure Engine</div>
                            <span className="rounded border border-emerald-300 bg-white px-2 py-1 text-[9px] font-bold uppercase text-emerald-700">Existing</span>
                          </div>
                          <p className="mt-1 text-[11px] text-emerald-800/80">Toggle di bawah memakai state yang sama dengan slide Parameter Asli.</p>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                          <article className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm">
                            <h3 className="text-xs font-bold text-slate-900">Structure Entry</h3>
                            <EntryToggle label="CHoCH Entries" checked={entryFilterParams.entry_choch} onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_choch: !prev.entry_choch }))} disabled={isAutoDecisionActive} disabledReason={isAutoDecisionActive ? "Nonaktif - LLM auto-thinking aktif" : undefined} />
                            <EntryToggle label="BOS Cycle 1" checked={entryFilterParams.entry_bos} onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_bos: !prev.entry_bos }))} disabled={isAutoDecisionActive} disabledReason={isAutoDecisionActive ? "Nonaktif - LLM auto-thinking aktif" : undefined} />
                            <EntryToggle label="BOS Cycle 2+" checked={entryFilterParams.entry_bos_cycle_2_plus} onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_bos_cycle_2_plus: !prev.entry_bos_cycle_2_plus }))} disabled={isAutoDecisionActive} disabledReason={isAutoDecisionActive ? "Nonaktif - LLM auto-thinking aktif" : undefined} />
                          </article>

                          <article className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm">
                            <h3 className="text-xs font-bold text-slate-900">Trend Context</h3>
                            <EntryToggle label="H1 EMA200" checked={entryFilterParams.h1_ema200_filter} onChange={() => setEntryFilterParams((prev) => ({ ...prev, h1_ema200_filter: !prev.h1_ema200_filter }))} />
                            <EntryToggle label="H4 EMA" checked={entryFilterParams.h4_ema_filter} onChange={() => setEntryFilterParams((prev) => ({ ...prev, h4_ema_filter: !prev.h4_ema_filter }))} />
                            <EntryToggle label="EMA Slope" checked={entryFilterParams.ema_slope_filter} onChange={() => setEntryFilterParams((prev) => ({ ...prev, ema_slope_filter: !prev.ema_slope_filter }))} />
                          </article>

                          <article className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm">
                            <h3 className="text-xs font-bold text-slate-900">Entry Quality</h3>
                            <EntryToggle label="Body Ratio" checked={entryFilterParams.body_ratio_filter} onChange={() => setEntryFilterParams((prev) => ({ ...prev, body_ratio_filter: !prev.body_ratio_filter }))} />
                            <EntryToggle label="Session Filter" checked={entryFilterParams.session_filter} onChange={() => setEntryFilterParams((prev) => ({ ...prev, session_filter: !prev.session_filter }))} />
                            <EntryToggle label="EMA Stretch" checked={entryFilterParams.ema_stretch_filter} onChange={() => setEntryFilterParams((prev) => ({ ...prev, ema_stretch_filter: !prev.ema_stretch_filter }))} />
                            <EntryToggle label="BOS Cycle Stage" checked={entryFilterParams.bos_cycle_filter} onChange={() => setEntryFilterParams((prev) => ({ ...prev, bos_cycle_filter: !prev.bos_cycle_filter }))} />
                          </article>

                          <article className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm">
                            <h3 className="text-xs font-bold text-slate-900">Decision Engine</h3>
                            <EntryToggle label="SmartRule Engine" checked={decisionEngine === "rule"} onChange={() => setDecisionEngine((prev) => prev === "rule" ? "off" : "rule")} />
                            <EntryToggle label="LLM 7-Step" checked={decisionEngine === "llm"} onChange={() => setDecisionEngine((prev) => prev === "llm" ? "off" : "llm")} />
                            <EntryToggle label="LLM SL/TP/Lot" checked={useLLMSetup} onChange={() => setUseLLMSetup((prev) => { const next = !prev; setAutoDecisionEnabled(next); return next; })} />
                          </article>

                          <article className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm">
                            <h3 className="text-xs font-bold text-slate-900">Structure Visuals</h3>
                            <EntryToggle label="Supply & Demand" checked={strategyParams.show_supply_demand} onChange={() => setStrategyParams((prev) => { const next = !prev.show_supply_demand; supplyDemandPrimitiveRef.current?.setVisible(next); return { ...prev, show_supply_demand: next }; })} />
                            <EntryToggle label="Equal High / Low" checked={strategyParams.show_liquidity_pools} onChange={() => setStrategyParams((prev) => { const next = !prev.show_liquidity_pools; liquidityPoolsPrimitiveRef.current?.setVisible(next); return { ...prev, show_liquidity_pools: next }; })} />
                            <EntryToggle label="Clear Swing BSL/SSL" checked={strategyParams.show_clear_swings} onChange={() => setStrategyParams((prev) => { const next = !prev.show_clear_swings; clearSwingPrimitiveRef.current?.setVisible(next); return { ...prev, show_clear_swings: next }; })} />
                            <EntryToggle label="Fair Value Gap" checked={strategyParams.show_fvg} onChange={() => setStrategyParams((prev) => { const next = !prev.show_fvg; fvgPrimitiveRef.current?.setVisible(next); return { ...prev, show_fvg: next }; })} />
                            <EntryToggle label="Probability Target Radar" checked={strategyParams.show_probability_radar} onChange={() => setStrategyParams((prev) => ({ ...prev, show_probability_radar: !prev.show_probability_radar }))} />
                            <EntryToggle label="MA 20" checked={isMa20Visible} onChange={() => setIsMa20Visible((visible) => !visible)} />
                            <EntryToggle label="MA 50" checked={isMa50Visible} onChange={() => setIsMa50Visible((visible) => !visible)} />
                          </article>

                          <article className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm">
                            <h3 className="text-xs font-bold text-slate-900">Entry Setup Boundary</h3>
                            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Initial Balance, Lot Size, dan jarak SL/TP awal tetap diedit pada Parameter Asli.</p>
                            <EntryToggle label="ATR Adaptive SL/TP" checked={strategyParams.use_atr_sltp} onChange={() => setStrategyParams((prev) => ({ ...prev, use_atr_sltp: !prev.use_atr_sltp }))} />
                          </article>

                          <article className="rounded-lg border border-cyan-200 bg-cyan-50/40 p-4 shadow-sm md:col-span-2 xl:col-span-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <h3 className="text-xs font-bold text-slate-900">Protect &amp; Trailing SL</h3>
                                <p className="mt-1 text-[10px] text-slate-500">Otak 3 memicu PROTECT, lalu Otak 1 menggerakkan SL memakai parameter trailing yang sama dengan Parameter Asli.</p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={strategyParams.enable_breakeven}
                                aria-label="Aktifkan Trailing setelah Protect pada Otak 1"
                                onClick={() => setStrategyParams((prev) => ({ ...prev, enable_breakeven: !prev.enable_breakeven }))}
                                className={cn(
                                  "relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/70",
                                  strategyParams.enable_breakeven ? "border-cyan-500 bg-cyan-500/30" : "border-slate-300 bg-slate-100"
                                )}
                              >
                                <span
                                  className={cn(
                                    "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                                    strategyParams.enable_breakeven ? "translate-x-4 bg-cyan-600" : "translate-x-0 bg-slate-500"
                                  )}
                                />
                              </button>
                            </div>

                            <div className="mt-4 grid gap-3 sm:grid-cols-3">
                              <label className="block">
                                <span className="block text-[10px] font-bold text-slate-700">Trailing Distance ($)</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  aria-label="Trailing Distance Otak 1"
                                  value={trailingDistanceInput}
                                  onChange={(event) => {
                                    const nextValue = event.target.value.replace(",", ".");
                                    if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                    setTrailingDistanceInput(nextValue);
                                    if (nextValue === "" || nextValue === ".") return;
                                    setStrategyParams((prev) => ({ ...prev, trailing_distance: Math.max(1, Number(nextValue)) }));
                                  }}
                                  onBlur={() => {
                                    const value = Math.max(1, Number(trailingDistanceInput) || 30);
                                    setTrailingDistanceInput(String(value));
                                    setStrategyParams((prev) => ({ ...prev, trailing_distance: value }));
                                  }}
                                  className="mt-1 h-9 w-full rounded-md border border-cyan-200 bg-white px-3 text-center font-mono text-xs font-bold text-cyan-700 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                                />
                              </label>
                              <label className="block">
                                <span className="block text-[10px] font-bold text-slate-700">BE Trigger ($)</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  aria-label="BE Trigger Otak 1"
                                  value={beTriggerInput}
                                  onChange={(event) => {
                                    const nextValue = event.target.value.replace(",", ".");
                                    if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                    setBeTriggerInput(nextValue);
                                    if (nextValue === "" || nextValue === ".") return;
                                    setStrategyParams((prev) => ({ ...prev, breakeven_trigger: Math.max(1, Number(nextValue)) }));
                                  }}
                                  onBlur={() => {
                                    const value = Math.max(1, Number(beTriggerInput) || 15);
                                    setBeTriggerInput(String(value));
                                    setStrategyParams((prev) => ({ ...prev, breakeven_trigger: value }));
                                  }}
                                  className="mt-1 h-9 w-full rounded-md border border-cyan-200 bg-white px-3 text-center font-mono text-xs font-bold text-cyan-700 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                                />
                              </label>
                              <label className="block">
                                <span className="block text-[10px] font-bold text-slate-700">BE Buffer ($)</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  aria-label="BE Buffer Otak 1"
                                  value={beBufferInput}
                                  onChange={(event) => {
                                    const nextValue = event.target.value.replace(",", ".");
                                    if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                    setBeBufferInput(nextValue);
                                    if (nextValue === "" || nextValue === ".") return;
                                    setStrategyParams((prev) => ({ ...prev, breakeven_buffer: Math.max(0, Number(nextValue)) }));
                                  }}
                                  onBlur={() => {
                                    const value = Math.max(0, Number(beBufferInput) || 1);
                                    setBeBufferInput(String(value));
                                    setStrategyParams((prev) => ({ ...prev, breakeven_buffer: value }));
                                  }}
                                  className="mt-1 h-9 w-full rounded-md border border-cyan-200 bg-white px-3 text-center font-mono text-xs font-bold text-cyan-700 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                                />
                              </label>
                            </div>
                          </article>

                          <article className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm md:col-span-2 xl:col-span-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                  <Scale className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                  Price-Ratio Dynamic Scaling
                                </h3>
                                <p className="mt-1 text-[10px] text-slate-500">Skalakan SL, TP, trailing, buffer, dan lot terhadap harga referensi XAUUSD.</p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={strategyParams.use_price_ratio_scaling}
                                aria-label="Gunakan Price-Ratio Dynamic Scaling pada Otak 1"
                                onClick={() => setStrategyParams((prev) => ({ ...prev, use_price_ratio_scaling: !prev.use_price_ratio_scaling }))}
                                className={cn(
                                  "relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70",
                                  strategyParams.use_price_ratio_scaling ? "border-emerald-500 bg-emerald-500/30" : "border-slate-300 bg-slate-100"
                                )}
                              >
                                <span
                                  className={cn(
                                    "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                                    strategyParams.use_price_ratio_scaling ? "translate-x-4 bg-emerald-600" : "translate-x-0 bg-slate-500"
                                  )}
                                />
                              </button>
                            </div>

                            {strategyParams.use_price_ratio_scaling && (
                              <div className="mt-4 grid gap-3 lg:grid-cols-[180px_1fr]">
                                <label className="block">
                                  <span className="block text-[10px] font-bold text-slate-700">Base Reference Price</span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    aria-label="Base Reference Price Otak 1"
                                    value={baseRefPriceInput}
                                    onChange={(event) => {
                                      const nextValue = event.target.value.replace(",", ".");
                                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                                      setBaseRefPriceInput(nextValue);
                                      if (nextValue === "" || nextValue === ".") return;
                                      setStrategyParams((prev) => ({ ...prev, base_reference_price: Math.max(100, Number(nextValue)) }));
                                    }}
                                    onBlur={() => {
                                      const value = Math.max(100, Number(baseRefPriceInput) || 2000);
                                      setBaseRefPriceInput(String(value));
                                      setStrategyParams((prev) => ({ ...prev, base_reference_price: value }));
                                    }}
                                    className="mt-1 h-9 w-full rounded-md border border-emerald-200 bg-white px-3 text-center font-mono text-xs font-bold text-emerald-700 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                  />
                                  <span className="mt-1 block text-[9px] text-slate-500">Default dan rekomendasi universal: 2000 USD</span>
                                </label>

                                <div>
                                  <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold text-slate-700">
                                    <Zap className="h-3 w-3 text-amber-500" aria-hidden="true" />
                                    Quick Presets
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                    {[
                                      { key: "1650", label: "1650", sub: "Era 2020-21", base: 1650, lot: 0.05, tp: 25, slMin: 12, slMax: 25, trail: 25, buf: 8, trig: 8, exp: 15 },
                                      { key: "2000", label: "2000", sub: "Standard", base: 2000, lot: 0.05, tp: 40, slMin: 15, slMax: 30, trail: 30, buf: 10, trig: 10, exp: 20 },
                                      { key: "3500", label: "3500", sub: "Era 2024-25", base: 3500, lot: 0.05, tp: 45, slMin: 22, slMax: 45, trail: 45, buf: 15, trig: 15, exp: 30 },
                                      { key: "4500", label: "4500", sub: "Era 2026", base: 4500, lot: 0.05, tp: 60, slMin: 30, slMax: 60, trail: 60, buf: 20, trig: 20, exp: 40 },
                                    ].map((preset) => {
                                      const isCurrent = strategyParams.base_reference_price === preset.base
                                        && strategyParams.initial_tp_dist === preset.tp
                                        && strategyParams.min_sl_dist === preset.slMin;
                                      return (
                                        <button
                                          key={preset.key}
                                          type="button"
                                          aria-pressed={isCurrent}
                                          onClick={() => {
                                            setBaseRefPriceInput(String(preset.base));
                                            setLotSizeInput(String(preset.lot));
                                            setInitialTpDistInput(String(preset.tp));
                                            setSlSafetyBufferInput(String(preset.buf));
                                            setMinSlDistInput(String(preset.slMin));
                                            setMaxSlDistInput(String(preset.slMax));
                                            setTrailingDistanceInput(String(preset.trail));
                                            setTpTriggerInput(String(preset.trig));
                                            setTpEkspansiInput(String(preset.exp));
                                            setStrategyParams((prev) => ({
                                              ...prev,
                                              base_reference_price: preset.base,
                                              lot_override: preset.lot,
                                              initial_tp_dist: preset.tp,
                                              sl_safety_buffer: preset.buf,
                                              min_sl_dist: preset.slMin,
                                              max_sl_dist: preset.slMax,
                                              trailing_distance: preset.trail,
                                              tp_trigger: preset.trig,
                                              tp_ekspansi: preset.exp,
                                            }));
                                          }}
                                          className={cn(
                                            "min-h-12 cursor-pointer rounded-md border px-2 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70",
                                            isCurrent
                                              ? "border-emerald-500 bg-emerald-100 text-emerald-800"
                                              : "border-blue-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50"
                                          )}
                                        >
                                          <span className="block font-mono text-[11px] font-bold">{preset.label}</span>
                                          <span className="block text-[9px] text-slate-500">{preset.sub}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            )}
                          </article>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-[#F0F6FF]/70 p-3 text-[10px] font-bold text-slate-600">
                          <span>Decision Flow:</span>
                          {['Structure', 'Filter', 'Decision', 'Entry'].map((step, index) => (
                            <span key={step} className="flex items-center gap-2">
                              {index > 0 && <ArrowRight className="h-3 w-3 text-blue-400" aria-hidden="true" />}
                              <span className="rounded border border-blue-200 bg-white px-2 py-1 text-blue-700">{step}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : activeStrategyBrain === 2 ? (
                      <div className="space-y-4 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                        <div className="rounded-md border border-amber-200 bg-white px-3">
                          <EntryToggle
                            label="Continuation Strength Observer"
                            description="Aktifkan pembacaan continuation strength sebagai input eksekusi Three-Brain. OFF mengembalikan pengelolaan posisi ke Parameter Asli."
                            checked={continuationObserverEnabled}
                            onChange={() => setContinuationObserverEnabled((enabled) => !enabled)}
                          />
                        </div>

                        {continuationStrength ? (
                          <>
                            <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                              <div className="flex min-h-32 flex-col items-center justify-center rounded-md border border-amber-200 bg-white p-4 text-center">
                                <div className="text-[10px] font-bold uppercase text-slate-500">Strength Score</div>
                                <div className="mt-1 text-4xl font-black text-amber-700">{continuationStrength.score}</div>
                                <span className={cn(
                                  "mt-2 rounded border px-2 py-1 text-[9px] font-bold",
                                  continuationStrength.status === "STRONG"
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    : continuationStrength.status === "NEUTRAL"
                                      ? "border-amber-300 bg-amber-50 text-amber-700"
                                      : "border-rose-300 bg-rose-50 text-rose-700"
                                )}>
                                  {continuationStrength.status}
                                </span>
                                {continuationTrend && (
                                  <div className="mt-3 border-t border-amber-100 pt-2">
                                    <div className="text-[9px] font-bold text-slate-500">
                                      {continuationTrend.scores.join(" / ")}
                                    </div>
                                    <div className={cn(
                                      "mt-1 text-[9px] font-black",
                                      continuationTrend.status === "IMPROVING"
                                        ? "text-emerald-600"
                                        : continuationTrend.status === "DECLINING" || continuationTrend.status === "RAPID_DECLINE"
                                          ? "text-rose-600"
                                          : "text-slate-500"
                                    )}>
                                      {continuationTrend.status.replace(/_/g, " ")}
                                      {continuationTrend.change !== 0 ? ` (${continuationTrend.change > 0 ? "+" : ""}${continuationTrend.change})` : ""}
                                    </div>
                                  </div>
                                )}
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {continuationStrength.components.map((component) => (
                                  <div key={component.key} className="rounded-md border border-amber-200 bg-white p-3">
                                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-800">
                                      <span>{component.label}</span>
                                      <span className={component.passed ? "text-emerald-600" : "text-slate-400"}>
                                        {component.score}/{component.maximum}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-[9px] leading-relaxed text-slate-500">{component.reason}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                            <p className="text-[9px] font-medium text-amber-800/80">
                              Otak 2 menjadi input Otak 3 saat kedua toggle aktif.
                            </p>
                          </>
                        ) : (
                          <div className="rounded-md border border-dashed border-amber-300 bg-white/70 p-6 text-center">
                            <div className="text-sm font-bold text-amber-900">Otak 2 - Continuation Strength Observer</div>
                            <p className="mx-auto mt-2 max-w-2xl text-[11px] leading-relaxed text-amber-800/80">
                              {continuationObserverEnabled
                                ? "Menunggu posisi aktif dan candle replay untuk menghitung Strength 0-100."
                                : "Observer dinonaktifkan. Aktifkan toggle untuk mulai membaca posisi aktif."}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4 rounded-lg border border-violet-200 bg-violet-50/70 p-4">
                        <div className="rounded-md border border-violet-200 bg-white px-3">
                          <EntryToggle
                            label="Exit & Target Observer"
                            description="Aktifkan eksekusi hold, proteksi, ekstensi target, dan exit Three-Brain. OFF mengembalikan pengelolaan posisi ke Parameter Asli."
                            checked={exitTargetObserverEnabled}
                            onChange={() => setExitTargetObserverEnabled((enabled) => !enabled)}
                          />
                        </div>

                        {exitTargetObserver && observerPosition && continuationStrength ? (
                          <>
                            <div className="grid gap-3 sm:grid-cols-[210px_1fr]">
                              <div className={cn(
                                "flex min-h-36 flex-col justify-center rounded-md border bg-white p-4",
                                exitTargetObserver.tone === "critical"
                                  ? "border-rose-300"
                                  : exitTargetObserver.tone === "warning"
                                    ? "border-amber-300"
                                    : exitTargetObserver.tone === "positive"
                                      ? "border-emerald-300"
                                      : "border-violet-200"
                              )}>
                                <div className="text-[10px] font-bold uppercase text-slate-500">Live Recommendation</div>
                                <div className="mt-2 text-xl font-black text-violet-900">{exitTargetObserver.status}</div>
                                <div className="mt-1 text-[11px] font-bold text-slate-700">{exitTargetObserver.title}</div>
                                <p className="mt-2 text-[9px] leading-relaxed text-slate-500">{exitTargetObserver.reason}</p>
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {[
                                  ["Otak 2", `${continuationStrength.status} (${continuationStrength.score})`],
                                  ["Floating Net Profit", `${Number(observerPosition.pnl ?? 0) >= 0 ? "+" : ""}${Number(observerPosition.pnl ?? 0).toFixed(2)} USD`],
                                  ["Structure", observerStructureAligned ? "Aligned" : "Adverse"],
                                  ["Breakeven", observerPosition.is_be_active ? "Active" : "Inactive"],
                                  ["Target Expansion", `${Number(observerPosition.expansion_count ?? 0)}${observerPosition.is_tp_maxed ? " / Max" : ""}`],
                                  ["Hold Duration", `${Math.floor(Math.max(0, currentCandle!.time - getTimestampSeconds(observerPosition.entry_time)) / 3600)}h`],
                                ].map(([label, value]) => (
                                  <div key={label} className="rounded-md border border-violet-200 bg-white p-3">
                                    <div className="text-[9px] font-bold uppercase text-slate-500">{label}</div>
                                    <div className="mt-1 text-[11px] font-bold text-violet-900">{value}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                            <p className="text-[9px] font-medium text-violet-800/80">
                              Eksekusi aktif hanya saat Otak 2 dan Otak 3 sama-sama ON.
                            </p>
                          </>
                        ) : (
                          <div className="rounded-md border border-dashed border-violet-300 bg-white/70 p-6 text-center">
                            <div className="text-sm font-bold text-violet-900">Otak 3 - Exit &amp; Target Observer</div>
                            <p className="mx-auto mt-2 max-w-2xl text-[11px] leading-relaxed text-violet-800/80">
                              {!exitTargetObserverEnabled
                                ? "Observer dinonaktifkan. Aktifkan toggle untuk membaca posisi aktif."
                                : !continuationObserverEnabled
                                  ? "Aktifkan Otak 2 karena Otak 3 memakai continuation score sebagai input."
                                  : "Menunggu posisi aktif dan candle replay untuk memberi rekomendasi."}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
    </>
  );
});
