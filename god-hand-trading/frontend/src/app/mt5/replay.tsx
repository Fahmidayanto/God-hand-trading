import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  CandlestickSeries,
  LineSeries,
  LineStyle,
} from "lightweight-charts";
import { Play, Pause, SkipForward, Square, Loader2, Calendar, CalendarDays, X, Rewind, Settings, Target, ChartNoAxesCombined, CircleDollarSign, Trophy, TrendingDown, TrendingUp, Trash2, Sliders, Layers, GripVertical, Minimize2, Maximize2, Download, Scissors, Clapperboard, MapPin, Shield, Clock3, Move, Zap, Bot, Brain, Lightbulb, Check, BarChart3, Package, Wallet, Tag, Scale, ClipboardList, AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, ArrowRight, Lock, Unlock } from "lucide-react";
import {
  StructureLinesPrimitive,
  type StructureLineItem,
} from "@/components/valuecell/charts/structure-lines-primitive";
import {
  TradesOverlayPrimitive,
  type TradeOverlayEntry,
} from "@/components/valuecell/charts/trades-overlay-primitive";
import {
  SessionZonesPrimitive,
  type SessionZoneBox,
} from "@/components/valuecell/charts/session-zones-primitive";
import {
  SupplyDemandPrimitive,
  type SupplyDemandZoneItem,
} from "@/components/valuecell/charts/supply-demand-primitive";
import { FairValueGapPrimitive } from "@/components/valuecell/charts/fvg-primitive";
import {
  LiquidityPoolsPrimitive,
  type LiquidityPoolItem,
} from "@/components/valuecell/charts/liquidity-pools-primitive";
import {
  LiquidityLevelsPrimitive,
  type LiquidityLevelItem,
  type LiquidityLevelStatus,
} from "@/components/valuecell/charts/liquidity-levels-primitive";
import { useSessionZones } from "@/api/mt5_agents";
import { followReplayPlayhead } from "./replay-chart";
import InstrumentSelector from "./components/InstrumentSelector";
import { useMt5Symbol } from "./useMt5Symbol";
import { calculateClearSwingLiquidity, removeEqualHighLowOverlaps } from "./clear-swing-liquidity";
import { calculateEqualHighLowPools } from "./equal-high-low";
import { calculateFairValueGaps } from "./fair-value-gap";
import {
  evaluateProbabilityEngine,
  type LiquidityEvent,
  type TargetMagnet,
  type TargetSide,
} from "./probability-engine";
import { TargetRadarHud } from "./target-radar-hud";
import {
  advanceLiquidityTargetStatuses,
  buildLiquidityTradeSnapshot,
  createLiveLiquidityCandidates,
  setLiquidityTargetStatus,
  type LiquidityTargetCandidate,
  type LiquidityTradeSnapshot,
} from "./liquidity-target-engine";
import {
  buildLiquidityTargetRenderItems,
  LiquidityTargetPrimitive,
} from "./liquidity-target-primitive";
import { LiquidityEngineHud } from "./liquidity-engine-hud";
import { classifyContinuationTrend, evaluateContinuationStrength } from "./continuation-strength";
import { evaluateExitTargetObserver } from "./exit-target-observer";
import { getThreeBrainConfigFromSearch, shouldUseThreeBrainExecution, simulateThreeBrainTradeOutcome, type ThreeBrainConfig } from "./three-brain-engine";
import {
  DEFAULT_ENTRY_FILTER_PARAMS,
  DEFAULT_STRATEGY_PARAMS,
  calculateATR,
  calculateTradeSwap,
  getActualLotSize,
  getCandleAtOrBefore,
  getCandleIndexAtOrBefore,
  getEntryStructureInfo,
  getProcessedReplayTrades,
  getTimestampSeconds,
  simulateLiquidityReplayTradeOutcome,
  simulateTrailingSLTP,
  type EntryFilterParams,
  type ReplayCandle,
  type ReplayData,
  type ReplayExecutionMode,
  type LiquidityManualClose,
  type ReplayTrade,
  type StrategyParams,
  type StructureEvent,
} from "./replay-engine";

interface LiquidityTargetToggles {
  pdhPdl: boolean;
  pwhPwl: boolean;
  session: boolean;
  equalHighLow: boolean;
  clearSwing: boolean;
  fvg: boolean;
}

const DEFAULT_LIQUIDITY_TARGET_TOGGLES: LiquidityTargetToggles = {
  pdhPdl: true,
  pwhPwl: true,
  session: true,
  equalHighLow: true,
  clearSwing: true,
  fvg: true,
};

function liquidityTradeKey(ticket: number, entryTime: number): string {
  return `${ticket}:${entryTime}`;
}

// â”€â”€ Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export interface PositionPlanner {
  type: "long" | "short";
  entryPrice: number;
  entryTime: number;
  exitTime?: number;
  durationBars?: number;
  slPrice: number;
  tpPrice: number;
  lotSize: number;
  riskRewardRatio: number;
  riskAmountUsd?: number;
  isAutoRisk?: boolean;
}

// â”€â”€ Constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const SPEED_MAP: Record<string, number> = {
  "1x": 400,
  "2x": 200,
  "3x": 100,
  "5x": 50,
  "10x": 20,
  "50x": 5,
  "100x": 1,
  "1000x": 1,
};

const TIMEFRAME_SECONDS: Record<string, number> = {
  M1: 60,
  M5: 5 * 60,
  M15: 15 * 60,
  M30: 30 * 60,
  H1: 60 * 60,
  H4: 4 * 60 * 60,
  D1: 24 * 60 * 60,
  W1: 7 * 24 * 60 * 60,
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const STRUCTURE_COLORS: Record<string, string> = {
  HH: "#22d3ee",
  HL: "#a3e635",
  LH: "#f97316",
  LL: "#ef4444",
  CHOCH: "#c084fc",
  BOS: "#facc15",
};

function getSimpleMovingAverage(candles: ReplayCandle[], endIndex: number, period: number) {
  if (endIndex < period - 1) return null;

  let total = 0;
  for (let index = endIndex - period + 1; index <= endIndex; index += 1) {
    total += candles[index].close;
  }
  return total / period;
}


function getLastAcceptedLL(entryTime: number, structures: StructureEvent[]) {
  let lastAcceptedLL: number | null = null;
  for (const event of structures) {
    if (event.time > entryTime) break;
    if (event.type?.toUpperCase() === "LL") lastAcceptedLL = event.price;
  }
  return lastAcceptedLL;
}

function getLastAcceptedHH(entryTime: number, structures: StructureEvent[]) {
  let lastAcceptedHH: number | null = null;
  for (const event of structures) {
    if (event.time > entryTime) break;
    if (event.type?.toUpperCase() === "HH") lastAcceptedHH = event.price;
  }
  return lastAcceptedHH;
}

function formatMT5Time(ts: number | null | undefined): string {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  const Y = d.getUTCFullYear();
  const M = String(d.getUTCMonth() + 1).padStart(2, "0");
  const D = String(d.getUTCDate()).padStart(2, "0");
  const h = String(d.getUTCHours()).padStart(2, "0");
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  const s = String(d.getUTCSeconds()).padStart(2, "0");
  return `${Y}.${M}.${D} ${h}:${m}:${s}`;
}

function EntryToggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  disabledReason,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  disabledReason?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 px-1 py-3 transition-opacity",
        disabled && "opacity-50"
      )}
      title={disabled ? disabledReason : undefined}
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-800">{label}</div>
        {description && <div className="mt-0.5 text-[10px] text-slate-500">{description}</div>}
        {disabled && disabledReason && (
          <div className="mt-0.5 text-[9px] text-amber-400/80"><AlertTriangle size={10} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" /> {disabledReason}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onChange}
        disabled={disabled}
        className={cn(
          "relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
          checked ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white",
          disabled && "cursor-not-allowed"
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
            checked ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500",
            disabled && "bg-slate-700"
          )}
        />
      </button>
    </div>
  );
}

function SlideOnOffToggle({
  label,
  description,
  checked,
  onChange,
  accent = "cyan",
  badgeText,
  disabled = false,
  tooltipFungsi,
  tooltipContoh,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
  accent?: "sky" | "purple" | "amber" | "cyan";
  badgeText?: string;
  disabled?: boolean;
  tooltipFungsi?: string;
  tooltipContoh?: string;
}) {
  const accentConfig = {
    sky: {
      activeTrack: "border-sky-400/60 bg-sky-500/25",
      activeKnob: "translate-x-5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.6)]",
      badgeOn: "bg-sky-50 text-sky-700 border-sky-300",
      focusRing: "focus-visible:ring-sky-400/70",
      iconColor: "text-sky-500",
    },
    purple: {
      activeTrack: "border-purple-400/60 bg-purple-500/25",
      activeKnob: "translate-x-5 bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.6)]",
      badgeOn: "bg-purple-50 text-purple-700 border-purple-300",
      focusRing: "focus-visible:ring-purple-400/70",
      iconColor: "text-purple-500",
    },
    amber: {
      activeTrack: "border-amber-400/60 bg-amber-500/25",
      activeKnob: "translate-x-5 bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]",
      badgeOn: "bg-amber-50 text-amber-700 border-amber-300",
      focusRing: "focus-visible:ring-amber-400/70",
      iconColor: "text-amber-500",
    },
    cyan: {
      activeTrack: "border-cyan-400/60 bg-cyan-500/25",
      activeKnob: "translate-x-5 bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.6)]",
      badgeOn: "bg-cyan-50 text-cyan-700 border-cyan-300",
      focusRing: "focus-visible:ring-cyan-400/70",
      iconColor: "text-cyan-500",
    },
  }[accent];

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg border transition-all",
        checked ? "bg-white border-slate-300/80 shadow-xs" : "bg-slate-50/50 border-transparent hover:bg-slate-50",
        disabled && "opacity-50"
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center text-xs font-bold text-slate-800">
          <Target size={13} className={cn("inline mr-1.5 -mt-px shrink-0", accentConfig.iconColor)} aria-hidden="true" />
          <span className="truncate">{label}</span>
          {badgeText && (
            <span className={cn("ml-2 px-1.5 py-0.2 text-[9px] font-extrabold uppercase rounded border", accentConfig.badgeOn)}>
              {badgeText}
            </span>
          )}
          {tooltipFungsi && (
            <StrategyTooltip fungsi={tooltipFungsi} contoh={tooltipContoh} />
          )}
        </div>
        {description && <div className="mt-0.5 text-[10px] text-slate-500 leading-relaxed">{description}</div>}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          className={cn(
            "font-mono text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border transition-colors",
            checked
              ? accentConfig.badgeOn
              : "bg-slate-100 text-slate-400 border-slate-200"
          )}
        >
          {checked ? "ON" : "OFF"}
        </span>

        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={`Toggle ${label}`}
          onClick={onChange}
          disabled={disabled}
          className={cn(
            "relative h-5 w-10 shrink-0 cursor-pointer rounded-full border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2",
            checked
              ? accentConfig.activeTrack
              : "border-slate-300 bg-slate-200/90 hover:bg-slate-300",
            accentConfig.focusRing,
            disabled && "cursor-not-allowed"
          )}
        >
          <span
            className={cn(
              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform duration-200 ease-out",
              checked
                ? accentConfig.activeKnob
                : "translate-x-0 bg-white shadow-xs border border-slate-300"
            )}
          />
        </button>
      </div>
    </div>
  );
}

function StructureSchemaMap({ params }: { params: EntryFilterParams }) {
  const nodes = [
    { label: "CHoCH", x: 48, y: 24, active: params.entry_choch },
    { label: "BOS 1", x: 104, y: 20, active: params.entry_bos },
    { label: "BOS 2", x: 160, y: 20, active: params.entry_bos_cycle_2_plus && (params.max_bos_cycle === 0 || params.max_bos_cycle >= 2) },
    { label: "BOS 3+", x: 216, y: 20, active: params.entry_bos_cycle_2_plus && (params.max_bos_cycle === 0 || params.max_bos_cycle >= 3) },
  ];

  return (
    <div className="relative h-28 overflow-hidden rounded-lg border border-blue-200/80 bg-[#F0F6FF]/90">
      <div className="absolute inset-x-0 bottom-0 h-16 opacity-50 [background-image:linear-gradient(rgba(30,41,59,.55)_1px,transparent_1px),linear-gradient(90deg,rgba(30,41,59,.55)_1px,transparent_1px)] [background-size:28px_16px] [transform:perspective(180px)_rotateX(58deg)] [transform-origin:bottom]" />
      <svg viewBox="0 0 320 82" className="absolute left-1/2 top-3 h-[74px] w-[290px] -translate-x-1/2" aria-hidden="true">
        <path d="M20 58 L48 24 L76 48 L104 20 L132 46 L160 20 L188 46 L216 20 L244 46 L272 20" fill="none" stroke="rgb(51 65 85)" strokeWidth="1.5" />
        {nodes.map((node) => (
          <g key={node.label}>
            <text x={node.x} y="8" textAnchor="middle" className={cn("text-[8px] font-bold uppercase", node.active ? "fill-cyan-300" : "fill-slate-600")}>
              {node.label}
            </text>
            <circle cx={node.x} cy={node.y} r="4" className={node.active ? "fill-cyan-400" : "fill-slate-700"} />
            {node.active && <circle cx={node.x} cy={node.y} r="7" fill="none" stroke="rgb(34 211 238 / .22)" strokeWidth="3" />}
          </g>
        ))}
      </svg>
    </div>
  );
}

// â”€â”€ API helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

async function fetchReplayData(
  yearFrom: number, monthFrom: number,
  yearTo: number, monthTo: number,
  timeframe: string,
  symbol: string = "XAUUSD"
): Promise<ReplayData> {
  const url = `${BASE_URL}/trading/replay?year_from=${yearFrom}&month_from=${monthFrom}&year_to=${yearTo}&month_to=${monthTo}&timeframe=${timeframe}&symbol=${encodeURIComponent(symbol)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  return res.json();
}

// â”€â”€ Strategy Info Tooltip â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface StrategyTooltipProps {
  fungsi: string;
  contoh: string;
}

function StrategyTooltip({ fungsi, contoh }: StrategyTooltipProps) {
  return (
    <div className="group relative inline-block ml-1.5 align-middle cursor-help">
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#BFDBFE] text-[10px] text-slate-500 font-bold border border-blue-300/75 hover:bg-slate-700 hover:text-cyan-400 transition-colors">
        ?
      </span>
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3 hidden group-hover:block bg-white/95 border border-blue-200 rounded-xl text-[11px] text-slate-600 shadow-2xl backdrop-blur-md z-30 transition-all pointer-events-none">
        <div className="font-bold text-cyan-400 mb-1">Fungsi:</div>
        <div className="mb-2 leading-relaxed text-slate-800">{fungsi}</div>
        <div className="font-bold text-purple-400 mb-0.5">Contoh:</div>
        <div className="leading-relaxed text-slate-500">{contoh}</div>
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-950/95" />
      </div>
    </div>
  );
}

// â”€â”€ Custom Dropdown Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const SELECT_ACCENTS = {
  blue: { border: "rgba(59, 130, 246, 0.45)", bg: "rgba(239, 246, 255, 0.95)", text: "#1e40af", shadow: "rgba(59, 130, 246, 0.15)" },
  purple: { border: "rgba(139, 92, 246, 0.45)", bg: "rgba(250, 245, 255, 0.95)", text: "#6b21a8", shadow: "rgba(139, 92, 246, 0.15)" },
  cyan: { border: "rgba(6, 182, 212, 0.45)", bg: "rgba(236, 254, 255, 0.95)", text: "#0e7490", shadow: "rgba(6, 182, 212, 0.15)" },
  emerald: { border: "rgba(16, 185, 129, 0.45)", bg: "rgba(236, 253, 245, 0.95)", text: "#047857", shadow: "rgba(16, 185, 129, 0.15)" },
  amber: { border: "rgba(245, 158, 11, 0.45)", bg: "rgba(254, 252, 232, 0.95)", text: "#b45309", shadow: "rgba(245, 158, 11, 0.15)" },
  rose: { border: "rgba(239, 68, 68, 0.45)", bg: "rgba(254, 242, 242, 0.95)", text: "#b91c1c", shadow: "rgba(239, 68, 68, 0.15)" },
};

interface CustomSelectProps<T> {
  value: T;
  onChange: (val: T) => void;
  options: T[];
  getLabel: (val: T) => string;
  accent?: keyof typeof SELECT_ACCENTS;
  className?: string;
}

function CustomSelect<T extends string | number>({
  value,
  onChange,
  options,
  getLabel,
  accent = "blue",
  className,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const c = (accent && SELECT_ACCENTS[accent]) || SELECT_ACCENTS.blue;

  return (
    <div ref={containerRef} className={cn("relative select-none z-[100] group", className)}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap outline-none shadow-sm",
          className ? "w-full justify-between" : ""
        )}
        style={{
          backgroundColor: c.bg,
          borderColor: c.border,
          color: c.text,
          boxShadow: `0 1px 4px ${c.shadow}`,
        }}
      >
        <span>{getLabel(value)}</span>
        <ChevronDown size={12} className={cn("transition-transform duration-200", isOpen && "rotate-180")} style={{ color: c.text }} />
      </button>

      {isOpen && (
        <div
          className="absolute top-[calc(100%+6px)] right-0 min-w-[140px] bg-white border border-slate-200/90 rounded-[10px] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.15)] z-[110]"
        >
          {options.map((opt) => {
            const active = opt === value;
            return (
              <div
                key={opt}
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={cn(
                  "px-2.5 py-2 rounded-md border border-transparent text-xs transition-all cursor-pointer",
                  active ? "font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
                style={
                  active
                    ? {
                      backgroundColor: c.bg,
                      borderColor: c.border,
                      color: c.text,
                      boxShadow: `0 1px 4px ${c.shadow}`,
                    }
                    : undefined
                }
              >
                {getLabel(opt)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// â”€â”€ Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const getActualLotSizeLegacy = (t: any): number => {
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

// ponytail: flat object params with defaults â€” no class, no registry
interface StrategyParamsLegacy {
  trailing_distance: number;   // USD, default 30.00 (3000 poin)
  tp_trigger: number;          // USD, default 10.00 (1000 poin)
  tp_ekspansi: number;         // USD, default 20.00 (2000 poin)
  max_ekspansi: number;        // 0 = unlimited
  enable_breakeven: boolean;
  breakeven_trigger: number;   // USD profit from entry, default 15.00 (1500 poin)
  breakeven_buffer: number;    // USD above entry, default 1.00 (100 poin)
  lot_override: number;        // 0.00 = Auto
  initial_tp_dist: number;     // USD, default 30.00 (3000 poin)
  sl_safety_buffer: number;    // USD, default 10.00 (1000 poin)
  min_sl_dist: number;         // USD, default 15.00 (1500 poin)
  max_sl_dist: number;         // USD, default 30.00 (3000 poin)
  force_24h_close: boolean;
  enable_profit_target_exit: boolean; // Toggle Target Profit Exit (USD)
  profit_target_exit_usd: number;     // USD target profit, default 300.00
  initial_balance: number;     // USD, default 1000.00
  // ATR-based adaptive SL/TP
  use_atr_sltp: boolean;       // toggle ATR mode
  atr_period: number;          // ATR lookback, default 14
  atr_sl_multiplier: number;   // SL = ATR * multiplier, default 1.5
  atr_tp_multiplier: number;   // TP = ATR * multiplier, default 2.0
  show_supply_demand: boolean; // Visual Supply & Demand (Resistance & Support) Zones
  show_liquidity_pools: boolean; // Visual Buy-Side (BSL) & Sell-Side (SSL) Liquidity Pools
  // Price-Ratio Dynamic Scaling (Opsi 1: Adaptif Multi-Price Level)
  use_price_ratio_scaling: boolean; // Toggle Price-Ratio Dynamic Scaling
  base_reference_price: number;     // Baseline Reference Price (Default: 2000.0 USD)
  risk_pct?: number;
}

const DEFAULT_STRATEGY_PARAMS_LEGACY: StrategyParamsLegacy = {
  trailing_distance: 30.00,
  tp_trigger: 10.00,
  tp_ekspansi: 20.00,
  max_ekspansi: 0,
  enable_breakeven: false,
  breakeven_trigger: 15.00,
  breakeven_buffer: 1.00,
  lot_override: 0.05,
  initial_tp_dist: 30.00,
  sl_safety_buffer: 10.00,
  min_sl_dist: 15.00,
  max_sl_dist: 30.00,
  force_24h_close: true,
  enable_profit_target_exit: false,
  profit_target_exit_usd: 300.00,
  initial_balance: 1000.00,
  use_atr_sltp: false,
  atr_period: 14,
  atr_sl_multiplier: 1.5,
  atr_tp_multiplier: 2.0,
  show_supply_demand: false,
  show_liquidity_pools: false,
  use_price_ratio_scaling: true,
  base_reference_price: 2000.00,
};

const INITIAL_BALANCE = 1000.00;

// Calculate ATR (Average True Range) from candles up to a given time.
// Returns the ATR value in price units (e.g. $ for XAUUSD), or null if
// there aren't enough candles.
const calculateATRLegacy = (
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

/**
 * Calculate Previous Day High (PDH) and Previous Day Low (PDL) liquidity levels
 * for all historical days up to the current playhead candle (Option 2: All Historical Days).
 * Each trading day forms a horizontal segment from 00:00 to 23:59 (or playhead time for the active day).
 * - UNTOUCHED (FRESH): Harga intraday pada hari itu belum menyentuh level tersebut
 * - SWEPT ⚡: Wick intraday pada hari itu telah menembus level, namun tidak ada candle yang ditutup (close) di luar level
 * - BROKEN: Ada candle intraday pada hari itu yang ditutup (close) menembus level
 */
export function calculateDailyLiquidityLevels(
  currentCandle: ReplayCandle,
  allCandles: ReplayCandle[],
  d1Candles?: ReplayCandle[]
): LiquidityLevelItem[] {
  if (!currentCandle || !d1Candles || d1Candles.length < 2) return [];

  // 1. Cari index candle D1 hari aktif saat ini (time <= currentCandle.time)
  let todayD1Idx = -1;
  for (let i = d1Candles.length - 1; i >= 0; i--) {
    if (d1Candles[i].time <= currentCandle.time) {
      todayD1Idx = i;
      break;
    }
  }

  if (todayD1Idx < 1) return [];

  const results: LiquidityLevelItem[] = [];
  const totalCandles = allCandles ? allCandles.length : 0;
  let candlePtr = 0;

  // 2. Loop setiap hari dari index 1 hingga todayD1Idx
  for (let dayIdx = 1; dayIdx <= todayD1Idx; dayIdx++) {
    const prevD1 = d1Candles[dayIdx - 1];
    const currentD1 = d1Candles[dayIdx];
    const isCurrentActiveDay = (dayIdx === todayD1Idx);

    const pdhPrice = prevD1.high;
    const pdlPrice = prevD1.low;

    // Majukan pointer candlePtr sampai menemukan time >= prevD1.time
    while (candlePtr < totalCandles && allCandles[candlePtr].time < prevD1.time) {
      candlePtr++;
    }

    // Auto-snap startTime ke candle pertama yang ada di timeframe aktif (misal jam 01:00 di H1/M15)
    let startTime = prevD1.time;
    if (candlePtr < totalCandles && allCandles[candlePtr].time < currentD1.time) {
      startTime = allCandles[candlePtr].time;
    }

    // Batas akhir hari:
    // Jika hari aktif saat ini: sampai currentCandle.time
    // Jika hari lampau: sampai bar terakhir hari tersebut di allCandles
    let endTime: number;
    if (isCurrentActiveDay) {
      endTime = currentCandle.time;
    } else {
      const nextD1 = d1Candles[dayIdx + 1];
      const dayCutoff = nextD1 ? nextD1.time : (currentD1.time + 86400);
      let lastBarTime = currentD1.time;
      let ePtr = candlePtr;
      while (ePtr < totalCandles && allCandles[ePtr].time < dayCutoff) {
        lastBarTime = allCandles[ePtr].time;
        ePtr++;
      }
      endTime = lastBarTime;
    }

    // Evaluasi candle intraday dalam rentang [startTime, endTime]
    let maxHigh = -Infinity;
    let minLow = Infinity;
    let hasBrokenPdh = false;
    let hasBrokenPdl = false;
    let hasCandles = false;

    let scanPtr = candlePtr;
    while (scanPtr < totalCandles && allCandles[scanPtr].time <= endTime) {
      const c = allCandles[scanPtr];
      hasCandles = true;
      if (c.high > maxHigh) maxHigh = c.high;
      if (c.low < minLow) minLow = c.low;
      if (c.close >= pdhPrice) hasBrokenPdh = true;
      if (c.close <= pdlPrice) hasBrokenPdl = true;
      scanPtr++;
    }

    if (!hasCandles && isCurrentActiveDay) {
      maxHigh = currentCandle.high;
      minLow = currentCandle.low;
      if (currentCandle.close >= pdhPrice) hasBrokenPdh = true;
      if (currentCandle.close <= pdlPrice) hasBrokenPdl = true;
    }

    // Status PDH
    let pdhStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPdh) {
      pdhStatus = "BROKEN";
    } else if (maxHigh >= pdhPrice) {
      pdhStatus = "SWEPT";
    }

    // Status PDL
    let pdlStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPdl) {
      pdlStatus = "BROKEN";
    } else if (minLow <= pdlPrice) {
      pdlStatus = "SWEPT";
    }

    const dayKey = new Date(currentD1.time * 1000).toISOString().slice(0, 10);
    const dailyPeriodKey = `D_${dayKey}`;

    results.push(
      {
        id: `PDH-${startTime}-${pdhPrice.toFixed(2)}`,
        type: "PDH",
        price: pdhPrice,
        startTime,
        endTime,
        status: pdhStatus,
        label: `PDH ${pdhPrice.toFixed(2)}`,
        periodLabel: dailyPeriodKey,
      },
      {
        id: `PDL-${startTime}-${pdlPrice.toFixed(2)}`,
        type: "PDL",
        price: pdlPrice,
        startTime,
        endTime,
        status: pdlStatus,
        label: `PDL ${pdlPrice.toFixed(2)}`,
        periodLabel: dailyPeriodKey,
      }
    );
  }

  return results;
}

export function calculateWeeklyLiquidityLevels(
  currentCandle: ReplayCandle,
  allCandles: ReplayCandle[],
  w1Candles?: ReplayCandle[]
): LiquidityLevelItem[] {
  if (!currentCandle || !w1Candles || w1Candles.length < 2) return [];

  // 1. Cari index candle W1 minggu aktif saat ini (time <= currentCandle.time)
  let todayW1Idx = -1;
  for (let i = w1Candles.length - 1; i >= 0; i--) {
    if (w1Candles[i].time <= currentCandle.time) {
      todayW1Idx = i;
      break;
    }
  }

  if (todayW1Idx < 1) return [];

  const results: LiquidityLevelItem[] = [];
  const totalCandles = allCandles ? allCandles.length : 0;
  let candlePtr = 0;

  // 2. Loop setiap minggu dari index 1 hingga todayW1Idx
  for (let weekIdx = 1; weekIdx <= todayW1Idx; weekIdx++) {
    const prevW1 = w1Candles[weekIdx - 1];
    const currentW1 = w1Candles[weekIdx];
    const isCurrentActiveWeek = (weekIdx === todayW1Idx);

    const pwhPrice = prevW1.high;
    const pwlPrice = prevW1.low;

    // Majukan pointer candlePtr sampai menemukan time >= prevW1.time
    while (candlePtr < totalCandles && allCandles[candlePtr].time < prevW1.time) {
      candlePtr++;
    }

    // Auto-snap startTime ke candle pertama minggu tersebut di timeframe aktif
    let startTime = prevW1.time;
    if (candlePtr < totalCandles && allCandles[candlePtr].time < currentW1.time) {
      startTime = allCandles[candlePtr].time;
    }

    // Batas akhir minggu:
    // Jika minggu aktif saat ini: sampai currentCandle.time
    // Jika minggu lampau: sampai bar terakhir minggu tersebut di allCandles
    let endTime: number;
    if (isCurrentActiveWeek) {
      endTime = currentCandle.time;
    } else {
      const nextW1 = w1Candles[weekIdx + 1];
      const weekCutoff = nextW1 ? nextW1.time : (currentW1.time + 7 * 86400);
      let lastBarTime = currentW1.time;
      let ePtr = candlePtr;
      while (ePtr < totalCandles && allCandles[ePtr].time < weekCutoff) {
        lastBarTime = allCandles[ePtr].time;
        ePtr++;
      }
      endTime = lastBarTime;
    }

    // Evaluasi candle intraday dalam rentang [startTime, endTime]
    let maxHigh = -Infinity;
    let minLow = Infinity;
    let hasBrokenPwh = false;
    let hasBrokenPwl = false;
    let hasCandles = false;

    let scanPtr = candlePtr;
    while (scanPtr < totalCandles && allCandles[scanPtr].time <= endTime) {
      const c = allCandles[scanPtr];
      hasCandles = true;
      if (c.high > maxHigh) maxHigh = c.high;
      if (c.low < minLow) minLow = c.low;
      if (c.close >= pwhPrice) hasBrokenPwh = true;
      if (c.close <= pwlPrice) hasBrokenPwl = true;
      scanPtr++;
    }

    if (!hasCandles && isCurrentActiveWeek) {
      maxHigh = currentCandle.high;
      minLow = currentCandle.low;
      if (currentCandle.close >= pwhPrice) hasBrokenPwh = true;
      if (currentCandle.close <= pwlPrice) hasBrokenPwl = true;
    }

    // Status PWH
    let pwhStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPwh) {
      pwhStatus = "BROKEN";
    } else if (maxHigh >= pwhPrice) {
      pwhStatus = "SWEPT";
    }

    // Status PWL
    let pwlStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPwl) {
      pwlStatus = "BROKEN";
    } else if (minLow <= pwlPrice) {
      pwlStatus = "SWEPT";
    }

    const weekKey = new Date(currentW1.time * 1000).toISOString().slice(0, 10);
    const weeklyPeriodKey = `W_${weekKey}`;

    results.push(
      {
        id: `PWH-${startTime}-${pwhPrice.toFixed(2)}`,
        type: "PWH",
        price: pwhPrice,
        startTime,
        endTime,
        status: pwhStatus,
        label: `PWH ${pwhPrice.toFixed(2)}`,
        periodLabel: weeklyPeriodKey,
      },
      {
        id: `PWL-${startTime}-${pwlPrice.toFixed(2)}`,
        type: "PWL",
        price: pwlPrice,
        startTime,
        endTime,
        status: pwlStatus,
        label: `PWL ${pwlPrice.toFixed(2)}`,
        periodLabel: weeklyPeriodKey,
      }
    );
  }

  return results;
}

export function calculateSessionLiquidityLevels(
  currentCandle: ReplayCandle,
  allCandles: ReplayCandle[]
): LiquidityLevelItem[] {
  if (!currentCandle || !allCandles || allCandles.length === 0) return [];

  // Ambil buffer 7 hari terakhir hingga currentCandle.time untuk efisiensi tinggi (O(k))
  const cutoffTime = currentCandle.time - 7 * 86400;
  
  let startIdx = 0;
  let lo = 0;
  let hi = allCandles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (allCandles[mid].time >= cutoffTime) {
      startIdx = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  interface SessionBucket {
    session: "ASIA" | "LON" | "NY";
    typeH: "ASIA_H" | "LON_H" | "NY_H";
    typeL: "ASIA_L" | "LON_L" | "NY_L";
    dayKey: string;
    startTime: number;
    highTime: number;
    lowTime: number;
    sessionEndTime: number;
    high: number;
    low: number;
  }

  const sessionBuckets = new Map<string, SessionBucket>();
  let currIdx = startIdx;
  const totalCandles = allCandles.length;

  // 1. Kumpulkan candle per sesi di rentang aktif (Sesuai MT5 Server Time XAUUSD)
  // Asia: Sydney + Tokyo (00:00 s/d 10:00 server)
  // London: London Core (10:00 s/d 15:00 server)
  // New York: US Session (15:00 s/d 24:00 server)
  while (currIdx < totalCandles && allCandles[currIdx].time <= currentCandle.time) {
    const c = allCandles[currIdx];
    const d = new Date(c.time * 1000);
    const hour = d.getUTCHours();
    const dayKey = d.toISOString().slice(0, 10);

    let sess: "ASIA" | "LON" | "NY" | null = null;
    let typeH: "ASIA_H" | "LON_H" | "NY_H" = "ASIA_H";
    let typeL: "ASIA_L" | "LON_L" | "NY_L" = "ASIA_L";

    if (hour >= 1 && hour < 10) {
      sess = "ASIA";
      typeH = "ASIA_H";
      typeL = "ASIA_L";
    } else if (hour >= 10 && hour < 15) {
      sess = "LON";
      typeH = "LON_H";
      typeL = "LON_L";
    } else if (hour >= 15 && hour < 24) {
      sess = "NY";
      typeH = "NY_H";
      typeL = "NY_L";
    }

    if (sess) {
      const bucketKey = `${dayKey}_${sess}`;
      let bucket = sessionBuckets.get(bucketKey);
      if (!bucket) {
        bucket = {
          session: sess,
          typeH,
          typeL,
          dayKey,
          startTime: c.time,
          highTime: c.time,
          lowTime: c.time,
          sessionEndTime: c.time,
          high: c.high,
          low: c.low,
        };
        sessionBuckets.set(bucketKey, bucket);
      } else {
        if (c.high > bucket.high) {
          bucket.high = c.high;
          bucket.highTime = c.time;
        }
        if (c.low < bucket.low) {
          bucket.low = c.low;
          bucket.lowTime = c.time;
        }
        bucket.sessionEndTime = c.time;
      }
    }
    currIdx++;
  }

  // 2. Evaluasi status SWEPT / BROKEN untuk setiap sesi
  const results: LiquidityLevelItem[] = [];

  sessionBuckets.forEach((bucket) => {
    // Tentukan target penutupan resmi sesi (Server Time)
    // Asia: 10:00 UTC | London: 15:00 UTC | NY: 24:00 (00:00 hari berikutnya) UTC
    const closeHour = bucket.session === "ASIA" ? 10 : bucket.session === "LON" ? 15 : 24;
    const sessionTargetCloseTime = Math.floor(Date.parse(`${bucket.dayKey}T00:00:00Z`) / 1000) + closeHour * 3600;

    // Garis sesi terkunci tepat di rentang waktu sesi (mis. Asia 02:00 - 10:00)
    const projEndTime = sessionTargetCloseTime;

    // Evaluasi interaksi candle setelah sesi berakhir s/d candle saat ini
    let maxHighAfter = -Infinity;
    let minLowAfter = Infinity;
    let hasBrokenH = false;
    let hasBrokenL = false;

    let evalIdx = startIdx;
    while (evalIdx < totalCandles && allCandles[evalIdx].time <= currentCandle.time) {
      const ec = allCandles[evalIdx];
      if (ec.time > bucket.sessionEndTime) {
        if (ec.high > maxHighAfter) maxHighAfter = ec.high;
        if (ec.low < minLowAfter) minLowAfter = ec.low;
        if (ec.close >= bucket.high) hasBrokenH = true;
        if (ec.close <= bucket.low) hasBrokenL = true;
      }
      evalIdx++;
    }

    let statusH: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenH) {
      statusH = "BROKEN";
    } else if (maxHighAfter >= bucket.high) {
      statusH = "SWEPT";
    }

    let statusL: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenL) {
      statusL = "BROKEN";
    } else if (minLowAfter <= bucket.low) {
      statusL = "SWEPT";
    }

    const sessionPeriodKey = `${bucket.dayKey}_${bucket.session}`;

    results.push(
      {
        id: `${bucket.typeH}-${bucket.startTime}-${bucket.high.toFixed(2)}`,
        type: bucket.typeH,
        price: bucket.high,
        startTime: bucket.startTime,
        endTime: projEndTime,
        status: statusH,
        label: `${bucket.session} H ${bucket.high.toFixed(2)}`,
        periodLabel: sessionPeriodKey,
      },
      {
        id: `${bucket.typeL}-${bucket.startTime}-${bucket.low.toFixed(2)}`,
        type: bucket.typeL,
        price: bucket.low,
        startTime: bucket.startTime,
        endTime: projEndTime,
        status: statusL,
        label: `${bucket.session} L ${bucket.low.toFixed(2)}`,
        periodLabel: sessionPeriodKey,
      }
    );
  });

  return results;
}

/**
 * Compute active market structure lines (HH/LL/BOS/CHOCH) at the current playhead candle.
 * Strictly enforces single highest HH and lowest LL per active swing leg (discards lower internal highs or higher internal lows).
 */
export function computeStructureLinesForPlayhead(
  data: ReplayData,
  currentCandleTime: number,
  candleTimeArray?: number[]
): StructureLineItem[] {
  if (!data || !data.candles || data.candles.length === 0 || !data.structures) return [];

  const lowerBound = (target: number): number => {
    if (candleTimeArray && candleTimeArray.length > 0) {
      let lo = 0, hi = candleTimeArray.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (candleTimeArray[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    }
    const arr = data.candles;
    let lo = 0, hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].time < target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const isLevelBrokenAtPlayhead = (h: StructureEvent, playheadTime: number): boolean => {
    const hType = h.type?.toUpperCase();
    if (hType !== "HH" && hType !== "LL" && hType !== "LH" && hType !== "HL") {
      return false;
    }

    const breakEvent = data.structures.find((b) => {
      const bType = b.type?.toUpperCase();
      if (bType !== "BOS" && bType !== "CHOCH") return false;
      if (b.time <= h.time || b.time > playheadTime) return false;
      const bDir = b.direction?.toUpperCase();
      const isHigh = hType === "HH" || hType === "LH";
      if (isHigh && bDir === "BULLISH") {
        return Math.abs(b.price - h.price) <= 0.08 || b.previous_price === h.price;
      } else if (!isHigh && bDir === "BEARISH") {
        return Math.abs(b.price - h.price) <= 0.08 || b.previous_price === h.price;
      }
      return false;
    });

    return breakEvent ? playheadTime >= breakEvent.time : false;
  };

  // Find true candle peak/valley formation time for HH/LL lines
  const findPeakValleyFormationTime = (
    price: number,
    stype: string,
    eventTime: number
  ): number => {
    const isHigh = stype === "HH" || stype === "LH";
    const startIdx = lowerBound(eventTime);
    if (startIdx < data.candles.length && data.candles[startIdx].time === eventTime) {
      const val = isHigh ? data.candles[startIdx].high : data.candles[startIdx].low;
      if (Math.abs(val - price) <= 0.08) {
        return eventTime;
      }
    }
    for (let i = startIdx; i >= Math.max(0, startIdx - 400); i--) {
      if (i < data.candles.length) {
        const c = data.candles[i];
        const val = isHigh ? c.high : c.low;
        if (Math.abs(val - price) <= 0.08) {
          return c.time;
        }
      }
    }
    return eventTime;
  };

  const findLevelFormationTime = (
    levelPrice: number,
    direction: string,
    eventTime: number,
    timeframe: string
  ): number | undefined => {
    const isBullish = direction?.toUpperCase() === 'BULLISH';
    const targetTypes = isBullish ? ["HH", "LH"] : ["LL", "HL"];
    let bestTime: number | undefined;
    let hasCandleMatch = false;

    for (const item of data.structures) {
      const itemType = item.type?.toUpperCase();
      if (targetTypes.includes(itemType) && item.time < eventTime && item.timeframe === timeframe) {
        if (Math.abs(item.price - levelPrice) <= 0.08) {
          const cIdx = lowerBound(item.time);
          const candle = data.candles[cIdx];
          const isExactPeak = candle && candle.time === item.time &&
            (isBullish ? Math.abs(candle.high - levelPrice) <= 0.08 : Math.abs(candle.low - levelPrice) <= 0.08);

          if (isExactPeak) {
            if (!hasCandleMatch || (bestTime !== undefined && item.time > bestTime)) {
              bestTime = item.time;
              hasCandleMatch = true;
            }
          } else if (!hasCandleMatch) {
            if (bestTime === undefined || item.time > bestTime) {
              bestTime = item.time;
            }
          }
        }
      }
    }

    if (!hasCandleMatch) {
      const startSearchIdx = lowerBound(eventTime);
      for (let i = startSearchIdx - 1; i >= 0; i--) {
        const c = data.candles[i];
        if (startSearchIdx - i > 400) break;
        const match = isBullish ? Math.abs(c.high - levelPrice) <= 0.08 : Math.abs(c.low - levelPrice) <= 0.08;
        if (match) {
          return c.time;
        }
      }
    }

    return bestTime;
  };

  const linesToDraw: StructureLineItem[] = [];

  for (const s of data.structures) {
    const typeUpper = s.type?.toUpperCase() ?? "";
    const dirUpper = s.direction?.toUpperCase() ?? "";
    const isBullish = dirUpper === "BULLISH";

    if (typeUpper === "BOS" || typeUpper === "CHOCH") {
      if (currentCandleTime < s.time) {
        continue;
      }

      const levelFormationTime = findLevelFormationTime(s.price, s.direction, s.time, s.timeframe);
      const startTime = levelFormationTime ?? s.previous_time ?? (s.time - 900);
      let endTime = s.time;

      const dirUp = isBullish;
      const startIdx = lowerBound(startTime + 1);
      const endIdx = lowerBound(endTime);
      for (let i = startIdx; i < endIdx; i++) {
        const c = data.candles[i];
        const crossed = dirUp ? c.close > s.price : c.close < s.price;
        if (crossed) {
          endTime = c.time;
          break;
        }
      }

      if (startTime < endTime) {
        linesToDraw.push({
          price: s.price,
          startTime,
          endTime,
          color: isBullish ? '#10b981' : '#ef4444',
          lineWidth: 2,
          lineStyle: typeUpper === "BOS" ? LineStyle.Solid : LineStyle.Dashed,
          label: `${typeUpper} ${s.price.toFixed(2)}`,
          isResistance: isBullish,
        });
      }
    } else if (typeUpper === "HH" || typeUpper === "LL" || typeUpper === "LH" || typeUpper === "HL") {
      if (isLevelBrokenAtPlayhead(s, currentCandleTime)) {
        continue;
      }

      // 1. Verified peak/valley formation time (attaches line strictly to the actual candle peak/valley)
      const startTime = findPeakValleyFormationTime(s.price, typeUpper, s.time);
      if (startTime > currentCandleTime) continue;

      // 2. Check if a subsequent CHOCH or BOS event completed or broke this structural level
      const breakEvent = data.structures.find((b) => {
        const bType = b.type?.toUpperCase();
        if (bType !== "BOS" && bType !== "CHOCH") return false;
        if (b.time <= startTime || b.time > currentCandleTime) return false;
        const prevMatch = b.previous_price !== undefined && Math.abs(b.previous_price - s.price) <= 0.08;
        const priceMatch = Math.abs(b.price - s.price) <= 0.08;
        return prevMatch || priceMatch;
      });

      const startIdx = lowerBound(startTime + 1);
      const maxIdx = Math.min(startIdx + 20, data.candles.length);

      let endTime = currentCandleTime;
      let broke = false;

      if (breakEvent) {
        endTime = Math.min(breakEvent.time, currentCandleTime);
        broke = true;
      } else {
        for (let i = startIdx; i < maxIdx; i++) {
          const c = data.candles[i];
          if (c.time > currentCandleTime) break;
          const crossed = (typeUpper === "HH" || typeUpper === "LH") ? c.close > s.price : c.close < s.price;
          if (crossed) {
            endTime = c.time;
            broke = true;
            break;
          }
        }

        if (!broke && maxIdx > startIdx) {
          const maxCandleTime = data.candles[maxIdx - 1].time;
          endTime = Math.min(maxCandleTime, currentCandleTime);
        }
      }

      if (startTime < endTime) {
        const isHigh = typeUpper === "HH" || typeUpper === "LH";
        const color = isHigh ? '#60a5fa' : '#fb923c';
        linesToDraw.push({
          price: s.price,
          startTime,
          endTime,
          color,
          lineWidth: 1.5,
          lineStyle: LineStyle.Dotted,
          label: `${typeUpper} [M15] ${s.price.toFixed(2)}`,
          isResistance: isHigh,
        });
      }
    }
  }

  // Filter linesToDraw:
  // Strictly enforce single highest HH and lowest LL per active overlapping swing leg
  const filteredLinesToDraw: StructureLineItem[] = [];
  const sortedLines = [...linesToDraw].sort((a, b) => a.startTime - b.startTime);
  for (const line of sortedLines) {
    const isHh = line.label.startsWith("HH") || line.label.startsWith("LH");
    const isLl = line.label.startsWith("LL") || line.label.startsWith("HL");

    if (isHh) {
      // 1. De-duplicate identical level with same price & same formation time
      const dup = filteredLinesToDraw.find(existing => {
        const isExHh = existing.label.startsWith("HH") || existing.label.startsWith("LH");
        return isExHh && Math.abs(existing.price - line.price) <= 0.08 && existing.startTime === line.startTime;
      });
      if (dup) continue;

      // 2. Overlapping active cycle check
      const overlappingHh = filteredLinesToDraw.find(existing => {
        const isExHh = existing.label.startsWith("HH") || existing.label.startsWith("LH");
        return isExHh && (line.startTime <= existing.endTime && line.endTime >= existing.startTime);
      });

      if (overlappingHh) {
        if (line.price <= overlappingHh.price) {
          // Lower internal high in same active leg -> discard line
          continue;
        } else {
          // Higher peak in same active leg -> replace with highest peak
          const idx = filteredLinesToDraw.indexOf(overlappingHh);
          filteredLinesToDraw[idx] = line;
          continue;
        }
      }
    } else if (isLl) {
      // 1. De-duplicate identical level with same price & same formation time
      const dup = filteredLinesToDraw.find(existing => {
        const isExLl = existing.label.startsWith("LL") || existing.label.startsWith("HL");
        return isExLl && Math.abs(existing.price - line.price) <= 0.08 && existing.startTime === line.startTime;
      });
      if (dup) continue;

      // 2. Overlapping active cycle check
      const overlappingLl = filteredLinesToDraw.find(existing => {
        const isExLl = existing.label.startsWith("LL") || existing.label.startsWith("HL");
        return isExLl && (line.startTime <= existing.endTime && line.endTime >= existing.startTime);
      });

      if (overlappingLl) {
        if (line.price >= overlappingLl.price) {
          // Higher internal low in same active leg -> discard line
          continue;
        } else {
          // Lower valley in same active leg -> replace with lowest valley
          const idx = filteredLinesToDraw.indexOf(overlappingLl);
          filteredLinesToDraw[idx] = line;
          continue;
        }
      }
    }

    filteredLinesToDraw.push(line);
  }

  return filteredLinesToDraw;
}

function calculateTradeSwapLegacy(entryTs: number, exitTs: number, lotSize: number, isBuy: boolean): number {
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

function simulateTrailingSLTPLegacy(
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

function processTradesForPlayhead(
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
      const baseLot = tradeStrategyParams.lot_override > 0 ? tradeStrategyParams.lot_override : actualLot;
      const entryPriceVal = t.entry_price ?? 0;
      const ratio = (tradeStrategyParams.use_price_ratio_scaling && tradeStrategyParams.base_reference_price > 0 && entryPriceVal > 0)
        ? entryPriceVal / tradeStrategyParams.base_reference_price
        : 1.0;
      const lotSize = tradeStrategyParams.use_price_ratio_scaling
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

        if (typeLower === "buy") {
          tradeProfit = (finalExitPrice - entryPrice) * lotSize * 100 - spreadCost - commissionCost + swapCost;
        } else {
          tradeProfit = (entryPrice - finalExitPrice) * lotSize * 100 - spreadCost - commissionCost + swapCost;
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

export default function ReplayTrades() {
  const { symbol } = useMt5Symbol();
  const activeSymbolRef = useRef(symbol);
  activeSymbolRef.current = symbol;
  const priceDecimals = symbol === "EURUSD" ? 5 : 2;
  const priceMinMove = symbol === "EURUSD" ? 0.00001 : 0.01;
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const emaSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ma20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ma50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<any> | null>(null);
  const structurePrimitiveRef = useRef<StructureLinesPrimitive | null>(null);
  const tradesPrimitiveRef = useRef<TradesOverlayPrimitive | null>(null);
  const sessionZonesPrimitiveRef = useRef<SessionZonesPrimitive | null>(null);
  const supplyDemandPrimitiveRef = useRef<SupplyDemandPrimitive | null>(null);
  const liquidityPoolsPrimitiveRef = useRef<LiquidityPoolsPrimitive | null>(null);
  const clearSwingPrimitiveRef = useRef<LiquidityPoolsPrimitive | null>(null);
  const fvgPrimitiveRef = useRef<FairValueGapPrimitive | null>(null);
  const liquidityTargetPrimitiveRef = useRef<LiquidityTargetPrimitive | null>(null);
  const liquiditySnapshotCacheRef = useRef<Map<string, LiquidityTradeSnapshot>>(new Map());
  const liquidityStrategySnapshotRef = useRef<Map<string, StrategyParams>>(new Map());
  const liquidityLevelsPrimitiveRef = useRef<LiquidityLevelsPrimitive | null>(null);
  const candleTimeArrayRef = useRef<number[]>([]);
  const candleTimeMapRef = useRef<Map<number, ReplayCandle>>(new Map());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // â”€â”€ Filter state
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const [dbMonths, setDbMonths] = useState<{ year: number; month: number }[]>([]);
  const [yearFrom, setYearFrom] = useState(currentYear);
  const [monthFrom, setMonthFrom] = useState(1);
  const [yearTo, setYearTo] = useState(currentYear);
  const [monthTo, setMonthTo] = useState(currentMonth);
  const [activeTimeframe, setActiveTimeframe] = useState("M15");

  const [replayData, setReplayData] = useState<ReplayData | null>(null);
  const [allReplayData, setAllReplayData] = useState<Record<string, ReplayData>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadProgress, setLoadProgress] = useState({
    visible: false,
    percent: 0,
    step: "",
  });

  const [hoveredInfo, setHoveredInfo] = useState<{
    time: string | null;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    hoveredPrice: number | null;
  } | null>(null);

  // â”€â”€ Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [speed, setSpeed] = useState<string>("1x");

  // â”€â”€ Strategy params state
  const [strategyParams, setStrategyParams] = useState({ ...DEFAULT_STRATEGY_PARAMS });
  const [entryFilterParams, setEntryFilterParams] = useState({ ...DEFAULT_ENTRY_FILTER_PARAMS });
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [scenarioName, setScenarioName] = useState("");
  const [isStrategyPanelOpen, setIsStrategyPanelOpen] = useState(false);
  const [isPositionsPanelOpen, setIsPositionsPanelOpen] = useState(true);
  const [strategyParameterSlide, setStrategyParameterSlide] = useState<0 | 1>(0);
  const [activeStrategyBrain, setActiveStrategyBrain] = useState<1 | 2 | 3>(1);
  const [positionManagementMode, setPositionManagementMode] = useState<ReplayExecutionMode>("original");
  const [liquidityTargetToggles, setLiquidityTargetToggles] = useState({ ...DEFAULT_LIQUIDITY_TARGET_TOGGLES });
  const [liquidityManualCloses, setLiquidityManualCloses] = useState<Record<string, LiquidityManualClose>>({});
  const [threeBrainConfig, setThreeBrainConfig] = useState(() =>
    getThreeBrainConfigFromSearch(typeof window === "undefined" ? "" : window.location.search),
  );

  useEffect(() => {
    const syncThreeBrainConfig = () => setThreeBrainConfig(getThreeBrainConfigFromSearch(window.location.search));
    window.addEventListener("popstate", syncThreeBrainConfig);
    return () => window.removeEventListener("popstate", syncThreeBrainConfig);
  }, []);
  const [continuationObserverEnabled, setContinuationObserverEnabled] = useState(true);
  const [exitTargetObserverEnabled, setExitTargetObserverEnabled] = useState(true);
  const [initialBalanceInput, setInitialBalanceInput] = useState(String(DEFAULT_STRATEGY_PARAMS.initial_balance));
  const [maxBosCycleInput, setMaxBosCycleInput] = useState(String(DEFAULT_ENTRY_FILTER_PARAMS.max_bos_cycle));
  const [lotSizeInput, setLotSizeInput] = useState(String(DEFAULT_STRATEGY_PARAMS.lot_override));
  const [initialTpDistInput, setInitialTpDistInput] = useState(String(DEFAULT_STRATEGY_PARAMS.initial_tp_dist));
  const [slSafetyBufferInput, setSlSafetyBufferInput] = useState(String(DEFAULT_STRATEGY_PARAMS.sl_safety_buffer));
  const [minSlDistInput, setMinSlDistInput] = useState(String(DEFAULT_STRATEGY_PARAMS.min_sl_dist));
  const [maxSlDistInput, setMaxSlDistInput] = useState(String(DEFAULT_STRATEGY_PARAMS.max_sl_dist));
  const [trailingDistanceInput, setTrailingDistanceInput] = useState(String(DEFAULT_STRATEGY_PARAMS.trailing_distance));
  const [tpTriggerInput, setTpTriggerInput] = useState(String(DEFAULT_STRATEGY_PARAMS.tp_trigger));
  const [tpEkspansiInput, setTpEkspansiInput] = useState(String(DEFAULT_STRATEGY_PARAMS.tp_ekspansi));
  const [maxEkspansiInput, setMaxEkspansiInput] = useState(String(DEFAULT_STRATEGY_PARAMS.max_ekspansi));
  const [beTriggerInput, setBeTriggerInput] = useState(String(DEFAULT_STRATEGY_PARAMS.breakeven_trigger));
  const [beBufferInput, setBeBufferInput] = useState(String(DEFAULT_STRATEGY_PARAMS.breakeven_buffer));
  const [atrPeriodInput, setAtrPeriodInput] = useState(String(DEFAULT_STRATEGY_PARAMS.atr_period));
  const [atrSlMultInput, setAtrSlMultInput] = useState(String(DEFAULT_STRATEGY_PARAMS.atr_sl_multiplier));
  const [atrTpMultInput, setAtrTpMultInput] = useState(String(DEFAULT_STRATEGY_PARAMS.atr_tp_multiplier));
  const [baseRefPriceInput, setBaseRefPriceInput] = useState(String(DEFAULT_STRATEGY_PARAMS.base_reference_price));
  const [profitTargetExitInput, setProfitTargetExitInput] = useState(String(DEFAULT_STRATEGY_PARAMS.profit_target_exit_usd));
  // LLM trade setup (replay)
  const [useLLMSetup, setUseLLMSetup] = useState(false);
  const [llmRecommendation, setLlmRecommendation] = useState<any | null>(null);
  const [llmLoading, setLlmLoading] = useState(false);
  // Decision engine toggle: "rule" (SmartRuleEngine) or "llm" (LLMDecisionEngine) or "off"
  const [decisionEngine, setDecisionEngine] = useState<"rule" | "llm" | "off">("off");
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  // LLM-executed positions â€” kept separate so they survive replay re-renders.
  const [llmPositions, setLlmPositions] = useState<any[]>([]);
  const [isMa20Visible, setIsMa20Visible] = useState(true);
  const [isMa50Visible, setIsMa50Visible] = useState(true);

  // â”€â”€ Position Planner (TradingView Style)
  const [plannerTool, setPlannerTool] = useState<"none" | "long" | "short">("none");
  const [selectedRrRatio, setSelectedRrRatio] = useState<number>(2.0);
  const [activePlanner, setActivePlanner] = useState<PositionPlanner | null>(null);

  // â”€â”€ Cut / Jump to Bar Replay (TradingView Bar Replay )
  const [isCutMode, setIsCutMode] = useState<boolean>(false);
  const [cutHoverInfo, setCutHoverInfo] = useState<{
    x: number;
    time: number;
    index: number;
    formattedTime: string;
  } | null>(null);
  const isCutModeRef = useRef<boolean>(false);
  const [isAutoFollowEnabled, setIsAutoFollowEnabled] = useState<boolean>(true);
  const isAutoFollowEnabledRef = useRef<boolean>(true);

  useEffect(() => {
    isCutModeRef.current = isCutMode;
  }, [isCutMode]);

  useEffect(() => {
    isAutoFollowEnabledRef.current = isAutoFollowEnabled;
  }, [isAutoFollowEnabled]);

  const plannerToolRef = useRef<"none" | "long" | "short">("none");
  const selectedRrRatioRef = useRef<number>(2.0);
  const replayDataRef = useRef<ReplayData | null>(null);
  const allReplayDataRef = useRef<Record<string, ReplayData>>({});
  const strategyParamsRef = useRef<StrategyParams>(DEFAULT_STRATEGY_PARAMS);
  const activePlannerRef = useRef<PositionPlanner | null>(null);
  const currentIndexRef = useRef<number>(0);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    plannerToolRef.current = plannerTool;
  }, [plannerTool]);

  useEffect(() => {
    selectedRrRatioRef.current = selectedRrRatio;
  }, [selectedRrRatio]);

  useEffect(() => {
    replayDataRef.current = replayData;
  }, [replayData]);

  useEffect(() => {
    allReplayDataRef.current = allReplayData;
  }, [allReplayData]);

  useEffect(() => {
    strategyParamsRef.current = strategyParams;
  }, [strategyParams]);

  useEffect(() => {
    activePlannerRef.current = activePlanner;
  }, [activePlanner]);

  // â”€â”€ Position Planner Input Strings (Free delete & typing) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [plannerEntryInput, setPlannerEntryInput] = useState("");
  const [plannerTpInput, setPlannerTpInput] = useState("");
  const [plannerSlInput, setPlannerSlInput] = useState("");
  const [plannerLotInput, setPlannerLotInput] = useState("");
  const [plannerRiskInput, setPlannerRiskInput] = useState("");

  useEffect(() => {
    if (activePlanner) {
      if (document.activeElement?.getAttribute("data-planner-input") !== "entry") {
        setPlannerEntryInput(activePlanner.entryPrice.toFixed(2));
      }
      if (document.activeElement?.getAttribute("data-planner-input") !== "tp") {
        setPlannerTpInput(activePlanner.tpPrice.toFixed(2));
      }
      if (document.activeElement?.getAttribute("data-planner-input") !== "sl") {
        setPlannerSlInput(activePlanner.slPrice.toFixed(2));
      }
      if (document.activeElement?.getAttribute("data-planner-input") !== "lot") {
        setPlannerLotInput(activePlanner.lotSize.toFixed(2));
      }
      if (document.activeElement?.getAttribute("data-planner-input") !== "risk") {
        setPlannerRiskInput(String(activePlanner.riskAmountUsd || 100));
      }
    }
  }, [
    activePlanner?.entryPrice,
    activePlanner?.tpPrice,
    activePlanner?.slPrice,
    activePlanner?.lotSize,
    activePlanner?.riskAmountUsd,
    activePlanner?.type,
  ]);

  // â”€â”€ Draggable Floating Panels State â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [toolbarPos, setToolbarPos] = useState<{ x: number; y: number }>({ x: 24, y: 64 });
  const [hudCardPos, setHudCardPos] = useState<{ x: number; y: number }>({ x: 24, y: 124 });
  const [isHudMinimized, setIsHudMinimized] = useState(false);

  const isDraggingToolbarRef = useRef(false);
  const toolbarDragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleToolbarMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    isDraggingToolbarRef.current = true;
    toolbarDragOffsetRef.current = {
      x: e.clientX - toolbarPos.x,
      y: e.clientY - toolbarPos.y,
    };
    e.stopPropagation();
  };

  const isDraggingHudRef = useRef(false);
  const hudDragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleHudMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    isDraggingHudRef.current = true;
    hudDragOffsetRef.current = {
      x: e.clientX - hudCardPos.x,
      y: e.clientY - hudCardPos.y,
    };
    e.stopPropagation();
  };

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isDraggingToolbarRef.current) {
        const newX = Math.max(10, Math.min(window.innerWidth - 260, e.clientX - toolbarDragOffsetRef.current.x));
        const newY = Math.max(10, Math.min(window.innerHeight - 60, e.clientY - toolbarDragOffsetRef.current.y));
        setToolbarPos({ x: newX, y: newY });
      }
      if (isDraggingHudRef.current) {
        const newX = Math.max(10, Math.min(window.innerWidth - 380, e.clientX - hudDragOffsetRef.current.x));
        const newY = Math.max(10, Math.min(window.innerHeight - 80, e.clientY - hudDragOffsetRef.current.y));
        setHudCardPos({ x: newX, y: newY });
      }
    };

    const handleGlobalMouseUp = () => {
      isDraggingToolbarRef.current = false;
      isDraggingHudRef.current = false;
    };

    window.addEventListener("mousemove", handleGlobalMouseMove);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [toolbarPos, hudCardPos]);

  // â”€â”€ Position Planner Interactive Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const updatePlannerEntry = (newEntry: number) => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const slDist = Math.abs(prev.entryPrice - prev.slPrice);
      const tpDist = Math.abs(prev.tpPrice - prev.entryPrice);
      const newSL = prev.type === "long" ? newEntry - slDist : newEntry + slDist;
      const newTP = prev.type === "long" ? newEntry + tpDist : newEntry - tpDist;
      return {
        ...prev,
        entryPrice: newEntry,
        slPrice: newSL,
        tpPrice: newTP,
      };
    });
  };

  const updatePlannerSLPrice = (newSL: number) => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const slDist = Math.max(1, Math.abs(prev.entryPrice - newSL));
      const validSL = prev.type === "long" ? prev.entryPrice - slDist : prev.entryPrice + slDist;
      // Keep TP fixed in place when SL is moved!
      const tpDist = Math.abs(prev.tpPrice - prev.entryPrice);
      const newRR = Number((tpDist / slDist).toFixed(2));
      let newLot = prev.lotSize;
      if (prev.isAutoRisk && prev.riskAmountUsd) {
        newLot = Math.max(0.01, Math.min(50, Number((prev.riskAmountUsd / (slDist * 100)).toFixed(2))));
      }
      return {
        ...prev,
        slPrice: validSL,
        riskRewardRatio: newRR,
        lotSize: newLot,
      };
    });
  };

  const adjustPlannerSLDistance = (deltaUsd: number) => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const currentSlDist = Math.abs(prev.entryPrice - prev.slPrice);
      const newSlDist = Math.max(2, currentSlDist + deltaUsd);
      const newSL = prev.type === "long" ? prev.entryPrice - newSlDist : prev.entryPrice + newSlDist;
      // Keep TP fixed in place!
      const tpDist = Math.abs(prev.tpPrice - prev.entryPrice);
      const newRR = Number((tpDist / newSlDist).toFixed(2));
      let newLot = prev.lotSize;
      if (prev.isAutoRisk && prev.riskAmountUsd) {
        newLot = Math.max(0.01, Math.min(50, Number((prev.riskAmountUsd / (newSlDist * 100)).toFixed(2))));
      }
      return {
        ...prev,
        slPrice: newSL,
        riskRewardRatio: newRR,
        lotSize: newLot,
      };
    });
  };

  const updatePlannerTPPrice = (newTP: number) => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const slDist = Math.max(1, Math.abs(prev.entryPrice - prev.slPrice));
      const tpDist = Math.max(1, Math.abs(newTP - prev.entryPrice));
      const validTP = prev.type === "long" ? prev.entryPrice + tpDist : prev.entryPrice - tpDist;
      const newRR = Number((tpDist / slDist).toFixed(2));
      return {
        ...prev,
        tpPrice: validTP,
        riskRewardRatio: newRR,
      };
    });
  };

  const adjustPlannerTPDistance = (deltaUsd: number) => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const slDist = Math.max(1, Math.abs(prev.entryPrice - prev.slPrice));
      const currentTpDist = Math.abs(prev.tpPrice - prev.entryPrice);
      const newTpDist = Math.max(2, currentTpDist + deltaUsd);
      const newTP = prev.type === "long" ? prev.entryPrice + newTpDist : prev.entryPrice - newTpDist;
      const newRR = Number((newTpDist / slDist).toFixed(2));
      return {
        ...prev,
        tpPrice: newTP,
        riskRewardRatio: newRR,
      };
    });
  };

  const snapPlannerStructure = () => {
    setActivePlanner((prev) => {
      if (!prev || !replayData) return prev;
      const currentStructures = replayData.structures ?? [];
      if (prev.type === "long") {
        const lastLL = getLastAcceptedLL(prev.entryTime, currentStructures);
        if (lastLL !== null) {
          const slPrice = lastLL - 2.00;
          const slDist = Math.max(5, prev.entryPrice - slPrice);
          const finalSL = prev.entryPrice - slDist;
          const finalTP = prev.entryPrice + (slDist * prev.riskRewardRatio);
          let newLot = prev.lotSize;
          if (prev.isAutoRisk && prev.riskAmountUsd) {
            newLot = Math.max(0.01, Math.min(50, Number((prev.riskAmountUsd / (slDist * 100)).toFixed(2))));
          }
          return { ...prev, slPrice: finalSL, tpPrice: finalTP, lotSize: newLot };
        }
      } else {
        const lastHH = getLastAcceptedHH(prev.entryTime, currentStructures);
        if (lastHH !== null) {
          const slPrice = lastHH + 2.00;
          const slDist = Math.max(5, slPrice - prev.entryPrice);
          const finalSL = prev.entryPrice + slDist;
          const finalTP = prev.entryPrice - (slDist * prev.riskRewardRatio);
          let newLot = prev.lotSize;
          if (prev.isAutoRisk && prev.riskAmountUsd) {
            newLot = Math.max(0.01, Math.min(50, Number((prev.riskAmountUsd / (slDist * 100)).toFixed(2))));
          }
          return { ...prev, slPrice: finalSL, tpPrice: finalTP, lotSize: newLot };
        }
      }
      return prev;
    });
  };

  const togglePlannerType = () => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const nextType = prev.type === "long" ? "short" : "long";
      const slDist = Math.abs(prev.entryPrice - prev.slPrice);
      const tpDist = Math.abs(prev.tpPrice - prev.entryPrice);
      const newSL = nextType === "long" ? prev.entryPrice - slDist : prev.entryPrice + slDist;
      const newTP = nextType === "long" ? prev.entryPrice + tpDist : prev.entryPrice - tpDist;
      return {
        ...prev,
        type: nextType,
        slPrice: newSL,
        tpPrice: newTP,
      };
    });
  };

  const updatePlannerLot = (lot: number) => {
    setActivePlanner((prev) => (prev ? { ...prev, lotSize: lot, isAutoRisk: false } : null));
  };

  const updatePlannerRiskAmount = (riskUsd: number) => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const slDist = Math.max(1, Math.abs(prev.entryPrice - prev.slPrice));
      const calculatedLot = Math.max(0.01, Math.min(50, Number((riskUsd / (slDist * 100)).toFixed(2))));
      return {
        ...prev,
        riskAmountUsd: riskUsd,
        lotSize: calculatedLot,
        isAutoRisk: true,
      };
    });
  };

  // â”€â”€ Drag & Drop Position Lines & 2D Free Move on Chart Canvas â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [dragMode, setDragMode] = useState<"none" | "tp" | "sl" | "entry" | "width" | "move">("none");
  const dragModeRef = useRef<"none" | "tp" | "sl" | "entry" | "width" | "move">("none");
  const [hoveredDragTarget, setHoveredDragTarget] = useState<"none" | "tp" | "sl" | "entry" | "width" | "move">("none");
  const [dragMousePos, setDragMousePos] = useState<{ x: number; y: number } | null>(null);

  const dragStartRef = useRef<{
    mouseX: number;
    mouseY: number;
    entryPrice: number;
    slPrice: number;
    tpPrice: number;
    entryTime: number;
    exitTime: number;
      durationBars: number;
  } | null>(null);

  // Keyboard shortcut: Escape to cancel Cut Mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isCutMode) {
        setIsCutMode(false);
        setCutHoverInfo(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCutMode]);

  const getTimeToCanvasX = (time: number): number | null => {
    if (!chartRef.current) return null;
    const timeScale = chartRef.current.timeScale();
    const x = timeScale.timeToCoordinate(time as any);
    if (x !== null) return x;

    // Extrapolate for future time from current active candle
    const currentData = replayDataRef.current;
    if (!currentData || currentData.candles.length === 0) return null;
    const curIdx = currentIndexRef.current;
    const activeIdx = Math.max(0, Math.min(curIdx > 0 ? curIdx - 1 : currentData.candles.length - 1, currentData.candles.length - 1));
    const lastCandle = currentData.candles[activeIdx];
    if (!lastCandle) return null;

    const lastCandleX = timeScale.timeToCoordinate(lastCandle.time as any);
    if (lastCandleX === null) return null;

    const barSpacing = (timeScale.options() as any)?.barSpacing || 6;
    const secondsPerBar = activeTimeframe === "W1" || activeTimeframe === "Week" ? 604800 : activeTimeframe === "D1" || activeTimeframe === "Day" ? 86400 : activeTimeframe === "H4" ? 14400 : activeTimeframe === "H1" ? 3600 : activeTimeframe === "M30" ? 1800 : 900;
    const barsAhead = (time - lastCandle.time) / secondsPerBar;
    return lastCandleX + barsAhead * barSpacing;
  };

  const handleChartMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!chartContainerRef.current) return;
    const rect = chartContainerRef.current.getBoundingClientRect();
    const mouseY = e.clientY - rect.top;
    const mouseX = e.clientX - rect.left;

    // â”€â”€ Handle Cut / Jump to Bar Click (TradingView Bar Replay) â”€â”€
    if ((isCutModeRef.current || e.altKey) && replayDataRef.current && chartRef.current) {
      const timeScale = chartRef.current.timeScale();
      const time = timeScale.coordinateToTime(mouseX);
      const data = replayDataRef.current;
      let targetIdx = -1;
      if (time !== null && time !== undefined) {
        const targetTs = Number(time);
        let minDiff = Infinity;
        for (let i = 0; i < data.candles.length; i++) {
          const diff = Math.abs(data.candles[i].time - targetTs);
          if (diff < minDiff) {
            minDiff = diff;
            targetIdx = i;
          }
        }
      } else if (cutHoverInfo) {
        targetIdx = cutHoverInfo.index;
      }

      if (targetIdx !== -1) {
        if (isPlaying) stopPlayback();
        const newIdx = targetIdx + 1; // Include the selected candle
        setChartDataToIndex(newIdx, data);
        setCurrentIndex(newIdx);
        setIsCutMode(false);
        setCutHoverInfo(null);
        e.stopPropagation();
        return;
      }
    }

    if (!activePlannerRef.current || !candleSeriesRef.current || !chartContainerRef.current) return;

    const entryY = candleSeriesRef.current.priceToCoordinate(activePlannerRef.current.entryPrice);
    const tpY = candleSeriesRef.current.priceToCoordinate(activePlannerRef.current.tpPrice);
    const slY = candleSeriesRef.current.priceToCoordinate(activePlannerRef.current.slPrice);
    const exitTs = activePlannerRef.current.exitTime ?? (activePlannerRef.current.entryTime + (activePlannerRef.current.durationBars || 15) * 900);
    const entryX = getTimeToCanvasX(activePlannerRef.current.entryTime);
    const exitX = getTimeToCanvasX(exitTs);

    const minY = Math.min(tpY ?? 9999, slY ?? 9999, entryY ?? 9999);
    const maxY = Math.max(tpY ?? -9999, slY ?? -9999, entryY ?? -9999);
    const minX = Math.min(entryX ?? -9999, exitX ?? -9999);
    const maxX = Math.max(entryX ?? 9999, exitX ?? 9999);

    dragStartRef.current = {
      mouseX,
      mouseY,
      entryPrice: activePlannerRef.current.entryPrice,
      slPrice: activePlannerRef.current.slPrice,
      tpPrice: activePlannerRef.current.tpPrice,
      entryTime: activePlannerRef.current.entryTime,
      exitTime: exitTs,
      durationBars: activePlannerRef.current.durationBars || 15,
    };

    if (exitX !== null && Math.abs(mouseX - exitX) <= 14 && mouseY >= minY - 10 && mouseY <= maxY + 10) {
      dragModeRef.current = "width";
      setDragMode("width");
      chartRef.current?.applyOptions({ handleScroll: false, handleScale: false });
      e.stopPropagation();
    } else if (tpY !== null && Math.abs(mouseY - tpY) <= 12) {
      dragModeRef.current = "tp";
      setDragMode("tp");
      chartRef.current?.applyOptions({ handleScroll: false, handleScale: false });
      e.stopPropagation();
    } else if (slY !== null && Math.abs(mouseY - slY) <= 12) {
      dragModeRef.current = "sl";
      setDragMode("sl");
      chartRef.current?.applyOptions({ handleScroll: false, handleScale: false });
      e.stopPropagation();
    } else if (minX !== -9999 && maxX !== 9999 && mouseX >= minX - 12 && mouseX <= maxX + 12 && mouseY >= minY - 10 && mouseY <= maxY + 10) {
      dragModeRef.current = "move";
      setDragMode("move");
      chartRef.current?.applyOptions({ handleScroll: false, handleScale: false });
      e.stopPropagation();
    }
  };

  const handleChartMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!chartContainerRef.current) return;
    const rect = chartContainerRef.current.getBoundingClientRect();
    const mouseY = e.clientY - rect.top;
    const mouseX = e.clientX - rect.left;

    // â”€â”€ Handle Cut / Jump to Bar hover (TradingView Cut Line) â”€â”€
    if ((isCutModeRef.current || e.altKey) && replayDataRef.current && chartRef.current) {
      const timeScale = chartRef.current.timeScale();
      const time = timeScale.coordinateToTime(mouseX);
      const data = replayDataRef.current;
      if (time !== null && data.candles.length > 0) {
        const targetTs = Number(time);
        let closestIdx = -1;
        let minDiff = Infinity;
        for (let i = 0; i < data.candles.length; i++) {
          const diff = Math.abs(data.candles[i].time - targetTs);
          if (diff < minDiff) {
            minDiff = diff;
            closestIdx = i;
          }
        }
        if (closestIdx !== -1) {
          const c = data.candles[closestIdx];
          const d = new Date(c.time * 1000);
          const y = d.getUTCFullYear();
          const m = String(d.getUTCMonth() + 1).padStart(2, "0");
          const day = String(d.getUTCDate()).padStart(2, "0");
          const h = String(d.getUTCHours()).padStart(2, "0");
          const min = String(d.getUTCMinutes()).padStart(2, "0");
          setCutHoverInfo({
            x: mouseX,
            time: c.time,
            index: closestIdx,
            formattedTime: `${y}-${m}-${day} ${h}:${min} UTC`,
          });
        }
      }
      return;
    } else {
      if (cutHoverInfo !== null) setCutHoverInfo(null);
    }

    if (!activePlannerRef.current || !candleSeriesRef.current || !chartContainerRef.current) return;

    if (dragModeRef.current !== "none") {
      setDragMousePos({ x: mouseX, y: mouseY });

      if (dragModeRef.current === "width" && dragStartRef.current) {
        const currentStart = dragStartRef.current;
        const tsOptions = chartRef.current?.timeScale().options() as any;
        const barSpacing = tsOptions?.barSpacing || 6;
        const secondsPerBar = activeTimeframe === "W1" || activeTimeframe === "Week" ? 604800 : activeTimeframe === "D1" || activeTimeframe === "Day" ? 86400 : activeTimeframe === "H4" ? 14400 : activeTimeframe === "H1" ? 3600 : activeTimeframe === "M30" ? 1800 : 900;

        const pixelDeltaX = mouseX - currentStart.mouseX;
        const barsDelta = Math.round(pixelDeltaX / barSpacing);
        const newDurationBars = Math.max(2, currentStart.durationBars + barsDelta);
        const newExitTime = currentStart.entryTime + newDurationBars * secondsPerBar;

        setActivePlanner((prev) => (prev ? { ...prev, exitTime: newExitTime, durationBars: newDurationBars } : null));
        return;
      }

      if (dragModeRef.current === "move" && dragStartRef.current) {
        const price = candleSeriesRef.current.coordinateToPrice(mouseY);
        const currentStart = dragStartRef.current;

        const initialEntryPrice = currentStart.entryPrice;
        const slOffset = currentStart.slPrice - initialEntryPrice;
        const tpOffset = currentStart.tpPrice - initialEntryPrice;

        const newEntryPrice = price !== null ? price : initialEntryPrice;
        const newSlPrice = newEntryPrice + slOffset;
        const newTpPrice = newEntryPrice + tpOffset;

        const tsOptions = chartRef.current?.timeScale().options() as any;
        const barSpacing = tsOptions?.barSpacing || 6;
        const secondsPerBar = activeTimeframe === "W1" || activeTimeframe === "Week" ? 604800 : activeTimeframe === "D1" || activeTimeframe === "Day" ? 86400 : activeTimeframe === "H4" ? 14400 : activeTimeframe === "H1" ? 3600 : activeTimeframe === "M30" ? 1800 : 900;

        const pixelDeltaX = mouseX - currentStart.mouseX;
        const barsDelta = Math.round(pixelDeltaX / barSpacing);
        const timeDelta = barsDelta * secondsPerBar;

        const newEntryTime = Math.max(0, currentStart.entryTime + timeDelta);
        const newExitTime = Math.max(newEntryTime + secondsPerBar, currentStart.exitTime + timeDelta);

        setActivePlanner((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            entryPrice: newEntryPrice,
            slPrice: newSlPrice,
            tpPrice: newTpPrice,
            entryTime: newEntryTime,
            exitTime: newExitTime,
          };
        });
        return;
      }

      const price = candleSeriesRef.current.coordinateToPrice(mouseY);
      if (price === null) return;

      if (dragModeRef.current === "tp") {
        updatePlannerTPPrice(price);
      } else if (dragModeRef.current === "sl") {
        updatePlannerSLPrice(price);
      }
      return;
    }

    const entryY = candleSeriesRef.current.priceToCoordinate(activePlannerRef.current.entryPrice);
    const tpY = candleSeriesRef.current.priceToCoordinate(activePlannerRef.current.tpPrice);
    const slY = candleSeriesRef.current.priceToCoordinate(activePlannerRef.current.slPrice);
    const exitTs = activePlannerRef.current.exitTime ?? (activePlannerRef.current.entryTime + (activePlannerRef.current.durationBars || 15) * 900);
    const entryX = getTimeToCanvasX(activePlannerRef.current.entryTime);
    const exitX = getTimeToCanvasX(exitTs);

    const minY = Math.min(tpY ?? 9999, slY ?? 9999, entryY ?? 9999);
    const maxY = Math.max(tpY ?? -9999, slY ?? -9999, entryY ?? -9999);
    const minX = Math.min(entryX ?? -9999, exitX ?? -9999);
    const maxX = Math.max(entryX ?? 9999, exitX ?? 9999);

    if (exitX !== null && Math.abs(mouseX - exitX) <= 14 && mouseY >= minY - 10 && mouseY <= maxY + 10) {
      setHoveredDragTarget("width");
      setDragMousePos({ x: mouseX, y: mouseY });
    } else if (tpY !== null && Math.abs(mouseY - tpY) <= 14) {
      setHoveredDragTarget("tp");
      setDragMousePos({ x: mouseX, y: mouseY });
    } else if (slY !== null && Math.abs(mouseY - slY) <= 14) {
      setHoveredDragTarget("sl");
      setDragMousePos({ x: mouseX, y: mouseY });
    } else if (minX !== -9999 && maxX !== 9999 && mouseX >= minX - 12 && mouseX <= maxX + 12 && mouseY >= minY - 10 && mouseY <= maxY + 10) {
      setHoveredDragTarget("move");
      setDragMousePos({ x: mouseX, y: mouseY });
    } else {
      if (hoveredDragTarget !== "none") setHoveredDragTarget("none");
      if (dragMousePos !== null) setDragMousePos(null);
    }
  };

  const handleChartMouseUp = () => {
    if (dragModeRef.current !== "none") {
      dragModeRef.current = "none";
      setDragMode("none");
      dragStartRef.current = null;
      chartRef.current?.applyOptions({ handleScroll: true, handleScale: true });
    }
  };

  const handleChartMouseLeave = () => {
    if (cutHoverInfo !== null) setCutHoverInfo(null);
    if (dragModeRef.current !== "none") {
      dragModeRef.current = "none";
      setDragMode("none");
      dragStartRef.current = null;
      chartRef.current?.applyOptions({ handleScroll: true, handleScale: true });
    }
    setHoveredDragTarget("none");
    setDragMousePos(null);
  };


  // ponytail: memoize the per-TF candle arrays individually so D1/W1 (or other
  // unused timeframes) additions to allReplayData don't invalidate the heavy
  // getProcessedReplayTrades computation. Only M15/H1/H4 candles feed the filter.
  const m15Candles = useMemo(
    () => (allReplayData.M15 ?? (replayData?.meta?.timeframe === "M15" ? replayData : null))?.candles ?? replayData?.candles ?? [],
    [allReplayData.M15, replayData],
  );
  const h1Candles = useMemo(
    () => allReplayData.H1?.candles ?? [],
    [allReplayData.H1],
  );
  const h4Candles = useMemo(
    () => allReplayData.H4?.candles ?? [],
    [allReplayData.H4],
  );

  const processedTradesMemo = useMemo(() => {
    if (!replayData) return { executedTrades: [], rejectedTrades: [] };
    return getProcessedReplayTrades(
      replayData,
      replayData.structures,
      entryFilterParams,
      m15Candles,
      h1Candles,
      h4Candles,
      useLLMSetup || decisionEngine === "llm",
    );
  }, [replayData, entryFilterParams, useLLMSetup, decisionEngine, m15Candles, h1Candles, h4Candles]);

  const getFilteredTrades = useCallback(
    (data: ReplayData) => {
      return processedTradesMemo.executedTrades;
    },
    [processedTradesMemo]
  );

  // Running stats
  const [runningProfit, setRunningProfit] = useState(0);
  const [tradeStats, setTradeStats] = useState({ total: 0, wins: 0, losses: 0 });
  const [activePositions, setActivePositions] = useState<any[]>([]);

  // â”€â”€ LLM Trade Setup: request recommendation from backend â”€â”€
  const llmAbortControllerRef = useRef<AbortController | null>(null);

  const cancelLLMSetup = useCallback(() => {
    if (llmAbortControllerRef.current) {
      llmAbortControllerRef.current.abort();
      llmAbortControllerRef.current = null;
    }
    setLlmLoading(false);
    setDecisionLoading(false);
  }, []);

  const requestLLMSetup = useCallback(async (structureEvent?: any) => {
    if (!replayData || currentIndex === 0) {
      setDecisionError("Pilih candle terlebih dahulu");
      return;
    }

    // Cancel any previous pending LLM request
    if (llmAbortControllerRef.current) {
      llmAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    llmAbortControllerRef.current = controller;

    let entryTs: number;
    let entryPrice: number;
    let structure: string;

    const candle = currentIndex > 0 ? (replayData.candles[currentIndex - 1] || replayData.candles[0]) : replayData.candles[0];

    if (structureEvent) {
      entryTs = structureEvent.time ?? candle?.time ?? 0;
      entryPrice = structureEvent.price ?? candle?.close ?? 0;
      const dir = structureEvent.direction ? ` (${structureEvent.direction})` : "";
      structure = `${structureEvent.type || "STRUCTURE"}${dir}`;
    } else {
      const active = activePositions.find(p => !p.is_closed && !p.is_rejected);
      if (active) {
        entryTs = active.entry_time ?? candle?.time ?? 0;
        entryPrice = active.entry_price ?? candle?.close ?? 0;
        structure = active.signal_type || "ACTIVE_TRADE";
      } else {
        entryTs = candle?.time ?? 0;
        entryPrice = candle?.close ?? 0;
        const latestStruct = [...replayData.structures]
          .reverse()
          .find(s => s.time <= entryTs);
        if (latestStruct) {
          const dir = latestStruct.direction ? ` (${latestStruct.direction})` : "";
          structure = `${latestStruct.type || "STRUCTURE"}${dir}`;
        } else {
          structure = "MANUAL_REPLAY_ANALYSIS";
        }
      }
    }

    setLlmLoading(true);
    setDecisionLoading(true);
    setDecisionError(null);
    setLlmRecommendation(null);

    try {
      // Compute ATR for volatility context
      const atr = calculateATR(replayData.candles, entryTs, strategyParams.atr_period);
      const priorCandles = replayData.candles.filter(c => c.time <= entryTs).slice(-30);
      const localCandles = priorCandles.slice(-10);
      const candlesSummary = priorCandles.length > 0
        ? `recent 10-bar local pullback: high=${Math.max(...localCandles.map(c => c.high)).toFixed(2)}, low=${Math.min(...localCandles.map(c => c.low)).toFixed(2)} | 30-bar range: swingHigh=${Math.max(...priorCandles.map(c => c.high)).toFixed(2)}, swingLow=${Math.min(...priorCandles.map(c => c.low)).toFixed(2)}, lastClose=${priorCandles[priorCandles.length - 1].close.toFixed(2)}`
        : "no prior candles";

      // Calculate live multi-timeframe indicator data & candle quality
      const loadedMap = allReplayDataRef.current || allReplayData;
      const m15Candles = loadedMap.M15?.candles ?? replayData.candles;
      let h1Candles = loadedMap.H1?.candles ?? [];
      let h4Candles = loadedMap.H4?.candles ?? [];

      // Auto-fetch H1 on-the-fly if not yet present in memory
      if (h1Candles.length === 0) {
        try {
          const h1Data = await fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, "H1", symbol);
          if (h1Data?.candles && h1Data.candles.length > 0) {
            h1Candles = h1Data.candles;
            setAllReplayData(prev => ({ ...prev, H1: h1Data }));
            allReplayDataRef.current = { ...allReplayDataRef.current, H1: h1Data };
          }
        } catch (err) {
          console.warn("[LLM Setup] Auto-fetch H1 candles fallback warning:", err);
        }
      }

      // Auto-fetch H4 on-the-fly if not yet present in memory
      if (h4Candles.length === 0) {
        try {
          const h4Data = await fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, "H4", symbol);
          if (h4Data?.candles && h4Data.candles.length > 0) {
            h4Candles = h4Data.candles;
            setAllReplayData(prev => ({ ...prev, H4: h4Data }));
            allReplayDataRef.current = { ...allReplayDataRef.current, H4: h4Data };
          }
        } catch (err) {
          console.warn("[LLM Setup] Auto-fetch H4 candles fallback warning:", err);
        }
      }

      const m15Index = getCandleIndexAtOrBefore(m15Candles, entryTs);
      const m15Candle = m15Index > 0 ? m15Candles[m15Index - 1] : (m15Index >= 0 ? m15Candles[m15Index] : null);
      const m15Ema = m15Candle?.ema200 ?? null;
      const range = m15Candle ? m15Candle.high - m15Candle.low : 0;
      const bodyRatioPct = (m15Candle && range > 0)
        ? Math.round((Math.abs(m15Candle.close - m15Candle.open) / range) * 100)
        : null;

      const h1Candle = getCandleAtOrBefore(h1Candles, entryTs);
      const h1Ema = h1Candle?.ema200 ?? null;
      const h4Index = getCandleIndexAtOrBefore(h4Candles, entryTs);
      const h4Candle = h4Index >= 0 ? h4Candles[h4Index] : null;
      const h4Ema = h4Candle?.ema200 ?? null;

      const utcHour = new Date(entryTs * 1000).getUTCHours();
      let sessionName = "Asian / Rollover Session (00:00 - 06:00 UTC)";
      if (utcHour >= 7 && utcHour < 12) sessionName = "London Session (07:00 - 12:00 UTC)";
      else if (utcHour >= 12 && utcHour < 16) sessionName = "London / NY Overlap Peak (12:00 - 16:00 UTC)";
      else if (utcHour >= 16 && utcHour < 21) sessionName = "New York Session (16:00 - 21:00 UTC)";

      // Extract SMC obstacles (Supply/Demand & Liquidity Pools) for LLM high-probability TP
      const sdZones = calculateSupplyDemandZones(replayData.candles, replayData.structures, entryTs);
      const activeSupply = sdZones.filter(z => z.type === "SUPPLY" && !z.isMitigated && z.bottomPrice > entryPrice).sort((a, b) => a.bottomPrice - b.bottomPrice)[0];
      const activeDemand = sdZones.filter(z => z.type === "DEMAND" && !z.isMitigated && z.topPrice < entryPrice).sort((a, b) => b.topPrice - a.topPrice)[0];

      const pools = calculateLiquidityPools(replayData.candles, replayData.structures, entryTs);
      const activeBsl = pools.filter(p => p.type === "BSL" && !p.isSwept && p.price > entryPrice).sort((a, b) => a.price - b.price)[0];
      const activeSsl = pools.filter(p => p.type === "SSL" && !p.isSwept && p.price < entryPrice).sort((a, b) => b.price - a.price)[0];

      // Calculate Structure Cycle and EMA Stretch Ratio for Exhaustion Analysis
      const structType = structure.toUpperCase().includes("SELL") || structure.toUpperCase().includes("BEARISH") ? "SELL" : "BUY";
      const { latestType, bosCycle } = getEntryStructureInfo(entryTs, replayData.structures, structType);
      const isChoch = structure.toUpperCase().includes("CHOCH") || latestType === "CHOCH";
      const currentBos = Math.max(1, bosCycle);
      const emaStretchRatio = m15Ema && atr && atr > 0 ? Number((Math.abs(entryPrice - m15Ema) / atr).toFixed(2)) : null;

      let exhaustionStage = `FRESH_CYCLE (BOS #${currentBos} - Konfirmasi Awal Tren Baru)`;
      if (isChoch) {
        exhaustionStage = "REVERSAL_SHIFT (CHOCH - Awal Pembalikan Arah / Siklus #0)";
      } else if (bosCycle >= 4 || (emaStretchRatio !== null && emaStretchRatio > 3.5)) {
        exhaustionStage = `OVEREXTENDED (BOS #${currentBos}, Regangan EMA ${emaStretchRatio ?? "n/a"}x ATR - Risiko Kelelahan Tinggi)`;
      } else if (bosCycle >= 2) {
        exhaustionStage = `MID_CYCLE (BOS #${bosCycle}, Regangan EMA ${emaStretchRatio ?? "n/a"}x ATR - Ekspansi Sehat)`;
      }

      const marketContext = {
        m15_ema200: m15Ema ? Number(m15Ema.toFixed(2)) : null,
        m15_trend: m15Ema && m15Candle ? (m15Candle.close > m15Ema ? `BULLISH (Price above M15 EMA200 $${m15Ema.toFixed(2)})` : `BEARISH (Price below M15 EMA200 $${m15Ema.toFixed(2)})`) : "NEUTRAL",
        h1_ema200: h1Ema ? Number(h1Ema.toFixed(2)) : null,
        h1_trend: h1Ema && h1Candle ? (h1Candle.close > h1Ema ? `BULLISH (Close $${h1Candle.close.toFixed(2)} > EMA $${h1Ema.toFixed(2)})` : `BEARISH (Close $${h1Candle.close.toFixed(2)} < EMA $${h1Ema.toFixed(2)})`) : "NEUTRAL / UNKNOWN",
        h4_ema200: h4Ema ? Number(h4Ema.toFixed(2)) : null,
        h4_trend: h4Ema && h4Candle ? (h4Candle.close > h4Ema ? `BULLISH (Close $${h4Candle.close.toFixed(2)} > EMA $${h4Ema.toFixed(2)})` : `BEARISH (Close $${h4Candle.close.toFixed(2)} < EMA $${h4Ema.toFixed(2)})`) : "NEUTRAL / UNKNOWN",
        candle_body_ratio_pct: bodyRatioPct,
        candle_quality: bodyRatioPct && bodyRatioPct >= 50 ? `STRONG IMPULSE (${bodyRatioPct}% Body)` : (bodyRatioPct ? `MODERATE (${bodyRatioPct}% Body)` : "NORMAL"),
        session_name: sessionName,
        utc_hour: utcHour,
        nearest_supply_zone: activeSupply ? { bottom: activeSupply.bottomPrice, top: activeSupply.topPrice, label: activeSupply.label } : null,
        nearest_demand_zone: activeDemand ? { bottom: activeDemand.bottomPrice, top: activeDemand.topPrice, label: activeDemand.label } : null,
        nearest_bsl_target: activeBsl ? { price: activeBsl.price, label: activeBsl.label } : null,
        nearest_ssl_target: activeSsl ? { price: activeSsl.price, label: activeSsl.label } : null,
        is_choch_reversal: isChoch,
        bos_cycle_count: isChoch ? 0 : (bosCycle || 1),
        ema_stretch_ratio: emaStretchRatio,
        exhaustion_stage: exhaustionStage,
      };

      const payload = {
        structure,
        entry_price: entryPrice,
        atr,
        balance: strategyParams.initial_balance ?? 1000,
        risk_pct: strategyParams.risk_pct || 2.0,
        news: "no news",
        timeframe: activeTimeframe,
        candles_summary: candlesSummary,
        market_context: marketContext,
        ea_filters: {
          h1_ema200: entryFilterParams.h1_ema200_filter,
          h4_ema: entryFilterParams.h4_ema_filter,
          ema_slope: entryFilterParams.ema_slope_filter,
          body_ratio: entryFilterParams.body_ratio_filter,
          session: entryFilterParams.session_filter,
          ema_stretch_filter: entryFilterParams.ema_stretch_filter,
          bos_cycle_filter: entryFilterParams.bos_cycle_filter,
        },
      };

      const res = await fetch(`${BASE_URL}/trading/llm-setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(errBody.detail || `HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!controller.signal.aborted) {
        setLlmRecommendation({
          ...data,
          engine_used: "llm",
          signal: data.signal,
          entry_price: data.entry_price || entryPrice,
          sl_price: data.sl_price ?? data.sl,
          tp_price: data.tp_price ?? data.tp1 ?? data.tp,
          sl: data.sl_price ?? data.sl,
          tp1: data.tp_price ?? data.tp1 ?? data.tp,
          lot_size: data.lot_size,
          confidence: data.confidence,
          reasoning: data.reasoning,
          cycle_stage: data.cycle_stage || exhaustionStage,
        });
      }
    } catch (e: any) {
      if (e?.name === "AbortError" || controller.signal.aborted) {
        console.log("ðŸ›‘ Permintaan rekomendasi LLM dibatalkan.");
        return;
      }
      console.error("LLM setup request failed:", e);
      setDecisionError(e?.message || "Gagal memanggil LLM");
      setLlmRecommendation({
        signal: "HOLD",
        confidence: 0,
        sl_price: 0,
        tp_price: 0,
        lot_size: 0,
        reasoning: `Gagal memanggil LLM: ${e?.message || e}`,
      });
    } finally {
      if (llmAbortControllerRef.current === controller) {
        llmAbortControllerRef.current = null;
        setLlmLoading(false);
        setDecisionLoading(false);
      }
    }
  }, [replayData, currentIndex, activePositions, strategyParams, activeTimeframe, entryFilterParams, allReplayData, yearFrom, monthFrom, yearTo, monthTo]);

  // Decision Engine (Rule | LLM) toggle dispatcher
  // â”€â”€ Decision Engine (SmartRuleEngine vs LLMDecisionEngine 7-Step Reasoning) â”€â”€
  const requestDecisionSetup = useCallback(async () => {
    if (!replayData || currentIndex === 0) {
      setDecisionError("Pilih candle terlebih dahulu");
      return;
    }

    setDecisionLoading(true);
    setLlmLoading(true);
    setDecisionError(null);
    setLlmRecommendation(null);

    try {
      // Ensure H1 & H4 candles exist in memory
      const loadedMap = allReplayDataRef.current || allReplayData;
      let h1Candles = loadedMap.H1?.candles ?? [];
      let h4Candles = loadedMap.H4?.candles ?? [];

      if (h1Candles.length === 0) {
        try {
          const h1Data = await fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, "H1", symbol);
          if (h1Data?.candles && h1Data.candles.length > 0) {
            h1Candles = h1Data.candles;
            setAllReplayData(prev => ({ ...prev, H1: h1Data }));
            allReplayDataRef.current = { ...allReplayDataRef.current, H1: h1Data };
          }
        } catch (err) {
          console.warn("[Decision Setup] Auto-fetch H1 candles warning:", err);
        }
      }

      if (h4Candles.length === 0) {
        try {
          const h4Data = await fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, "H4", symbol);
          if (h4Data?.candles && h4Data.candles.length > 0) {
            h4Candles = h4Data.candles;
            setAllReplayData(prev => ({ ...prev, H4: h4Data }));
            allReplayDataRef.current = { ...allReplayDataRef.current, H4: h4Data };
          }
        } catch (err) {
          console.warn("[Decision Setup] Auto-fetch H4 candles warning:", err);
        }
      }

      const m15Slice = (replayData.candles || []).slice(0, currentIndex);
      const currentCandle = m15Slice[m15Slice.length - 1] || replayData.candles[0];
      const anchorTs = new Date(currentCandle.time * 1000).toISOString();

      const m15Bars = (replayData.candles || []).slice(0, Math.max(currentIndex, 60)).map((c) => ({
        time: new Date(c.time * 1000).toISOString(),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));

      const h1Bars = (h1Candles.length > 0 ? h1Candles : (replayData.candles || [])).slice(0, Math.max(Math.floor(currentIndex / 4) + 1, 60)).map((c) => ({
        time: new Date(c.time * 1000).toISOString(),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));

      const h4Bars = (h4Candles.length > 0 ? h4Candles : (replayData.candles || [])).slice(0, Math.max(Math.floor(currentIndex / 16) + 1, 60)).map((c) => ({
        time: new Date(c.time * 1000).toISOString(),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));

      const engineType = decisionEngine === "llm" ? "llm" : "rule";
      const payload = {
        symbol,
        anchor_timestamp: anchorTs,
        engine: engineType,
        ohlc: { M15: m15Bars, H1: h1Bars, H4: h4Bars },
        balance: Number(strategyParams.initial_balance) || 1000.0,
        risk_pct: strategyParams.risk_pct || 1.0,
      };

      const res = await fetch(`${BASE_URL}/replay/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(errBody.detail || `HTTP ${res.status}`);
      }

      const data = await res.json();
      setLlmRecommendation({
        ...data,
        engine_used: engineType,
        signal: data.signal,
        entry_price: data.entry_price || currentCandle.close,
        sl_price: data.sl,
        tp_price: data.tp1,
        sl: data.sl,
        tp1: data.tp1,
        tp2: data.tp2,
        lot_size: data.lot_size,
        rr_ratio: data.rr_ratio,
        confidence: data.confidence,
        reasoning: data.reasoning,
        confluences: data.confluences || [],
        block_reason: data.block_reason,
        regime: data.regime,
        event_proximity: data.event_proximity,
      });
    } catch (err: any) {
      console.error("Decision setup failed:", err);
      setDecisionError(err?.message || "Gagal meminta decision setup");
      setLlmRecommendation({
        signal: "HOLD",
        confidence: 0,
        sl_price: 0,
        tp_price: 0,
        lot_size: 0,
        reasoning: `Gagal memanggil LLM 7-Step Reasoning: ${err?.message || err}`,
      });
    } finally {
      setDecisionLoading(false);
      setLlmLoading(false);
    }
  }, [replayData, currentIndex, allReplayData, decisionEngine, strategyParams, yearFrom, monthFrom, yearTo, monthTo]);

  // â”€â”€ LLM Trade Setup: execute the recommendation â”€â”€
  const executeLLMSetup = useCallback(() => {
    if (!llmRecommendation) return;
    const isTradeable = (llmRecommendation.signal === "BUY" || llmRecommendation.signal === "SELL") && (llmRecommendation.sl_price ?? llmRecommendation.sl ?? 0) > 0;
    if (!isTradeable) return;
    if (!replayData) return;

    const rec = llmRecommendation;
    const entryTs = currentIndex > 0 ? (replayData.candles[currentIndex - 1]?.time ?? 0) : (replayData.candles[0]?.time ?? 0);
    const candleClose = currentIndex > 0 ? (replayData.candles[currentIndex - 1]?.close ?? 0) : (replayData.candles[0]?.close ?? 0);
    const entryPrice = rec.entry_price && rec.entry_price > 0 ? rec.entry_price : candleClose;
    const slPrice = rec.sl_price ?? rec.sl ?? 0;
    const tpPrice = rec.tp_price ?? rec.tp1 ?? 0;
    const lotSize = Math.max(0.01, Number((rec.lot_size || 0.01).toFixed(2)));

    const llmPos = {
      ticket: `LLM-${entryTs}`,
      type: rec.signal,
      entry_time: entryTs,
      lot_size: lotSize,
      entry_price: entryPrice,
      current_price: entryPrice,
      sl: slPrice,
      tp: tpPrice,
      original_sl: slPrice,
      original_tp: tpPrice,
      status: "Running",
      pnl: 0,
      be_trigger_price: null,
      is_be_active: false,
      tp_trigger_price: null,
      is_tp_maxed: false,
      is_llm: true,
      reasoning: rec.reasoning,
    };

    setLlmPositions((prev) => {
      if (prev.some(p => p.entry_time === entryTs)) return prev;
      return [...prev, llmPos];
    });

    setActivePositions((prev) => {
      if (prev.some(p => p.entry_time === entryTs && p.is_llm)) return prev;
      return [llmPos, ...prev];
    });

    console.log("âœ… LLM setup executed:", rec);
    setLlmRecommendation(null);
  }, [llmRecommendation, replayData, currentIndex]);

  // â”€â”€ LLM Trade Setup: reject or handle HOLD recommendation â”€â”€
  const rejectLLMSetup = useCallback((reason = "Ditolak oleh User") => {
    if (!llmRecommendation || !replayData) {
      setLlmRecommendation(null);
      return;
    }
    const entryTs = currentIndex > 0 ? (replayData.candles[currentIndex - 1]?.time ?? 0) : (replayData.candles[0]?.time ?? 0);
    const entryPrice = currentIndex > 0 ? (replayData.candles[currentIndex - 1]?.close ?? 0) : (replayData.candles[0]?.close ?? 0);
    const rec = llmRecommendation;

    const rejectedPos = {
      ticket: `LLM-${entryTs}`,
      type: rec.signal === "HOLD" ? "HOLD" : rec.signal,
      entry_time: entryTs,
      lot_size: rec.lot_size ?? 0.01,
      entry_price: entryPrice,
      current_price: null,
      sl: null,
      tp: null,
      original_sl: null,
      original_tp: null,
      status: "Rejected",
      reject_reason: rec.signal === "HOLD" ? (rec.reasoning || "Ditolak oleh LLM (HOLD)") : reason,
      pnl: 0,
      is_rejected: true,
      is_llm: true,
    };

    setLlmPositions((prev) => {
      if (prev.some(p => p.entry_time === entryTs)) return prev;
      return [...prev, rejectedPos];
    });

    setActivePositions((prev) => {
      if (prev.some(p => p.entry_time === entryTs && p.is_llm)) return prev;
      return [rejectedPos, ...prev];
    });

    console.log("âŒ LLM setup rejected:", rejectedPos);
    setLlmRecommendation(null);
  }, [llmRecommendation, replayData, currentIndex]);

  // â”€â”€ Auto-trigger LLM Trade Setup on CHoCH & BOS â”€â”€
  const processedLLMEventsRef = useRef<Set<number>>(new Set());
  const [autoDecisionEnabled, setAutoDecisionEnabled] = useState(true);

  useEffect(() => {
    const isLLMActive = useLLMSetup || decisionEngine === "llm";
    if (!isLLMActive || !autoDecisionEnabled || !replayData || currentIndex === 0) return;
    if (llmLoading || decisionLoading) return;

    const candle = replayData.candles[currentIndex - 1];
    if (!candle) return;

    // Cari CHoCH atau BOS event terbaru yang belum diproses dan â‰¤ current candle
    const event = [...replayData.structures]
      .reverse()
      .find((s) => {
        const t = (s.type || "").toUpperCase();
        const isStructure = t.includes("CHOCH") || t.includes("BOS");
        return isStructure && s.time <= candle.time && !processedLLMEventsRef.current.has(s.time ?? 0);
      });
    if (!event) return;

    const key = event.time ?? 0;
    processedLLMEventsRef.current.add(key);
    if (useLLMSetup) {
      console.log(`ðŸ¤– Auto LLM Trade Setup (SL/TP/Lot) triggered by ${event.type} @ ${new Date(key * 1000).toISOString()}`);
      requestLLMSetup(event);
    } else if (decisionEngine === "llm") {
      console.log(`ðŸ§  Auto LLM 7-Step Reasoning triggered by ${event.type} @ ${new Date(key * 1000).toISOString()}`);
      requestDecisionSetup();
    }
  }, [useLLMSetup, decisionEngine, autoDecisionEnabled, replayData, currentIndex, llmLoading, decisionLoading, requestLLMSetup, requestDecisionSetup]);

  // â”€â”€ Auto-sync Entry Filter toggles â”€â”€
  const isAutoDecisionActive = autoDecisionEnabled && (decisionEngine === "llm" || useLLMSetup);
  useEffect(() => {
    if (isAutoDecisionActive && entryFilterParams.entry_choch) {
      setEntryFilterParams((prev) => ({
        ...prev,
        entry_choch: false,
        entry_bos: false,
        entry_bos_cycle_2_plus: false,
      }));
    }
  }, [isAutoDecisionActive]); // eslint-disable-line react-hooks/exhaustive-deps

  // Monthly summary stats
  const [monthlyPNL, setMonthlyPNL] = useState<any[]>([]);
  const [monthlySummaryYearFilter, setMonthlySummaryYearFilter] = useState<string>("2026");
  const [monthlySummaryPerformanceFilter, setMonthlySummaryPerformanceFilter] = useState<string>("all");
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState("");
  const [isLoadingTrades, setIsLoadingTrades] = useState(false);
  const [selectedMonthTrades, setSelectedMonthTrades] = useState<any[]>([]);
  const availableYears = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];

  // â”€â”€ Session Zones â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const sessionFromDate = `${yearFrom}-${String(monthFrom).padStart(2, "0")}-01`;
  const { data: sessionZonesData } = useSessionZones(sessionFromDate, symbol);
  useEffect(() => {
    const primitive = sessionZonesPrimitiveRef.current;
    if (!primitive) return;
    const isIntraday = activeTimeframe === "M15" || activeTimeframe === "H1";
    primitive.setVisible(isIntraday);
    if (candleTimeArrayRef.current.length > 0) {
      primitive.setCandleTimes(candleTimeArrayRef.current);
    }
    if (!sessionZonesData?.zones?.length) return;
    const boxes: SessionZoneBox[] = sessionZonesData.zones.map((z) => ({
      start: z.start_time,
      end: z.end_time,
      session: z.session,
      open: z.status === "OPEN",
    }));
    primitive.setBoxes(boxes);
  }, [sessionZonesData, activeTimeframe, replayData]);

  const stopPlayback = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsPlaying(false);
    cancelLLMSetup();
  }, [cancelLLMSetup]);

  const handleStop = useCallback(() => {
    stopPlayback();
    cancelLLMSetup();
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions([]);
    setLiquidityManualCloses({});
    liquiditySnapshotCacheRef.current.clear();
    liquidityStrategySnapshotRef.current.clear();
    // Reset LLM auto-trigger dedup so re-running the replay re-triggers on the
    // same CHoCH/BOS structures.
    processedLLMEventsRef.current.clear();
    setLlmRecommendation(null);
    setLlmPositions([]);

    // Clear chart series
    candleSeriesRef.current?.setData([]);
    emaSeriesRef.current?.setData([]);
    ma20SeriesRef.current?.setData([]);
    ma50SeriesRef.current?.setData([]);
    structurePrimitiveRef.current?.setLines([]);
    tradesPrimitiveRef.current?.setTrades([]);
  }, [stopPlayback, cancelLLMSetup]);

  const yearOptions = Array.from({ length: currentYear - 2018 + 1 }, (_, i) => 2018 + i);

  // Derived available years from dbMonths
  const availableYearsFrom = dbMonths.length > 0
    ? Array.from(new Set(dbMonths.map(d => d.year))).sort((a, b) => a - b)
    : yearOptions;

  const availableMonthsFrom = dbMonths.length > 0
    ? dbMonths.filter(d => d.year === yearFrom).map(d => d.month).sort((a, b) => a - b)
    : Array.from({ length: 12 }, (_, i) => i + 1);

  const availableYearsTo = dbMonths.length > 0
    ? Array.from(new Set(dbMonths.map(d => d.year))).filter(y => y >= yearFrom).sort((a, b) => a - b)
    : yearOptions.filter(y => y >= yearFrom);

  const availableMonthsTo = dbMonths.length > 0
    ? dbMonths.filter(d => d.year === yearTo && (yearTo > yearFrom || d.month >= monthFrom)).map(d => d.month).sort((a, b) => a - b)
    : Array.from({ length: 12 }, (_, i) => i + 1).filter(m => yearTo > yearFrom || m >= monthFrom);

  // â”€â”€ Init chart â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: "transparent" },
        textColor: "#94a3b8",
      },
      grid: {
        vertLines: { color: "rgba(100,116,139,0.1)" },
        horzLines: { color: "rgba(100,116,139,0.1)" },
      },
      crosshair: { mode: 0 },
      rightPriceScale: { borderColor: "rgba(100,116,139,0.2)" },
      timeScale: {
        borderColor: "rgba(100,116,139,0.2)",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 18,
        fixLeftEdge: false,
        fixRightEdge: false,
      },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight,
    });

    candleSeriesRef.current = chart.addSeries(CandlestickSeries, {
      upColor: "#22d3ee",
      downColor: "#f43f5e",
      borderUpColor: "#22d3ee",
      borderDownColor: "#f43f5e",
      wickUpColor: "#22d3ee",
      wickDownColor: "#f43f5e",
      priceFormat: {
        type: "price",
        precision: priceDecimals,
        minMove: priceMinMove,
      },
    });

    // Init markers plugin
    markersPluginRef.current = createSeriesMarkers(candleSeriesRef.current, []);

    // Init structure lines primitive
    try {
      const structPrimitive = new StructureLinesPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(structPrimitive);
      structurePrimitiveRef.current = structPrimitive;
    } catch (e) {
      console.warn("Could not attach structure lines primitive in replay:", e);
    }

    // Init trades overlay primitive
    try {
      const tradesPrimitive = new TradesOverlayPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(tradesPrimitive);
      tradesPrimitiveRef.current = tradesPrimitive;
    } catch (e) {
      console.warn("Could not attach trades overlay primitive in replay:", e);
    }

    // Init session zones primitive (background color bands per trading session)
    try {
      const sessionPrimitive = new SessionZonesPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(sessionPrimitive);
      sessionZonesPrimitiveRef.current = sessionPrimitive;
    } catch (e) {
      console.warn("Could not attach session zones primitive in replay:", e);
    }

    // Init supply demand zones primitive (SMC Resistance & Support Zones)
    try {
      const sdPrimitive = new SupplyDemandPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(sdPrimitive);
      supplyDemandPrimitiveRef.current = sdPrimitive;
    } catch (e) {
      console.warn("Could not attach supply demand primitive in replay:", e);
    }

    // Init liquidity pools primitive (EQH / EQL in Replay Trades)
    try {
      const lpPrimitive = new LiquidityPoolsPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(lpPrimitive);
      liquidityPoolsPrimitiveRef.current = lpPrimitive;
    } catch (e) {
      console.warn("Could not attach liquidity pools primitive in replay:", e);
    }

    // Init minor unmitigated swing liquidity primitive (M15 / H1 / H4)
    try {
      const clearSwingPrimitive = new LiquidityPoolsPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(clearSwingPrimitive);
      clearSwingPrimitiveRef.current = clearSwingPrimitive;
    } catch (e) {
      console.warn("Could not attach clear swing primitive in replay:", e);
    }

    // Init Fair Value Gap imbalance zones behind price candles
    try {
      const fvgPrimitive = new FairValueGapPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(fvgPrimitive);
      fvgPrimitiveRef.current = fvgPrimitive;
    } catch (e) {
      console.warn("Could not attach FVG primitive in replay:", e);
    }

    try {
      const targetPrimitive = new LiquidityTargetPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(targetPrimitive);
      liquidityTargetPrimitiveRef.current = targetPrimitive;
    } catch (e) {
      console.warn("Could not attach liquidity target primitive in replay:", e);
    }

    // Init daily liquidity levels primitive (PDH / PDL Varian A Executive Dashed Pill)
    try {
      const llPrimitive = new LiquidityLevelsPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(llPrimitive);
      liquidityLevelsPrimitiveRef.current = llPrimitive;
    } catch (e) {
      console.warn("Could not attach liquidity levels primitive in replay:", e);
    }

    emaSeriesRef.current = chart.addSeries(LineSeries, {
      color: "#facc15",
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
    });
    ma20SeriesRef.current = chart.addSeries(LineSeries, {
      color: "#22d3ee",
      lineWidth: 1,
      priceLineVisible: false,
      visible: isMa20Visible,
    });
    ma50SeriesRef.current = chart.addSeries(LineSeries, {
      color: "#fb923c",
      lineWidth: 1,
      priceLineVisible: false,
      visible: isMa50Visible,
    });

    chartRef.current = chart;

    // Deteksi scroll manual pengguna vs auto-follow playhead
    const ts = chart.timeScale();
    ts.subscribeVisibleLogicalRangeChange(() => {
      if (typeof ts.scrollPosition === "function") {
        const pos = ts.scrollPosition();
        // Bila scrollPosition > 3 bar, pengguna sedang menggeser grafik (manual scroll ke tengah/kiri)
        const isAtRightEdge = Math.abs(pos) <= 3;
        if (isAutoFollowEnabledRef.current !== isAtRightEdge) {
          isAutoFollowEnabledRef.current = isAtRightEdge;
          setIsAutoFollowEnabled(isAtRightEdge);
        }
      }
    });

    chart.subscribeCrosshairMove((param) => {
      liquidityLevelsPrimitiveRef.current?.setHoveredPoint(param.point ?? null);

      if (!param.time || !param.point || !candleSeriesRef.current) {
        setHoveredInfo(null);
        return;
      }

      const price = candleSeriesRef.current.coordinateToPrice(param.point.y);
      const data = param.seriesData.get(candleSeriesRef.current);
      if (data) {
        const candleData = data as any;
        let timeStr = "";
        if (typeof param.time === "number") {
          timeStr = new Date(param.time * 1000).toISOString().slice(0, 16).replace("T", " ");
        } else if (typeof param.time === "string") {
          timeStr = param.time;
        } else {
          const timeObj = param.time as any;
          if (timeObj && timeObj.year) {
            timeStr = `${timeObj.year}-${String(timeObj.month).padStart(2, "0")}-${String(timeObj.day).padStart(2, "0")}`;
          }
        }

        setHoveredInfo({
          time: timeStr,
          open: candleData.open ?? null,
          high: candleData.high ?? null,
          low: candleData.low ?? null,
          close: candleData.close ?? null,
          hoveredPrice: price ?? null,
        });
      } else {
        setHoveredInfo({
          time: null,
          open: null,
          high: null,
          low: null,
          close: null,
          hoveredPrice: price ?? null,
        });
      }
    });

    chart.subscribeClick((param) => {
      if (plannerToolRef.current === "none") return;
      if (!param.point || !candleSeriesRef.current) return;

      const price = candleSeriesRef.current.coordinateToPrice(param.point.y);
      if (price === null) return;

      const time = typeof param.time === "number" ? param.time : (replayDataRef.current?.candles[0]?.time ?? Math.floor(Date.now() / 1000));
      const currentStructures = replayDataRef.current?.structures ?? [];
      const lot = strategyParamsRef.current.lot_override > 0 ? strategyParamsRef.current.lot_override : 0.05;
      const ratio = selectedRrRatioRef.current;

      if (plannerToolRef.current === "long") {
        const lastLL = getLastAcceptedLL(time, currentStructures);
        const slPrice = lastLL ? lastLL - 2.00 : price - 30.00;
        const slDist = Math.max(5.00, price - slPrice);
        const finalSL = price - slDist;
        const finalTP = price + (slDist * ratio);

        setActivePlanner({
          type: "long",
          entryPrice: price,
          entryTime: time,
          slPrice: finalSL,
          tpPrice: finalTP,
          lotSize: lot,
          riskRewardRatio: ratio,
        });
        setPlannerTool("none");
      } else if (plannerToolRef.current === "short") {
        const lastHH = getLastAcceptedHH(time, currentStructures);
        const slPrice = lastHH ? lastHH + 2.00 : price + 30.00;
        const slDist = Math.max(5.00, slPrice - price);
        const finalSL = price + slDist;
        const finalTP = price - (slDist * ratio);

        setActivePlanner({
          type: "short",
          entryPrice: price,
          entryTime: time,
          slPrice: finalSL,
          tpPrice: finalTP,
          lotSize: lot,
          riskRewardRatio: ratio,
        });
        setPlannerTool("none");
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      if (chartContainerRef.current) {
        chart.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    });
    resizeObserver.observe(chartContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, []);

  useEffect(() => {
    ma20SeriesRef.current?.applyOptions({ visible: isMa20Visible });
  }, [isMa20Visible]);

  useEffect(() => {
    ma50SeriesRef.current?.applyOptions({ visible: isMa50Visible });
  }, [isMa50Visible]);

  // ── Reset replay state & update price precision when symbol changes ──────
  useEffect(() => {
    if (isPlaying) stopPlayback();
    setReplayData(null);
    setAllReplayData({});
    allReplayDataRef.current = {};
    setLoadError(null);
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions([]);
    setLiquidityManualCloses({});
    liquiditySnapshotCacheRef.current.clear();
    liquidityStrategySnapshotRef.current.clear();
    processedLLMEventsRef.current.clear();
    setLlmRecommendation(null);
    setLlmPositions([]);
    candleTimeArrayRef.current = [];
    candleTimeMapRef.current.clear();

    const pf = { type: "price" as const, precision: priceDecimals, minMove: priceMinMove };
    candleSeriesRef.current?.applyOptions({ priceFormat: pf });
    emaSeriesRef.current?.applyOptions({ priceFormat: pf });
    ma20SeriesRef.current?.applyOptions({ priceFormat: pf });
    ma50SeriesRef.current?.applyOptions({ priceFormat: pf });

    candleSeriesRef.current?.setData([]);
    emaSeriesRef.current?.setData([]);
    ma20SeriesRef.current?.setData([]);
    ma50SeriesRef.current?.setData([]);
    markersPluginRef.current?.setMarkers([]);
    structurePrimitiveRef.current?.setLines([]);
    tradesPrimitiveRef.current?.setTrades([]);
    supplyDemandPrimitiveRef.current?.setZones([]);
    liquidityPoolsPrimitiveRef.current?.setPools([]);
    clearSwingPrimitiveRef.current?.setPools([]);
    fvgPrimitiveRef.current?.setZones([]);
    liquidityTargetPrimitiveRef.current?.setItems([]);
    liquidityLevelsPrimitiveRef.current?.setLevels([]);
  }, [symbol, priceDecimals, priceMinMove]);

  // ── Fetch Available Months ──────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const loadMonths = async () => {
      try {
        const res = await fetch(`${BASE_URL}/trading/replay/months?symbol=${encodeURIComponent(symbol)}`);
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          setDbMonths(data);

          if (data.length > 0) {
            const monthsData = data as { year: number; month: number }[];
            // Sort to find min/max
            const sorted = [...monthsData].sort((a, b) => (a.year * 12 + a.month) - (b.year * 12 + b.month));
            const first = sorted[0];
            const last = sorted[sorted.length - 1];

            // Check if currentYear is present in the database data
            const hasCurrentYear = monthsData.some(d => d.year === currentYear);
            if (hasCurrentYear) {
              setYearFrom(currentYear);
              // Find the first available month of the current year in the data
              const firstMonthOfCurrentYear = [...monthsData]
                .filter(d => d.year === currentYear)
                .sort((a, b) => a.month - b.month)[0].month;
              setMonthFrom(firstMonthOfCurrentYear);
            } else {
              setYearFrom(first.year);
              setMonthFrom(first.month);
            }

            setYearTo(last.year);
            setMonthTo(last.month);
          }
        }
      } catch (e) {
        if (!cancelled) {
          console.error("Failed to load available months:", e);
        }
      }
    };
    loadMonths();
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  // Load Monthly Performance Summary on mount
  useEffect(() => {
    const loadMonthlyPNL = async () => {
      try {
        const response = await fetch(`${BASE_URL}/performance/monthly-pnl`);
        if (response.ok) {
          const res = await response.json();
          setMonthlyPNL(res.data && Array.isArray(res.data) ? res.data : []);
        }
      } catch (error) {
        console.error("Error loading monthly P&L:", error);
      }
    };
    loadMonthlyPNL();
  }, []);

  // Load saved scenarios on mount
  useEffect(() => {
    fetch(`${BASE_URL}/scenarios`)
      .then(r => r.ok ? r.json() : [])
      .then(setScenarios)
      .catch(() => {});
  }, []);

  // Re-simulate active positions and chart markers whenever strategy parameters change
  useEffect(() => {
    if (!replayData || replayData.candles.length === 0) return;
    const activeIdx = currentIndex === 0 ? replayData.candles.length - 1 : Math.max(0, currentIndex - 1);
    const candle = replayData.candles[activeIdx];
    if (!candle) return;

    const processed = processTradesForPlayhead(
      processedTradesMemo.executedTrades,
      processedTradesMemo.rejectedTrades,
      llmPositions,
      candle,
      replayData.candles,
      replayData.structures,
      strategyParams,
      positionManagementMode,
      liquidityManualCloses,
      liquidityStrategySnapshotRef.current,
      threeBrainConfig,
      continuationObserverEnabled,
      exitTargetObserverEnabled,
      useLLMSetup,
      activePlanner
    );

    setRunningProfit(processed.runningProfit);
    setTradeStats(processed.tradeStats);
    setActivePositions(processed.activePositions);

    if (tradesPrimitiveRef.current && candle) {
      tradesPrimitiveRef.current.setLastCandleTime(candle.time);
      tradesPrimitiveRef.current.setTimeframe(activeTimeframe);
      tradesPrimitiveRef.current.setTrades(processed.overlayEntries);
    }

    if (supplyDemandPrimitiveRef.current && candle) {
      supplyDemandPrimitiveRef.current.setVisible(strategyParams.show_supply_demand);
      if (strategyParams.show_supply_demand) {
        const sdZones = calculateSupplyDemandZones(replayData.candles, replayData.structures, candle.time);
        supplyDemandPrimitiveRef.current.setLastCandleTime(candle.time);
        supplyDemandPrimitiveRef.current.setZones(sdZones);
      } else {
        supplyDemandPrimitiveRef.current.setZones([]);
      }
    }

    const currentEqualPools = candle && strategyParams.show_liquidity_pools
      ? calculateEqualHighLowPools(replayData.candles, replayData.structures, candle.time)
      : [];
    if (liquidityPoolsPrimitiveRef.current && candle) {
      liquidityPoolsPrimitiveRef.current.setVisible(strategyParams.show_liquidity_pools);
      if (strategyParams.show_liquidity_pools) {
        liquidityPoolsPrimitiveRef.current.setLastCandleTime(candle.time);
        liquidityPoolsPrimitiveRef.current.setPools(currentEqualPools);
      } else {
        liquidityPoolsPrimitiveRef.current.setPools([]);
      }
    }

    if (clearSwingPrimitiveRef.current && candle) {
      const timeframe = (replayData.meta?.timeframe || activeTimeframe).toUpperCase();
      const isVisible = strategyParams.show_clear_swings && ["M15", "H1", "H4"].includes(timeframe);
      clearSwingPrimitiveRef.current.setVisible(isVisible);
      clearSwingPrimitiveRef.current.setLastCandleTime(candle.time);
      clearSwingPrimitiveRef.current.setPools(isVisible
        ? removeEqualHighLowOverlaps(
          calculateClearSwingLiquidity(replayData.candles, candle.time, timeframe),
          currentEqualPools,
        )
        : []);
    }

    if (fvgPrimitiveRef.current && candle) {
      const timeframe = replayData.meta?.timeframe || activeTimeframe;
      fvgPrimitiveRef.current.setVisible(strategyParams.show_fvg);
      fvgPrimitiveRef.current.setLastCandleTime(candle.time);
      fvgPrimitiveRef.current.setZones(strategyParams.show_fvg
        ? calculateFairValueGaps(replayData.candles, candle.time, timeframe)
        : []);
    }

    if (liquidityLevelsPrimitiveRef.current && candle) {
      const isWeeklyTimeframe = (replayData.meta?.timeframe === "W1" || activeTimeframe === "W1");
      const isDailyOrWeeklyTimeframe = (replayData.meta?.timeframe === "W1" || replayData.meta?.timeframe === "D1" || activeTimeframe === "W1" || activeTimeframe === "D1");
      const isH4Timeframe = (replayData.meta?.timeframe === "H4" || activeTimeframe === "H4");
      const isPdhPdlActive = Boolean(strategyParams.show_pdh_pdl && !isWeeklyTimeframe);
      const isPwhPwlActive = Boolean(strategyParams.show_pwh_pwl);
      const isSessionHlActive = Boolean(strategyParams.show_session_hl && !isDailyOrWeeklyTimeframe && !isH4Timeframe);
      const isVisible = isPdhPdlActive || isPwhPwlActive || isSessionHlActive;
      liquidityLevelsPrimitiveRef.current.setVisible(isVisible);
      if (isVisible) {
        liquidityLevelsPrimitiveRef.current.setCandleTimes(candleTimeArrayRef.current);
        const allLevels: LiquidityLevelItem[] = [];
        if (isPdhPdlActive) {
          const d1Candles = allReplayDataRef.current?.D1?.candles || allReplayData.D1?.candles;
          const dailyLevels = calculateDailyLiquidityLevels(candle, replayData.candles, d1Candles);
          allLevels.push(...dailyLevels);
        }
        if (isPwhPwlActive) {
          const w1Candles = allReplayDataRef.current?.W1?.candles || allReplayData.W1?.candles;
          const weeklyLevels = calculateWeeklyLiquidityLevels(candle, replayData.candles, w1Candles);
          allLevels.push(...weeklyLevels);
        }
        if (isSessionHlActive) {
          const sessionLevels = calculateSessionLiquidityLevels(candle, replayData.candles);
          allLevels.push(...sessionLevels);
        }
        liquidityLevelsPrimitiveRef.current.setLastCandleTime(candle.time);
        liquidityLevelsPrimitiveRef.current.setLevels(allLevels);
      } else {
        liquidityLevelsPrimitiveRef.current.setLevels([]);
      }
    }
  }, [strategyParams, entryFilterParams, replayData, currentIndex, activeTimeframe, activePlanner, llmPositions, allReplayData, useLLMSetup, positionManagementMode, liquidityManualCloses, threeBrainConfig, continuationObserverEnabled, exitTargetObserverEnabled]);

  const setChartDataToIndex = useCallback((targetIdx: number, data: ReplayData) => {
    if (!data) return;
    const limit = Math.min(targetIdx, data.candles.length);
    
    // 1. Prepare candles array
    const chartCandles = data.candles.slice(0, limit).map(c => ({
      time: c.time as any,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeriesRef.current?.setData(chartCandles);

    // 2. Prepare EMA200 array
    const chartEMA = data.candles.slice(0, limit)
      .filter(c => c.ema200 !== null)
      .map(c => ({
        time: c.time as any,
        value: c.ema200,
      }));
    emaSeriesRef.current?.setData(chartEMA as any);

    const chartMA20 = data.candles.slice(0, limit)
      .map((candle, index) => {
        const value = getSimpleMovingAverage(data.candles, index, 20);
        return value === null ? null : { time: candle.time as any, value };
      })
      .filter((point): point is { time: any; value: number } => point !== null);
    ma20SeriesRef.current?.setData(chartMA20 as any);

    const chartMA50 = data.candles.slice(0, limit)
      .map((candle, index) => {
        const value = getSimpleMovingAverage(data.candles, index, 50);
        return value === null ? null : { time: candle.time as any, value };
      })
      .filter((point): point is { time: any; value: number } => point !== null);
    ma50SeriesRef.current?.setData(chartMA50 as any);

    // 3. Clear redundant candle markers (visual structure lines handle this cleanly)
    markersPluginRef.current?.setMarkers([]);

    if (limit > 0) {
      const lastCandle = data.candles[limit - 1];
      const equalPoolsAtIndex = strategyParams.show_liquidity_pools
        ? calculateEqualHighLowPools(data.candles, data.structures, lastCandle.time)
        : [];

      // Update structure lines at this index (Sembunyikan visual untuk timeframe D1 & W1)
      const isDailyOrWeekly = (data.meta?.timeframe === "D1" || data.meta?.timeframe === "W1" || activeTimeframe === "D1" || activeTimeframe === "W1");
      if (!isDailyOrWeekly) {
        const structLines = computeStructureLinesForPlayhead(data, lastCandle.time);
        structurePrimitiveRef.current?.setLines(structLines);
      } else {
        structurePrimitiveRef.current?.setLines([]);
      }

      if (supplyDemandPrimitiveRef.current && limit > 0) {
        const lastCandle = data.candles[limit - 1];
        supplyDemandPrimitiveRef.current.setVisible(strategyParams.show_supply_demand);
        if (strategyParams.show_supply_demand && lastCandle) {
          const sdZones = calculateSupplyDemandZones(data.candles, data.structures, lastCandle.time);
          supplyDemandPrimitiveRef.current.setLastCandleTime(lastCandle.time);
          supplyDemandPrimitiveRef.current.setZones(sdZones);
        } else {
          supplyDemandPrimitiveRef.current.setZones([]);
        }
      }

      if (liquidityPoolsPrimitiveRef.current && limit > 0) {
        const lastCandle = data.candles[limit - 1];
        liquidityPoolsPrimitiveRef.current.setVisible(strategyParams.show_liquidity_pools);
        if (strategyParams.show_liquidity_pools && lastCandle) {
          liquidityPoolsPrimitiveRef.current.setLastCandleTime(lastCandle.time);
          liquidityPoolsPrimitiveRef.current.setPools(equalPoolsAtIndex);
        } else {
          liquidityPoolsPrimitiveRef.current.setPools([]);
        }
      }

      if (clearSwingPrimitiveRef.current) {
        const timeframe = (data.meta?.timeframe || activeTimeframe).toUpperCase();
        const isVisible = strategyParams.show_clear_swings && ["M15", "H1", "H4"].includes(timeframe);
        clearSwingPrimitiveRef.current.setVisible(isVisible);
        clearSwingPrimitiveRef.current.setLastCandleTime(lastCandle.time);
        clearSwingPrimitiveRef.current.setPools(isVisible
          ? removeEqualHighLowOverlaps(
            calculateClearSwingLiquidity(data.candles, lastCandle.time, timeframe),
            equalPoolsAtIndex,
          )
          : []);
      }

      if (fvgPrimitiveRef.current) {
        const timeframe = data.meta?.timeframe || activeTimeframe;
        fvgPrimitiveRef.current.setVisible(strategyParams.show_fvg);
        fvgPrimitiveRef.current.setLastCandleTime(lastCandle.time);
        fvgPrimitiveRef.current.setZones(strategyParams.show_fvg
          ? calculateFairValueGaps(data.candles, lastCandle.time, timeframe)
          : []);
      }

      if (liquidityLevelsPrimitiveRef.current && limit > 0) {
        const lastCandle = data.candles[limit - 1];
        const isWeeklyTimeframe = (data.meta?.timeframe === "W1" || activeTimeframe === "W1");
        const isDailyOrWeeklyTimeframe = (data.meta?.timeframe === "W1" || data.meta?.timeframe === "D1" || activeTimeframe === "W1" || activeTimeframe === "D1");
        const isH4Timeframe = (data.meta?.timeframe === "H4" || activeTimeframe === "H4");
        const isPdhPdlActive = Boolean(strategyParams.show_pdh_pdl && !isWeeklyTimeframe);
        const isPwhPwlActive = Boolean(strategyParams.show_pwh_pwl);
        const isSessionHlActive = Boolean(strategyParams.show_session_hl && !isDailyOrWeeklyTimeframe && !isH4Timeframe);
        const isVisible = isPdhPdlActive || isPwhPwlActive || isSessionHlActive;
        liquidityLevelsPrimitiveRef.current.setVisible(isVisible);
        if (isVisible && lastCandle) {
          liquidityLevelsPrimitiveRef.current.setCandleTimes(data.candles.slice(0, limit).map(c => c.time));
          sessionZonesPrimitiveRef.current?.setCandleTimes(data.candles.map(c => c.time));
          const allLevels: LiquidityLevelItem[] = [];
          if (isPdhPdlActive) {
            const d1Candles = allReplayDataRef.current?.D1?.candles || allReplayData.D1?.candles;
            const dailyLevels = calculateDailyLiquidityLevels(lastCandle, data.candles, d1Candles);
            allLevels.push(...dailyLevels);
          }
          if (isPwhPwlActive) {
            const w1Candles = allReplayDataRef.current?.W1?.candles || allReplayData.W1?.candles;
            const weeklyLevels = calculateWeeklyLiquidityLevels(lastCandle, data.candles, w1Candles);
            allLevels.push(...weeklyLevels);
          }
          if (isSessionHlActive) {
            const sessionLevels = calculateSessionLiquidityLevels(lastCandle, data.candles);
            allLevels.push(...sessionLevels);
          }
          liquidityLevelsPrimitiveRef.current.setLastCandleTime(lastCandle.time);
          liquidityLevelsPrimitiveRef.current.setLevels(allLevels);
        } else {
          liquidityLevelsPrimitiveRef.current.setLevels([]);
        }
      }
    } else {
      markersPluginRef.current?.setMarkers([]);
      structurePrimitiveRef.current?.setLines([]);
      tradesPrimitiveRef.current?.setTrades([]);
      supplyDemandPrimitiveRef.current?.setZones([]);
      liquidityPoolsPrimitiveRef.current?.setPools([]);
      clearSwingPrimitiveRef.current?.setPools([]);
      fvgPrimitiveRef.current?.setZones([]);
      liquidityTargetPrimitiveRef.current?.setItems([]);
      liquidityLevelsPrimitiveRef.current?.setLevels([]);
    }

    if (chartRef.current && limit > 0) {
      followReplayPlayhead(chartRef.current, isAutoFollowEnabledRef.current);
    }
  }, [strategyParams.show_supply_demand, strategyParams.show_liquidity_pools, strategyParams.show_clear_swings, strategyParams.show_fvg, strategyParams.show_pdh_pdl, strategyParams.show_pwh_pwl, strategyParams.show_session_hl, activeTimeframe]);

  // â”€â”€ Load Data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  const handleLoad = useCallback(async () => {
    if (isPlaying) stopPlayback();
    setIsLoading(true);
    setLoadError(null);
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions([]);
    setLiquidityManualCloses({});
    liquiditySnapshotCacheRef.current.clear();
    liquidityStrategySnapshotRef.current.clear();
    // Reset LLM auto-trigger dedup on fresh load.
    processedLLMEventsRef.current.clear();
    setLlmRecommendation(null);
    setLlmPositions([]);

    // Clear chart
    candleSeriesRef.current?.setData([]);
    emaSeriesRef.current?.setData([]);
    ma20SeriesRef.current?.setData([]);
    ma50SeriesRef.current?.setData([]);
    structurePrimitiveRef.current?.setLines([]);
    tradesPrimitiveRef.current?.setTrades([]);
    supplyDemandPrimitiveRef.current?.setZones([]);
    liquidityPoolsPrimitiveRef.current?.setPools([]);
    clearSwingPrimitiveRef.current?.setPools([]);
    fvgPrimitiveRef.current?.setZones([]);
    liquidityTargetPrimitiveRef.current?.setItems([]);
    liquidityLevelsPrimitiveRef.current?.setLevels([]);

    // Initialize progress bar simulation
    setLoadProgress({
      visible: true,
      percent: 0,
      step: "Connecting to database...",
    });

    let currentPercent = 0;
    let step = "Connecting to database...";
    const interval = setInterval(() => {
      if (currentPercent < 40) {
        currentPercent += 5;
        step = "Connecting to database...";
      } else if (currentPercent < 80) {
        currentPercent += 4;
        step = "Fetching M15 candles & structures (primary chart)...";
      } else if (currentPercent < 95) {
        currentPercent += 1;
        step = "Processing M15 indicator caches & EMA200...";
      }
      setLoadProgress({
        visible: true,
        percent: Math.min(95, Math.round(currentPercent)),
        step,
      });
    }, 45);

    // ponytail: lazy-load. M15 first (drives chart), H1/H4/D1/W1 in background after display ready.
    try {
      const m15Data = await fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, "M15", symbol);
      if (activeSymbolRef.current !== symbol) {
        clearInterval(interval);
        return;
      }

      // Display M15 immediately so user can start exploring
      const loadedDataMap: Record<string, ReplayData> = { M15: m15Data };
      allReplayDataRef.current = loadedDataMap;
      setAllReplayData(loadedDataMap);

      const currentData = loadedDataMap[activeTimeframe];
      if (currentData && currentData.candles.length > 0) {
        setReplayData(currentData);
        candleTimeArrayRef.current = currentData.candles.map(c => c.time);
        const map = new Map<number, ReplayCandle>();
        currentData.candles.forEach(c => map.set(c.time, c));
        candleTimeMapRef.current = map;
        const initialIdx = currentData.candles.length;
        setChartDataToIndex(initialIdx, currentData);
        setCurrentIndex(initialIdx);
      }

      clearInterval(interval);
      setLoadProgress({
        visible: true,
        percent: 100,
        step: "M15 ready! Loading H1, H4, D1, W1 in background...",
      });
      await new Promise(resolve => setTimeout(resolve, 250));

      // Release UI: user can interact with M15 chart while background fetch runs.
      setIsLoading(false);
      setLoadProgress(prev => ({ ...prev, visible: false }));

      // Background fetch: H1, H4, D1, W1. Non-blocking, results merge into allReplayData as they arrive.
      const backgroundTimeframes = ["H1", "H4", "D1", "W1"].filter(tf => tf !== activeTimeframe);
      void (async () => {
        const settled = await Promise.allSettled(
          backgroundTimeframes.map(tf => fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, tf, symbol))
        );
        if (activeSymbolRef.current !== symbol) return;
        const updatedMap: Record<string, ReplayData> = { ...allReplayDataRef.current };
        settled.forEach((result, idx) => {
          const tf = backgroundTimeframes[idx];
          if (result.status === "fulfilled" && result.value?.candles?.length > 0) {
            updatedMap[tf] = result.value;
          }
        });
        allReplayDataRef.current = updatedMap;
        setAllReplayData(updatedMap);
      })();
    } catch (err: unknown) {
      clearInterval(interval);
      setLoadError(err instanceof Error ? err.message : "Gagal memuat data");
      setIsLoading(false);
      setLoadProgress(prev => ({ ...prev, visible: false }));
    }
  }, [yearFrom, monthFrom, yearTo, monthTo, isPlaying, activeTimeframe, symbol]);

  const handleTimeframeChange = useCallback(async (tf: string) => {
    if (isPlaying) stopPlayback();

    const currentData = replayData;
    let targetTime = 0;
    if (currentData && currentData.candles.length > 0) {
      const activeCandle = currentData.candles[Math.max(0, currentIndex - 1)];
      if (activeCandle) {
        targetTime = activeCandle.time;
      }
    }

    setActiveTimeframe(tf);

    let newData = allReplayData[tf];
    if (!newData) {
      try {
        newData = await fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, tf, symbol);
        setAllReplayData(prev => ({ ...prev, [tf]: newData }));
        allReplayDataRef.current = { ...allReplayDataRef.current, [tf]: newData };
      } catch (err) {
        console.warn(`[Replay] Auto-fetch ${tf} data warning:`, err);
      }
    }

    // Pastikan data D1 juga tersedia untuk perhitungan PDH/PDL
    if (!allReplayDataRef.current?.D1 && !allReplayData.D1) {
      try {
        const d1Data = await fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, "D1", symbol);
        if (d1Data) {
          setAllReplayData(prev => ({ ...prev, D1: d1Data }));
          allReplayDataRef.current = { ...allReplayDataRef.current, D1: d1Data };
        }
      } catch (e) {
        console.warn("[Replay] Auto-fetch D1 for PDH/PDL warning:", e);
      }
    }

    if (newData) {
      setReplayData(newData);
      candleTimeArrayRef.current = newData.candles.map(c => c.time);
      const map = new Map<number, ReplayCandle>();
      newData.candles.forEach(c => map.set(c.time, c));
      candleTimeMapRef.current = map;

      let newIndex = 0;
      if (targetTime > 0) {
        const idx = newData.candles.findIndex(c => c.time > targetTime);
        newIndex = idx === -1 ? newData.candles.length : idx;
      }

      setChartDataToIndex(newIndex, newData);
      setCurrentIndex(newIndex);
    }
  }, [isPlaying, replayData, currentIndex, allReplayData, setChartDataToIndex, stopPlayback, yearFrom, monthFrom, yearTo, monthTo]);

  const handleMonthRowClick = useCallback(async (year: number, monthNum: number, monthLabel: string) => {
    setIsLoadingTrades(true);
    setModalTitle(monthLabel);
    setIsModalOpen(true);
    setSelectedMonthTrades([]);

    try {
      const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
      const response = await fetch(`${apiUrl}/performance/backtest/monthly-trades?year=${year}&month=${monthNum}`);
      if (response.ok) {
        const result = await response.json();
        setSelectedMonthTrades(result.data || []);
      }
    } catch (error) {
      console.error("Error loading monthly trades:", error);
    } finally {
      setIsLoadingTrades(false);
    }
  }, []);

  // â”€â”€ Advance one candle â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  const advanceCandle = useCallback((idx: number, data: ReplayData, isBatchIntermediate: boolean = false) => {
    if (idx >= data.candles.length) return idx;

    const candle = data.candles[idx];

    // Add candle
    candleSeriesRef.current?.update({
      time: candle.time as any,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    });

    // Add EMA200
    if (candle.ema200 !== null) {
      emaSeriesRef.current?.update({ time: candle.time as any, value: candle.ema200 });
    }
    const ma20 = getSimpleMovingAverage(data.candles, idx, 20);
    if (ma20 !== null) {
      ma20SeriesRef.current?.update({ time: candle.time as any, value: ma20 });
    }
    const ma50 = getSimpleMovingAverage(data.candles, idx, 50);
    if (ma50 !== null) {
      ma50SeriesRef.current?.update({ time: candle.time as any, value: ma50 });
    }

    // Skip heavy overlay recalculation & state update for intermediate ticks during high speed batches
    if (isBatchIntermediate) {
      return idx + 1;
    }

    // Update structure lines (strictly single highest HH and lowest LL per active leg)
    // Sembunyikan visual market structure di timeframe D1 dan W1
    const isDailyOrWeekly = (data.meta?.timeframe === "D1" || data.meta?.timeframe === "W1" || activeTimeframe === "D1" || activeTimeframe === "W1");
    if (!isDailyOrWeekly) {
      const filteredLinesToDraw = computeStructureLinesForPlayhead(data, candle.time, candleTimeArrayRef.current);
      structurePrimitiveRef.current?.setLines(filteredLinesToDraw);
    } else {
      structurePrimitiveRef.current?.setLines([]);
    }

    // Update Supply & Demand zones primitive
    if (supplyDemandPrimitiveRef.current) {
      supplyDemandPrimitiveRef.current.setVisible(strategyParams.show_supply_demand);
      if (strategyParams.show_supply_demand) {
        const sdZones = calculateSupplyDemandZones(data.candles, data.structures, candle.time);
        supplyDemandPrimitiveRef.current.setLastCandleTime(candle.time);
        supplyDemandPrimitiveRef.current.setZones(sdZones);
      } else {
        supplyDemandPrimitiveRef.current.setZones([]);
      }
    }

    const advanceEqualPools = strategyParams.show_liquidity_pools
      ? calculateEqualHighLowPools(data.candles, data.structures, candle.time)
      : [];

    // Update Equal High / Equal Low primitive
    if (liquidityPoolsPrimitiveRef.current) {
      liquidityPoolsPrimitiveRef.current.setVisible(strategyParams.show_liquidity_pools);
      if (strategyParams.show_liquidity_pools) {
        liquidityPoolsPrimitiveRef.current.setLastCandleTime(candle.time);
        liquidityPoolsPrimitiveRef.current.setPools(advanceEqualPools);
      } else {
        liquidityPoolsPrimitiveRef.current.setPools([]);
      }
    }

    // Update unmitigated minor swing magnets
    if (clearSwingPrimitiveRef.current) {
      const timeframe = (data.meta?.timeframe || activeTimeframe).toUpperCase();
      const isVisible = strategyParams.show_clear_swings && ["M15", "H1", "H4"].includes(timeframe);
      clearSwingPrimitiveRef.current.setVisible(isVisible);
      clearSwingPrimitiveRef.current.setLastCandleTime(candle.time);
      clearSwingPrimitiveRef.current.setPools(isVisible
        ? removeEqualHighLowOverlaps(
          calculateClearSwingLiquidity(data.candles, candle.time, timeframe),
          advanceEqualPools,
        )
        : []);
    }

    // Update active Fair Value Gap imbalance zones
    if (fvgPrimitiveRef.current) {
      const timeframe = data.meta?.timeframe || activeTimeframe;
      fvgPrimitiveRef.current.setVisible(strategyParams.show_fvg);
      fvgPrimitiveRef.current.setLastCandleTime(candle.time);
      fvgPrimitiveRef.current.setZones(strategyParams.show_fvg
        ? calculateFairValueGaps(data.candles, candle.time, timeframe)
        : []);
    }

    // Update Liquidity Levels primitive (PDH / PDL, PWH / PWL, & Session H/L Varian A)
    if (liquidityLevelsPrimitiveRef.current) {
      const isWeeklyTimeframe = (data.meta?.timeframe === "W1" || activeTimeframe === "W1");
      const isDailyOrWeeklyTimeframe = (data.meta?.timeframe === "W1" || data.meta?.timeframe === "D1" || activeTimeframe === "W1" || activeTimeframe === "D1");
      const isH4Timeframe = (data.meta?.timeframe === "H4" || activeTimeframe === "H4");
      const isPdhPdlActive = Boolean(strategyParams.show_pdh_pdl && !isWeeklyTimeframe);
      const isPwhPwlActive = Boolean(strategyParams.show_pwh_pwl);
      const isSessionHlActive = Boolean(strategyParams.show_session_hl && !isDailyOrWeeklyTimeframe && !isH4Timeframe);
      const isVisible = isPdhPdlActive || isPwhPwlActive || isSessionHlActive;
      liquidityLevelsPrimitiveRef.current.setVisible(isVisible);
      if (isVisible) {
        liquidityLevelsPrimitiveRef.current.setCandleTimes(candleTimeArrayRef.current);
        const allLevels: LiquidityLevelItem[] = [];
        if (isPdhPdlActive) {
          const d1Candles = allReplayDataRef.current?.D1?.candles || allReplayData.D1?.candles;
          const dailyLevels = calculateDailyLiquidityLevels(candle, data.candles, d1Candles);
          allLevels.push(...dailyLevels);
        }
        if (isPwhPwlActive) {
          const w1Candles = allReplayDataRef.current?.W1?.candles || allReplayData.W1?.candles;
          const weeklyLevels = calculateWeeklyLiquidityLevels(candle, data.candles, w1Candles);
          allLevels.push(...weeklyLevels);
        }
        if (isSessionHlActive) {
          const sessionLevels = calculateSessionLiquidityLevels(candle, data.candles);
          allLevels.push(...sessionLevels);
        }
        liquidityLevelsPrimitiveRef.current.setLastCandleTime(candle.time);
        liquidityLevelsPrimitiveRef.current.setLevels(allLevels);
      } else {
        liquidityLevelsPrimitiveRef.current.setLevels([]);
      }
    }

    // Update trades overlay & active positions & running stats in single fast pass
    const processed = processTradesForPlayhead(
      processedTradesMemo.executedTrades,
      processedTradesMemo.rejectedTrades,
      llmPositions,
      candle,
      data.candles,
      data.structures,
      strategyParams,
      positionManagementMode,
      liquidityManualCloses,
      liquidityStrategySnapshotRef.current,
      threeBrainConfig,
      continuationObserverEnabled,
      exitTargetObserverEnabled,
      useLLMSetup,
      activePlanner
    );

    setRunningProfit(processed.runningProfit);
    setTradeStats(processed.tradeStats);
    setActivePositions(processed.activePositions);

    if (tradesPrimitiveRef.current) {
      tradesPrimitiveRef.current.setLastCandleTime(candle.time);
      tradesPrimitiveRef.current.setTimeframe(activeTimeframe);
      tradesPrimitiveRef.current.setTrades(processed.overlayEntries);
    }

    if (chartRef.current) {
      followReplayPlayhead(chartRef.current, isAutoFollowEnabledRef.current);
    }

    return idx + 1;
  }, [strategyParams, processedTradesMemo, llmPositions, useLLMSetup, activePlanner, activeTimeframe, positionManagementMode, liquidityManualCloses, threeBrainConfig, continuationObserverEnabled, exitTargetObserverEnabled]);

  // â”€â”€ Playback controls (continued) â”€â”€

  const startPlayback = useCallback(() => {
    if (!replayData || currentIndex >= replayData.candles.length) return;
    setIsPlaying(true);

    let idx = currentIndex;
    const batchSize = speed === "1000x" ? 50 : speed === "100x" ? 10 : speed === "50x" ? 5 : 1;
    const intervalMs = speed === "1000x" ? 20 : speed === "100x" ? 20 : speed === "50x" ? 25 : (SPEED_MAP[speed] || 50);

    timerRef.current = setInterval(() => {
      if (idx >= replayData.candles.length) {
        clearInterval(timerRef.current!);
        timerRef.current = null;
        setIsPlaying(false);
        return;
      }
      for (let b = 0; b < batchSize && idx < replayData.candles.length; b++) {
        const isIntermediate = b < batchSize - 1 && (idx + 1) < replayData.candles.length;
        idx = advanceCandle(idx, replayData, isIntermediate);
      }
      setCurrentIndex(idx);
    }, intervalMs);
  }, [replayData, currentIndex, speed, advanceCandle]);

  const handleNext = useCallback(() => {
    if (!replayData || currentIndex >= replayData.candles.length) return;
    const next = advanceCandle(currentIndex, replayData);
    setCurrentIndex(next);
  }, [replayData, currentIndex, advanceCandle]);

  const handlePrev = useCallback(() => {
    if (!replayData || currentIndex <= 0) return;
    const prev = currentIndex - 1;
    setChartDataToIndex(prev, replayData);
    setCurrentIndex(prev);
  }, [replayData, currentIndex, setChartDataToIndex]);

  // Re-start timer when speed changes while playing
  useEffect(() => {
    if (isPlaying) {
      stopPlayback();
      // Brief delay so state settles
      setTimeout(() => startPlayback(), 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed]);

  // Cleanup on unmount
  useEffect(() => () => stopPlayback(), [stopPlayback]);

  // â”€â”€ Derived â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  const totalCandles = replayData?.candles.length ?? 0;
  const progress = totalCandles > 0 ? Math.round((currentIndex / totalCandles) * 100) : 0;
  const isReplayFinished = totalCandles > 0 && currentIndex >= totalCandles;
  const currentCandle = replayData?.candles[Math.max(0, currentIndex - 1)];
  const observerPosition = useMemo(() => [...activePositions]
    .filter((position) => !position.is_closed && !position.is_rejected)
    .sort((left, right) => getTimestampSeconds(right.entry_time) - getTimestampSeconds(left.entry_time))[0] ?? null,
  [activePositions]);
  const observerLatestStructure = useMemo(() => {
    if (!replayData || !currentCandle) return null;
    return [...replayData.structures]
      .reverse()
      .find((event) => event.time <= currentCandle.time && (!event.timeframe || event.timeframe.toUpperCase() === "M15")) ?? null;
  }, [replayData, currentCandle]);
  const observerStructureAligned = useMemo(() => {
    if (!observerPosition) return null;

    const direction = String(observerPosition.type ?? "BUY").toUpperCase();
    const structureDirection = `${observerLatestStructure?.direction ?? ""} ${observerLatestStructure?.type ?? ""}`.toUpperCase();
    return direction.includes("BUY")
      ? structureDirection.includes("BULL") || structureDirection.includes("BUY")
      : structureDirection.includes("BEAR") || structureDirection.includes("SELL");
  }, [observerPosition, observerLatestStructure]);
  const continuationStrength = useMemo(() => {
    if (!continuationObserverEnabled || !replayData || !currentCandle || currentIndex <= 0) return null;
    if (!observerPosition || observerPosition.entry_price == null || observerStructureAligned == null) return null;

    const direction = String(observerPosition.type ?? "BUY").toUpperCase();

    return evaluateContinuationStrength({
      direction,
      entryPrice: Number(observerPosition.entry_price),
      currentCandle,
      previousCandles: replayData.candles.slice(Math.max(0, currentIndex - 21), currentIndex - 1),
      atr: calculateATR(replayData.candles, currentCandle.time, strategyParams.atr_period),
      structureAligned: observerStructureAligned,
      structure: observerLatestStructure,
    });
  }, [continuationObserverEnabled, replayData, currentCandle, currentIndex, observerPosition, observerStructureAligned, observerLatestStructure, strategyParams.atr_period]);
  const continuationTrend = useMemo(() => {
    if (!continuationStrength || !replayData || !observerPosition || currentIndex <= 0) return null;

    const direction = String(observerPosition.type ?? "BUY").toUpperCase();
    const scoreHistory = replayData.candles
      .slice(Math.max(0, currentIndex - 3), currentIndex)
      .map((historicalCandle) => {
        const candleIndex = replayData.candles.findIndex((candidate) => candidate.time === historicalCandle.time);
        const latestStructure = [...replayData.structures]
          .reverse()
          .find((event) => event.time <= historicalCandle.time && (!event.timeframe || event.timeframe.toUpperCase() === "M15"));
        const structureDirection = `${latestStructure?.direction ?? ""} ${latestStructure?.type ?? ""}`.toUpperCase();
        const structureAligned = direction.includes("BUY")
          ? structureDirection.includes("BULL") || structureDirection.includes("BUY")
          : structureDirection.includes("BEAR") || structureDirection.includes("SELL");

        return evaluateContinuationStrength({
          direction,
          entryPrice: Number(observerPosition.entry_price),
          currentCandle: historicalCandle,
          previousCandles: replayData.candles.slice(Math.max(0, candleIndex - 20), candleIndex),
          atr: calculateATR(replayData.candles, historicalCandle.time, strategyParams.atr_period),
          structureAligned,
          structure: latestStructure ?? null,
        }).score;
      });

    return { scores: scoreHistory, ...classifyContinuationTrend(scoreHistory) };
  }, [continuationStrength, replayData, observerPosition, currentIndex, strategyParams.atr_period]);
  const exitTargetObserver = useMemo(() => {
    if (!exitTargetObserverEnabled || !currentCandle || !observerPosition || !continuationStrength || observerStructureAligned == null) return null;

    const direction = String(observerPosition.type ?? "BUY").toUpperCase();
    const entryPrice = Number(observerPosition.entry_price ?? 0);
    const currentPrice = Number(observerPosition.current_price ?? currentCandle.close);
    const movementPoints = direction.includes("BUY")
      ? (currentPrice - entryPrice) * 100
      : (entryPrice - currentPrice) * 100;

    return evaluateExitTargetObserver({
      continuationStatus: continuationStrength.status,
      continuationScore: continuationStrength.score,
      floatingNetProfit: Number(observerPosition.pnl ?? 0),
      maxFavorablePoints: Math.max(0, movementPoints),
      maxAdversePoints: Math.max(0, -movementPoints),
      protectEnabled: strategyParams.enable_breakeven,
      protectTriggerPoints: strategyParams.breakeven_trigger
        * (strategyParams.use_price_ratio_scaling && strategyParams.base_reference_price > 0 && entryPrice > 0
          ? entryPrice / strategyParams.base_reference_price
          : 1)
        * 100,
      isBreakevenActive: Boolean(observerPosition.is_be_active),
      isTargetMaxed: Boolean(observerPosition.is_tp_maxed),
      expansionCount: Number(observerPosition.expansion_count ?? 0),
      holdSeconds: Math.max(0, currentCandle.time - getTimestampSeconds(observerPosition.entry_time)),
      maxHoldSeconds: strategyParams.force_24h_close ? 86400 : 0,
      structureAligned: observerStructureAligned,
      adverseReversalConfirmations: 0,
    });
  }, [exitTargetObserverEnabled, currentCandle, observerPosition, continuationStrength, observerStructureAligned, strategyParams.force_24h_close, strategyParams.enable_breakeven, strategyParams.breakeven_trigger, strategyParams.use_price_ratio_scaling, strategyParams.base_reference_price]);
  const collectLiquidityCandidatesAtTime = useCallback((playheadTime: number, currentPrice: number) => {
    if (!replayData) return [] as LiquidityTargetCandidate[];
    const candidates: LiquidityTargetCandidate[] = [];
    const seen = new Set<string>();
    const add = (candidate: LiquidityTargetCandidate) => {
      if (!seen.has(candidate.id) && Number.isFinite(candidate.price) && Number.isFinite(candidate.formedAt)) {
        seen.add(candidate.id);
        candidates.push(candidate);
      }
    };

    for (const timeframe of ["M15", "H1", "H4"]) {
      const dataset = allReplayData[timeframe]
        ?? (replayData.meta.timeframe.toUpperCase() === timeframe ? replayData : null);
      if (!dataset) continue;
      const timeframeSeconds = TIMEFRAME_SECONDS[timeframe];
      const closedCandles = dataset.candles.filter((item) => item.time + timeframeSeconds <= playheadTime);
      if (closedCandles.length === 0) continue;
      const recentCandles = closedCandles.slice(-1000);
      const recentStructures = dataset.structures
        .filter((structure) => structure.time + timeframeSeconds <= playheadTime)
        .slice(-1000);

      if (liquidityTargetToggles.equalHighLow) {
        for (const pool of calculateEqualHighLowPools(recentCandles, recentStructures, playheadTime,
          Math.max(2, recentStructures.length))) {
          add({ id: pool.id, label: pool.label || pool.kind || pool.type, source: pool.kind === "EQL" ? "EQL" : "EQH",
            price: pool.price, side: pool.type === "BSL" ? "UP" : "DOWN", timeframe,
            formedAt: (pool.confirmedAt ?? pool.startTime) + timeframeSeconds, status: pool.isSwept ? "SWEPT" : "FRESH" });
        }
      }
      if (liquidityTargetToggles.clearSwing) {
        for (const pool of calculateClearSwingLiquidity(recentCandles, playheadTime, timeframe, Number.MAX_SAFE_INTEGER)) {
          add({ id: pool.id, label: pool.label || `${timeframe} ${pool.type}`, source: "CLEAR_SWING",
            price: pool.price, side: pool.type === "BSL" ? "UP" : "DOWN", timeframe,
            formedAt: (pool.confirmedAt ?? pool.startTime) + timeframeSeconds, status: "FRESH" });
        }
      }
      if (liquidityTargetToggles.fvg) {
        for (const zone of calculateFairValueGaps(recentCandles, playheadTime, timeframe, {
          lookbackBars: Math.max(3, recentCandles.length),
          maxPerDirection: Number.MAX_SAFE_INTEGER,
        })) {
          const price = (zone.bottomPrice + zone.topPrice) / 2;
          add({ id: zone.id, label: `${zone.label} CE`, source: "FVG", price,
            side: price >= currentPrice ? "UP" : "DOWN", timeframe, formedAt: zone.startTime + timeframeSeconds,
            status: zone.fillPercent > 0 ? "PARTIAL" : "FRESH" });
        }
      }
    }

    const addPreviousPeriod = (enabled: boolean, periodCandles: ReplayCandle[] | undefined,
      highSource: "PDH" | "PWH", lowSource: "PDL" | "PWL") => {
      if (!enabled || !periodCandles || periodCandles.length < 2) return;
      const activeIndex = getCandleIndexAtOrBefore(periodCandles, playheadTime);
      if (activeIndex < 1) return;
      const previous = periodCandles[activeIndex - 1];
      const active = periodCandles[activeIndex];
      const replaySeconds = TIMEFRAME_SECONDS[replayData.meta.timeframe.toUpperCase()] ?? TIMEFRAME_SECONDS.M15;
      const visible = replayData.candles.filter((item) => (
        item.time >= active.time && item.time + replaySeconds <= playheadTime
      ));
      const addLevel = (source: "PDH" | "PWH" | "PDL" | "PWL", price: number, side: TargetSide) => {
        const broken = visible.some((item) => side === "UP" ? item.close >= price : item.close <= price);
        const swept = visible.some((item) => side === "UP" ? item.high >= price : item.low <= price);
        add({ id: `${source}-${active.time}-${price.toFixed(2)}`, label: source, source, price, side,
          timeframe: source.startsWith("PW") ? "W1" : "D1", formedAt: active.time,
          status: broken ? "BROKEN" : swept ? "SWEPT" : "FRESH" });
      };
      addLevel(highSource, previous.high, "UP");
      addLevel(lowSource, previous.low, "DOWN");
    };
    addPreviousPeriod(liquidityTargetToggles.pdhPdl, allReplayData.D1?.candles, "PDH", "PDL");
    addPreviousPeriod(liquidityTargetToggles.pwhPwl, allReplayData.W1?.candles, "PWH", "PWL");

    if (liquidityTargetToggles.session) {
      const replaySeconds = TIMEFRAME_SECONDS[replayData.meta.timeframe.toUpperCase()] ?? TIMEFRAME_SECONDS.M15;
      const closedReplayCandles = replayData.candles.filter((item) => item.time + replaySeconds <= playheadTime);
      const candleAtTime = closedReplayCandles.at(-1) ?? null;
      if (candleAtTime) {
        for (const level of calculateSessionLiquidityLevels(candleAtTime, closedReplayCandles)) {
          if (level.endTime > playheadTime) continue;
          const side: TargetSide = level.type.endsWith("H") || level.type.endsWith("_H") ? "UP" : "DOWN";
          add({ id: level.id, label: level.label || level.type, source: "SESSION", price: level.price, side,
            timeframe: activeTimeframe, formedAt: level.endTime,
            status: level.status === "UNTOUCHED" ? "FRESH" : level.status });
        }
      }
    }
    return candidates;
  }, [replayData, allReplayData, activeTimeframe, liquidityTargetToggles]);

  const liquiditySnapshot = useMemo<LiquidityTradeSnapshot | null>(() => {
    if (positionManagementMode !== "liquidity" || !replayData || !currentCandle) return null;
    const focus = [...activePositions]
      .filter((position) => !position.is_rejected && Number(position.entry_time) <= currentCandle.time)
      .sort((left, right) => Number(left.is_closed) - Number(right.is_closed)
        || getTimestampSeconds(right.entry_time) - getTimestampSeconds(left.entry_time))[0];
    if (!focus) return null;
    const entryTime = getTimestampSeconds(focus.entry_time);
    const entryPrice = Number(focus.entry_price);
    const initialStop = Number(focus.original_sl ?? focus.sl);
    if (!entryTime || !Number.isFinite(entryPrice) || !Number.isFinite(initialStop)) return null;
    const tradeId = liquidityTradeKey(Number(focus.ticket), entryTime);
    const frozenStrategyParams = liquidityStrategySnapshotRef.current.get(tradeId) ?? strategyParams;
    const priceRatio = frozenStrategyParams.use_price_ratio_scaling && frozenStrategyParams.base_reference_price > 0
      ? entryPrice / frozenStrategyParams.base_reference_price : 1;
    let snapshot = liquiditySnapshotCacheRef.current.get(tradeId);
    if (!snapshot) {
      const replayTimeframe = (replayData.meta.timeframe || activeTimeframe).toUpperCase();
      const timeframeSeconds = TIMEFRAME_SECONDS[replayTimeframe] ?? TIMEFRAME_SECONDS.M15;
      snapshot = buildLiquidityTradeSnapshot({
        tradeId, engineVersion: "1.0.0",
        direction: String(focus.type).toUpperCase().includes("SELL") ? "SELL" : "BUY",
        entryTime, entryPrice, initialStop, effectiveLot: Number(focus.lot_size), priceRatio,
        timeframe: replayTimeframe,
        candles: replayData.candles.filter((item) => item.time + timeframeSeconds <= entryTime),
        candidates: collectLiquidityCandidatesAtTime(entryTime, entryPrice),
        entrySignal: getEntryStructureInfo(entryTime, replayData.structures, focus.type).latestType,
        entryFilterSnapshot: { ...entryFilterParams }, strategyParamSnapshot: { ...frozenStrategyParams },
      });
      liquiditySnapshotCacheRef.current.set(tradeId, snapshot);
    }
    const snapshotEnd = Math.min(currentCandle.time, getTimestampSeconds(focus.exit_time) || currentCandle.time);
    for (const replayCandle of replayData.candles) {
      if (replayCandle.time >= entryTime && replayCandle.time <= snapshotEnd) {
        snapshot = advanceLiquidityTargetStatuses(snapshot, replayCandle);
      }
    }
    if (focus.is_closed) {
      for (const target of snapshot.initialTargets) {
        if (target.status === "PENDING") snapshot = setLiquidityTargetStatus(snapshot, target.id, "MISSED", snapshotEnd);
      }
    }
    return { ...snapshot, liveCandidates: createLiveLiquidityCandidates(snapshot, snapshotEnd,
      collectLiquidityCandidatesAtTime(snapshotEnd, Number(focus.current_price ?? currentCandle.close))) };
  }, [positionManagementMode, replayData, currentCandle, activePositions, strategyParams, entryFilterParams, activeTimeframe, collectLiquidityCandidatesAtTime]);

  useEffect(() => {
    liquidityTargetPrimitiveRef.current?.setVisible(positionManagementMode === "liquidity");
    liquidityTargetPrimitiveRef.current?.setItems(liquiditySnapshot && currentCandle
      ? buildLiquidityTargetRenderItems(liquiditySnapshot, currentCandle.time) : []);
  }, [positionManagementMode, liquiditySnapshot, currentCandle]);

  const handleLiquidityManualClose = useCallback((position: any) => {
    if (positionManagementMode !== "liquidity" || position.is_closed || position.is_rejected || !currentCandle) return;
    const entryTime = getTimestampSeconds(position.entry_time);
    setLiquidityManualCloses((previous) => ({ ...previous,
      [liquidityTradeKey(Number(position.ticket), entryTime)]: { time: currentCandle.time, price: currentCandle.close } }));
  }, [positionManagementMode, currentCandle]);

  const probabilitySnapshot = useMemo(() => {
    if (!replayData || !currentCandle || currentIndex <= 0) return null;

    const playheadTime = currentCandle.time;
    const currentPrice = currentCandle.close;
    const magnets: TargetMagnet[] = [];
    const events: LiquidityEvent[] = [];
    const radarStructures = ["M15", "H1", "H4"].flatMap((timeframe) => {
      const dataset = allReplayData[timeframe]
        ?? (replayData.meta.timeframe.toUpperCase() === timeframe ? replayData : null);
      return dataset?.structures ?? [];
    });

    const addMagnet = (magnet: TargetMagnet) => {
      if (!Number.isFinite(magnet.price) || magnets.some((existing) => existing.id === magnet.id)) return;
      magnets.push(magnet);
      if ((magnet.status === "SWEPT" || magnet.status === "BROKEN") && magnet.eventTime != null) {
        events.push({
          side: magnet.side,
          price: magnet.price,
          status: magnet.status,
          eventTime: magnet.eventTime,
        });
      }
    };

    for (const timeframe of ["M15", "H1", "H4"]) {
      const dataset = allReplayData[timeframe]
        ?? (replayData.meta.timeframe.toUpperCase() === timeframe ? replayData : null);
      if (!dataset) continue;
      const playheadIndex = getCandleIndexAtOrBefore(dataset.candles, playheadTime);
      if (playheadIndex < 0) continue;
      const recentCandles = dataset.candles.slice(Math.max(0, playheadIndex - 1000), playheadIndex + 1);
      const recentStructures = dataset.structures.filter((structure) => structure.time <= playheadTime).slice(-300);

      for (const pool of calculateEqualHighLowPools(recentCandles, recentStructures, playheadTime)) {
        addMagnet({
          id: `RADAR-${pool.id}`,
          label: pool.label || pool.kind || pool.type,
          source: pool.kind === "EQL" ? "EQL" : "EQH",
          price: pool.price,
          side: pool.type === "BSL" ? "UP" : "DOWN",
          timeframe,
          status: pool.isSwept ? "SWEPT" : "FRESH",
          formedAt: pool.startTime,
          eventTime: pool.isSwept ? pool.endTime : undefined,
        });
      }

      for (const pool of calculateClearSwingLiquidity(recentCandles, playheadTime, timeframe)) {
        addMagnet({
          id: `RADAR-${pool.id}`,
          label: pool.label || `${timeframe} ${pool.type}`,
          source: "CLEAR_SWING",
          price: pool.price,
          side: pool.type === "BSL" ? "UP" : "DOWN",
          timeframe,
          status: "FRESH",
          formedAt: pool.startTime,
        });
      }

      for (const zone of calculateFairValueGaps(recentCandles, playheadTime, timeframe)) {
        const price = (zone.bottomPrice + zone.topPrice) / 2;
        addMagnet({
          id: `RADAR-${zone.id}`,
          label: zone.label,
          source: "FVG",
          price,
          side: price >= currentPrice ? "UP" : "DOWN",
          timeframe,
          status: zone.fillPercent > 0 ? "PARTIAL" : "FRESH",
          formedAt: zone.startTime,
        });
      }
    }

    const latestLevelByType = (levels: LiquidityLevelItem[]) => {
      const latest = new Map<string, LiquidityLevelItem>();
      for (const level of levels) {
        const existing = latest.get(level.type);
        if (!existing || level.startTime > existing.startTime) latest.set(level.type, level);
      }
      return [...latest.values()];
    };
    const isHighLevel = (type: string) => type.endsWith("H") || type.endsWith("_H");
    const addReferenceLevels = (levels: LiquidityLevelItem[]) => {
      for (const level of latestLevelByType(levels)) {
        const side: TargetSide = isHighLevel(level.type) ? "UP" : "DOWN";
        const interactionStart = level.type.includes("_") ? level.endTime + 1 : level.startTime;
        const eventCandle = level.status === "UNTOUCHED" ? undefined : replayData.candles.find((candle) => {
          if (candle.time < interactionStart || candle.time > playheadTime) return false;
          if (level.status === "BROKEN") return side === "UP" ? candle.close >= level.price : candle.close <= level.price;
          return side === "UP" ? candle.high >= level.price : candle.low <= level.price;
        });
        const source = level.type === "PDH" || level.type === "PDL" || level.type === "PWH" || level.type === "PWL"
          ? level.type
          : "SESSION";
        addMagnet({
          id: `RADAR-${level.id}`,
          label: level.label || level.type,
          source,
          price: level.price,
          side,
          timeframe: level.type.startsWith("PW") ? "W1" : level.type.startsWith("PD") ? "D1" : activeTimeframe,
          status: level.status === "UNTOUCHED" ? "FRESH" : level.status,
          formedAt: level.startTime,
          eventTime: eventCandle?.time,
        });
      }
    };

    const addPreviousPeriodLevels = (
      periodCandles: ReplayCandle[] | undefined,
      highType: "PDH" | "PWH",
      lowType: "PDL" | "PWL",
    ) => {
      if (!periodCandles || periodCandles.length < 2) return;
      const activePeriodIndex = getCandleIndexAtOrBefore(periodCandles, playheadTime);
      if (activePeriodIndex < 1) return;
      const previousPeriod = periodCandles[activePeriodIndex - 1];
      const activePeriod = periodCandles[activePeriodIndex];
      const activeCandles = replayData.candles.filter((candle) => (
        candle.time >= activePeriod.time && candle.time <= playheadTime
      ));

      const buildLevel = (type: "PDH" | "PWH" | "PDL" | "PWL", price: number, side: TargetSide): LiquidityLevelItem => {
        const broken = activeCandles.find((candle) => side === "UP" ? candle.close >= price : candle.close <= price);
        const swept = activeCandles.find((candle) => side === "UP" ? candle.high >= price : candle.low <= price);
        const status: LiquidityLevelStatus = broken ? "BROKEN" : swept ? "SWEPT" : "UNTOUCHED";
        return {
          id: `${type}-${activePeriod.time}-${price.toFixed(2)}`,
          type,
          price,
          startTime: activePeriod.time,
          endTime: playheadTime,
          status,
          label: `${type} ${price.toFixed(2)}`,
        };
      };

      addReferenceLevels([
        buildLevel(highType, previousPeriod.high, "UP"),
        buildLevel(lowType, previousPeriod.low, "DOWN"),
      ]);
    };

    addPreviousPeriodLevels(allReplayData.D1?.candles, "PDH", "PDL");
    addPreviousPeriodLevels(allReplayData.W1?.candles, "PWH", "PWL");
    addReferenceLevels(
      calculateSessionLiquidityLevels(currentCandle, replayData.candles)
        .filter((level) => level.endTime <= playheadTime),
    );

    const priceRatio = strategyParams.use_price_ratio_scaling
      && strategyParams.base_reference_price > 0
      && currentPrice > 0
      ? currentPrice / strategyParams.base_reference_price
      : 1;
    const fallbackStopDistance = Math.max(
      strategyParams.min_sl_dist * priceRatio,
      Math.min(strategyParams.max_sl_dist * priceRatio, strategyParams.trailing_distance * priceRatio),
    );
    const positionStop = Number(observerPosition?.sl ?? 0);
    const stopDistance = positionStop > 0 ? Math.abs(currentPrice - positionStop) : fallbackStopDistance;
    const positionDirection = String(observerPosition?.type ?? "").toUpperCase().includes("SELL") ? "SELL" : "BUY";
    const protectedTypes = positionDirection === "BUY" ? new Set(["LL", "HL"]) : new Set(["HH", "LH"]);
    const latestProtectedSwing = [...radarStructures]
      .filter((structure) => structure.time <= playheadTime && protectedTypes.has(structure.type?.toUpperCase()))
      .filter((structure) => positionDirection === "BUY" ? structure.price < currentPrice : structure.price > currentPrice)
      .sort((left, right) => right.time - left.time)[0]?.price ?? null;
    const latestLiquidityEvent = events
      .filter((event) => event.eventTime === playheadTime)
      .sort((left, right) => Number(right.status === "BROKEN") - Number(left.status === "BROKEN"))[0] ?? null;

    return evaluateProbabilityEngine({
      candles: replayData.candles,
      currentTime: playheadTime,
      timeframe: replayData.meta.timeframe || activeTimeframe,
      structures: radarStructures,
      targets: magnets,
      stopDistance,
      activePosition: observerPosition && positionStop > 0 && Number(observerPosition.entry_price ?? 0) > 0
        ? {
          direction: positionDirection,
          entryPrice: Number(observerPosition.entry_price),
          currentStop: positionStop,
          latestProtectedSwing,
        }
        : null,
      latestLiquidityEvent,
    });
  }, [replayData, currentCandle, currentIndex, allReplayData, activeTimeframe, observerPosition, strategyParams]);
  const positionManagementComparison = useMemo(() => {
    if (!replayData || !currentCandle) return null;

    const simulateMode = (mode: ReplayExecutionMode) => processTradesForPlayhead(
      processedTradesMemo.executedTrades,
      processedTradesMemo.rejectedTrades,
      llmPositions,
      currentCandle,
      replayData.candles,
      replayData.structures,
      strategyParams,
      mode,
      liquidityManualCloses,
      mode === positionManagementMode ? liquidityStrategySnapshotRef.current : new Map(),
      threeBrainConfig,
      continuationObserverEnabled,
      exitTargetObserverEnabled,
      useLLMSetup,
      activePlanner,
    );
    const original = simulateMode("original");
    const threeBrain = simulateMode("three-brain");
    const liquidity = simulateMode("liquidity");
    const getWinRate = (stats: { wins: number; losses: number }) => {
      const completed = stats.wins + stats.losses;
      return completed > 0 ? (stats.wins / completed) * 100 : 0;
    };

    return {
      original: {
        netProfit: original.runningProfit,
        wins: original.tradeStats.wins,
        losses: original.tradeStats.losses,
        winRate: getWinRate(original.tradeStats),
        threeBrainExits: original.tradeStats.threeBrainExits,
      },
      threeBrain: {
        netProfit: threeBrain.runningProfit,
        wins: threeBrain.tradeStats.wins,
        losses: threeBrain.tradeStats.losses,
        winRate: getWinRate(threeBrain.tradeStats),
        threeBrainExits: threeBrain.tradeStats.threeBrainExits,
      },
      liquidity: {
        netProfit: liquidity.runningProfit,
        wins: liquidity.tradeStats.wins,
        losses: liquidity.tradeStats.losses,
        winRate: getWinRate(liquidity.tradeStats),
        threeBrainExits: 0,
      },
      deltaNetProfit: threeBrain.runningProfit - original.runningProfit,
      deltaWinRate: getWinRate(threeBrain.tradeStats) - getWinRate(original.tradeStats),
    };
  }, [replayData, currentCandle, processedTradesMemo, llmPositions, strategyParams, useLLMSetup, activePlanner, liquidityManualCloses, threeBrainConfig, continuationObserverEnabled, exitTargetObserverEnabled]);
  const completedTrades = tradeStats.wins + tradeStats.losses;
  const winRate = completedTrades > 0 ? Math.round((tradeStats.wins / completedTrades) * 100) : 0;
  const initialBalance = strategyParams.initial_balance ?? INITIAL_BALANCE;
  const currentEquity = initialBalance + runningProfit;

  const handleExportCSV = useCallback(() => {
    if (!replayData || !replayData.candles.length) return;

    const headers = [
      "Ticket", "Symbol", "Type", "EntryStructure", "CloseType", "EntryPrice", "ExitPrice",
      "SL", "TP", "Profit", "Spread_Cost", "Commission", "Swap", "Net_Profit",
      "Session", "Session_IsDST",
      "EntryTime", "ExitTime", "LotSize", "MagicNumber", "Timeframe",
      "Status", "Reject_Reason",
      "BodyRatio", "BodyRatioMin", "BodyRatioPassed", "BodyRatioMode",
      "InitialSL", "InitialTP", "FinalSL", "FinalTP",
      "InitialRiskPoints", "InitialRewardPoints",
      "FinalRiskPoints", "FinalRewardPoints",
      "TrailingModified", "TrailingCount",
      "TPExpanded", "TPExpandCount",
      "MaxFavorablePoints", "MaxAdversePoints",
      "CloseReason"
    ];

    const rows: string[] = [headers.join(",")];

    const m15Data = allReplayData.M15 ?? (replayData.meta.timeframe === "M15" ? replayData : null);
    const h1Data = allReplayData.H1 ?? (replayData.meta.timeframe === "H1" ? replayData : null);
    const h4Data = allReplayData.H4 ?? (replayData.meta.timeframe === "H4" ? replayData : null);
    const m15Candles = m15Data?.candles ?? [];
    const h1Candles = h1Data?.candles ?? [];
    const h4Candles = h4Data?.candles ?? [];

    const { executedTrades, rejectedTrades } = getProcessedReplayTrades(
      replayData,
      replayData.structures,
      entryFilterParams,
      m15Candles,
      h1Candles,
      h4Candles,
      useLLMSetup || decisionEngine === "llm",
    );

    const endCandle = replayData.candles[replayData.candles.length - 1];
    const simTime = endCandle.time;

    // 1. Process Executed Trades
    for (const t of executedTrades) {
      const entryTs = t.entry_time ?? 0;
      const exportStrategyParams = positionManagementMode === "liquidity"
        ? liquidityStrategySnapshotRef.current.get(liquidityTradeKey(t.ticket, entryTs)) ?? strategyParams
        : strategyParams;
      const actualLot = getActualLotSize(t);
      const baseLot = exportStrategyParams.lot_override > 0 ? exportStrategyParams.lot_override : actualLot;
      const entryPriceVal = t.entry_price ?? 0;
      const ratio = (exportStrategyParams.use_price_ratio_scaling && exportStrategyParams.base_reference_price > 0 && entryPriceVal > 0)
        ? entryPriceVal / exportStrategyParams.base_reference_price
        : 1.0;
      const lotSize = exportStrategyParams.use_price_ratio_scaling
        ? Math.max(0.01, Number((baseLot / ratio).toFixed(2)))
        : baseLot;

      const dynamicLevels = shouldUseThreeBrainExecution(
        positionManagementMode === "three-brain" ? "three-brain" : "original",
        continuationObserverEnabled,
        exitTargetObserverEnabled,
      )
        ? simulateThreeBrainTradeOutcome(t, replayData.candles, replayData.structures, exportStrategyParams, simTime, threeBrainConfig)
        : positionManagementMode === "liquidity"
          ? simulateLiquidityReplayTradeOutcome(t, replayData.candles, replayData.structures, exportStrategyParams, {
            currentCandleTime: simTime,
            manualClose: liquidityManualCloses[liquidityTradeKey(t.ticket, entryTs)] ?? null,
          })
          : simulateTrailingSLTP(t, replayData.candles, simTime, replayData.structures, exportStrategyParams);
      const isClosed = dynamicLevels.isClosedSimulated;
      const exitPrice = isClosed
        ? (dynamicLevels.exitPriceSimulated ?? entryPriceVal)
        : (replayData.candles[replayData.candles.length - 1]?.close ?? entryPriceVal);
      const exitTs = isClosed
        ? dynamicLevels.exitTimeSimulated
        : (replayData.candles[replayData.candles.length - 1]?.time ?? entryTs);

      const typeLower = t.type.toLowerCase();
      const entryCandle = replayData.candles.find(c => c.time === entryTs) || replayData.candles.find(c => c.time === (entryTs - 900));
      const entrySpreadPts = (entryCandle?.spread != null && entryCandle.spread > 0) ? entryCandle.spread : 4;
      const spreadCost = (t.spread_cost != null && t.spread_cost > 0)
        ? t.spread_cost
        : Number(((entrySpreadPts * 0.01) * lotSize * 100).toFixed(2));
      const commission = t.commission ?? 0;
      const swap = t.swap != null && t.swap !== 0
        ? t.swap
        : calculateTradeSwap(entryTs, exitTs ?? entryTs, lotSize, typeLower === "buy");

      let grossProfit = 0;
      let netProfit = 0;
      if (typeLower === "buy") {
        grossProfit = Number(((exitPrice - entryPriceVal) * lotSize * 100).toFixed(2));
      } else {
        grossProfit = Number(((entryPriceVal - exitPrice) * lotSize * 100).toFixed(2));
      }
      netProfit = Number((grossProfit - spreadCost - commission + swap).toFixed(2));

      // Structure info
      const { latestType, bosCycle } = getEntryStructureInfo(entryTs, replayData.structures, t.type);
      const entryStructure = latestType === "CHOCH" ? "CHoCH" : (bosCycle > 0 ? `BoS_${bosCycle}` : "BoS");

      // Close type
      let closeType = "UNKNOWN";
      const cReason = (dynamicLevels.closeReason as string) ?? "";
      if (cReason === "24H_FORCE") closeType = "24H_FORCE";
      else if (cReason === "MANUAL") closeType = "MANUAL";
      else if (cReason === "PROFIT_TARGET") closeType = "PROFIT_TARGET";
      else if (cReason === "SL") closeType = "HIT_SL";
      else if (cReason === "TP") closeType = dynamicLevels.expansionCount > 0
        ? `HIT_TP${dynamicLevels.expansionCount + 1}` : "HIT_TP1";
      else if (cReason === "3_BOS_EXIT") closeType = "3_BOS_EXIT";
      else if (cReason.startsWith("THREE_BRAIN")) closeType = cReason;
      else if (!isClosed) closeType = "OPEN";

      const initialSL = dynamicLevels.initialSL ?? 0;
      const initialTP = dynamicLevels.initialTP ?? 0;
      const finalSL = dynamicLevels.sl ?? initialSL;
      const finalTP = dynamicLevels.tp ?? initialTP;

      const initialRiskPts = Math.round(Math.abs(entryPriceVal - initialSL) * 100);
      const initialRewardPts = Math.round(Math.abs(initialTP - entryPriceVal) * 100);
      const finalRiskPts = Math.round(Math.abs(entryPriceVal - finalSL) * 100);
      const finalRewardPts = Math.round(Math.abs(finalTP - entryPriceVal) * 100);

      const trailingModified = (dynamicLevels.slHistory?.length || 0) > 1 ? "YES" : "NO";
      const trailingCount = Math.max(0, (dynamicLevels.slHistory?.length || 1) - 1);
      const tpExpanded = (dynamicLevels.expansionCount || 0) > 0 ? "YES" : "NO";
      const tpExpandCount = dynamicLevels.expansionCount || 0;

      const row = [
        t.ticket,
        symbol,
        t.type.toUpperCase(),
        entryStructure,
        closeType,
        entryPriceVal.toFixed(priceDecimals),
        exitPrice.toFixed(priceDecimals),
        finalSL.toFixed(priceDecimals),
        finalTP.toFixed(priceDecimals),
        grossProfit.toFixed(2),
        spreadCost.toFixed(2),
        commission.toFixed(2),
        swap.toFixed(2),
        netProfit.toFixed(2),
        t.session || "LONDON",
        "NO",
        formatMT5Time(entryTs),
        formatMT5Time(exitTs),
        lotSize.toFixed(2),
        111,
        replayData.meta.timeframe || "M15",
        isClosed ? "CLOSED" : "OPEN",
        "",
        "0.00",
        "0.50",
        "YES",
        "",
        initialSL.toFixed(2),
        initialTP.toFixed(2),
        finalSL.toFixed(2),
        finalTP.toFixed(2),
        initialRiskPts,
        initialRewardPts,
        finalRiskPts,
        finalRewardPts,
        trailingModified,
        trailingCount,
        tpExpanded,
        tpExpandCount,
        dynamicLevels.maxFavorablePoints || 0,
        dynamicLevels.maxAdversePoints || 0,
        dynamicLevels.closeReason || (isClosed ? closeType : "")
      ];
      rows.push(row.join(","));
    }

    // 2. Process Rejected Trades
    for (const r of rejectedTrades) {
      const entryTs = r.entry_time ?? 0;
      const entryPriceVal = r.entry_price ?? 0;
      const { latestType, bosCycle } = getEntryStructureInfo(entryTs, replayData.structures, r.type);
      const entryStructure = latestType === "CHOCH" ? "CHoCH" : (bosCycle > 0 ? `BoS_${bosCycle}` : "BoS");

      const row = [
        r.ticket,
        symbol,
        r.type.toUpperCase(),
        entryStructure,
        "REJECTED",
        entryPriceVal.toFixed(priceDecimals),
        "0.00",
        (r.sl ?? 0).toFixed(priceDecimals),
        (r.tp ?? 0).toFixed(priceDecimals),
        "0.00",
        "0.00",
        "0.00",
        "0.00",
        "0.00",
        r.session || "LONDON",
        "NO",
        formatMT5Time(entryTs),
        "",
        (r.lot_size ?? 0.05).toFixed(2),
        111,
        replayData.meta.timeframe || "M15",
        "REJECTED",
        `"${(r.reject_reason || "FILTER_REJECTED").replace(/"/g, '""')}"`,
        "0.00",
        "0.50",
        "NO",
        "",
        (r.sl ?? 0).toFixed(2),
        (r.tp ?? 0).toFixed(2),
        (r.sl ?? 0).toFixed(2),
        (r.tp ?? 0).toFixed(2),
        0,
        0,
        0,
        0,
        "NO",
        0,
        "NO",
        0,
        0,
        0,
        `"${(r.reject_reason || "FILTER_REJECTED").replace(/"/g, '""')}"`
      ];
      rows.push(row.join(","));
    }

    // Trigger browser download
    const csvContent = "data:text/csv;charset=utf-8," + encodeURIComponent(rows.join("\n"));
    const downloadAnchor = document.createElement("a");

    // Penamaan file dinamis sesuai rentang tanggal data yang difilter (bukan tanggal hari ini)
    let exportDateStr = "";
    if (replayData.candles && replayData.candles.length > 0) {
      const lastCandle = replayData.candles[replayData.candles.length - 1];
      const lastDate = new Date(lastCandle.time * 1000);
      const yyyy = lastDate.getUTCFullYear();
      const mm = String(lastDate.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(lastDate.getUTCDate()).padStart(2, "0");
      exportDateStr = `${yyyy}-${mm}-${dd}`;
    } else if (yearFrom === yearTo) {
      const mm = String(monthTo).padStart(2, "0");
      exportDateStr = `${yearTo}-${mm}`;
    } else {
      exportDateStr = `${yearFrom}_${yearTo}`;
    }

    downloadAnchor.setAttribute("href", csvContent);
    downloadAnchor.setAttribute("download", `Backtest_Results_${symbol}_${exportDateStr}-replay.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }, [replayData, allReplayData, entryFilterParams, strategyParams, useLLMSetup, decisionEngine, positionManagementMode, liquidityManualCloses, threeBrainConfig, continuationObserverEnabled, exitTargetObserverEnabled, yearFrom, monthFrom, yearTo, monthTo]);

  // â”€â”€ Render â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  return (
    <div
      className="flex flex-col size-full text-[var(--text-primary)] transition-all duration-300 ease-in-out"
      style={{ background: "var(--bg-page)", paddingLeft: "var(--sidebar-offset, 250px)", transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)", overflow: "hidden" }}
    >
      {/* â”€â”€ Header â”€â”€ */}
      <div
        className="relative z-30 flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3 border-b backdrop-blur-md bg-[rgba(255,255,255,0.65)] overflow-visible flex-nowrap"
        style={{ borderColor: "rgba(var(--neon-blue-rgb), 0.15)", boxShadow: "0 4px 30px rgba(0,0,0,0.2)" }}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-md text-lg sm:text-xl hover:scale-105 transition-transform duration-200 ease-out shadow-[0_0_15px_rgba(var(--neon-cyan-rgb),0.15)] select-none">
            <Clapperboard size={18} strokeWidth={1.8} aria-hidden="true" className="text-[var(--text-primary)]" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-none mb-0.5 whitespace-nowrap flex items-center gap-2">
              <span>Replay Trades</span>
              <span className="rounded-md bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-sky-600">
                {symbol}
              </span>
            </h1>
            <p className="text-[var(--text-tertiary)] text-[10px] sm:text-[11px] whitespace-nowrap">
              Replay historical trades & evaluate strategy
            </p>
          </div>
        </div>

        {/* Filter controls + Playback Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap justify-end min-w-0 shrink-0">
          {/* If replayData is loaded, render playback controls FIRST! */}
          {replayData && (
            <>
              {/* Playback Control Deck */}
              <div className="inline-flex items-center gap-1 p-0.5 sm:p-1 bg-[rgba(240,247,255,0.7)] border border-blue-200/80 rounded-xl shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.8)]">
                {/* Jump / Cut to Bar (TradingView Bar Replay ) */}
                <button
                  onClick={() => {
                    setIsCutMode((prev) => !prev);
                    if (plannerTool !== "none") setPlannerTool("none");
                  }}
                  title="Jump to Bar (TradingView ) - Klik candle di chart untuk memotong replay ke titik tersebut"
                  className={cn(
                    "flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 cursor-pointer border select-none",
                    isCutMode
                      ? "bg-rose-500/20 text-rose-300 border-rose-500/60 shadow-[0_0_12px_rgba(244,63,94,0.35)] animate-pulse"
                      : "text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border-transparent hover:border-rose-500/30"
                  )}
                >
                  <Scissors size={12} />
                  <span>{isCutMode ? "Cut..." : "Jump"}</span>
                </button>

                {/* Rewind */}
                <button
                  onClick={handlePrev}
                  disabled={isPlaying || currentIndex <= 0}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 disabled:hover:bg-transparent"
                >
                  <Rewind size={12} />
                  <span>Prev</span>
                </button>

                {/* Play / Pause */}
                <button
                  onClick={isPlaying ? stopPlayback : startPlayback}
                  disabled={currentIndex >= totalCandles}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer shadow-sm border",
                    isPlaying
                      ? "bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20 shadow-[0_0_10px_rgba(239,68,68,0.15)]"
                      : "bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border-cyan-500/20 shadow-[0_0_10px_rgba(34,211,238,0.15)]"
                  )}
                >
                  {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                  <span>{isPlaying ? "Pause" : "Play"}</span>
                </button>

                {/* Next */}
                <button
                  onClick={handleNext}
                  disabled={isPlaying || currentIndex >= totalCandles}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 disabled:hover:bg-transparent"
                >
                  <SkipForward size={12} />
                  <span>Next</span>
                </button>

                {/* Stop */}
                <button
                  onClick={handleStop}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 cursor-pointer text-red-400 hover:text-red-300 hover:bg-red-500/10"
                >
                  <Square size={12} />
                  <span>Stop</span>
                </button>
              </div>

              {/* Speed Selector (Compact) */}
              <div className="flex items-center gap-1 ml-0.5">
                <CustomSelect
                  value={speed}
                  onChange={(val) => setSpeed(val as any)}
                  options={["1x", "2x", "3x", "5x", "10x", "50x", "100x", "1000x"]}
                  getLabel={(s) => `${s}`}
                  accent="cyan"
                  className="w-20 text-xs"
                />
              </div>

              {/* Progress Bar (Compact) */}
              <div className="flex items-center gap-1.5 w-20 sm:w-24 ml-0.5">
                <div className="flex-1 h-1.5 rounded-full bg-[rgba(100,116,139,0.15)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary,#94a3b8)] min-w-[24px] text-right">
                  {progress}%
                </span>
              </div>

              {/* Export CSV Button (Active when replay finished 100%, Disabled otherwise) */}
              <button
                onClick={handleExportCSV}
                disabled={!isReplayFinished}
                title={isReplayFinished ? "Download Backtest Results (.csv)" : "Download aktif otomatis setelah replay selesai (100%)"}
                className={cn(
                  "flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-xs transition-all duration-200 active:scale-95 shadow-sm border select-none whitespace-nowrap",
                  isReplayFinished
                    ? "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.25)] cursor-pointer animate-pulse"
                    : "bg-[#BFDBFE]/50 text-slate-500 border-blue-300/50 opacity-40 cursor-not-allowed"
                )}
              >
                <Download size={12} />
                <span>Export</span>
              </button>

              {/* Vertical separator */}
              <div className="w-[1px] h-5 bg-[#BFDBFE]/70 self-center mx-0.5" />
            </>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
            {/* Instrument Dropdown */}
            <InstrumentSelector align="right" compact />

            {/* Timeframe Dropdown (Compact) */}
            <div className="flex items-center gap-1">
              <CustomSelect
                value={activeTimeframe}
                onChange={(val) => handleTimeframeChange(val as string)}
                options={["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"]}
                getLabel={(tf) => {
                  const labels: Record<string, string> = {
                    M1: "M1",
                    M5: "M5",
                    M15: "M15",
                    M30: "M30",
                    H1: "H1",
                    H4: "H4",
                    D1: "Day",
                    W1: "Week",
                  };
                  return labels[tf] || tf;
                }}
                accent="blue"
                className="w-24 text-xs"
              />
            </div>

            <Calendar size={14} className="text-[var(--neon-blue,#38bdf8)] animate-pulse hidden xl:inline-block" />

            {/* From */}
            <CustomSelect
              value={yearFrom}
              onChange={setYearFrom}
              options={availableYearsFrom}
              getLabel={(val) => String(val)}
              accent="blue"
            />
            <CustomSelect
              value={monthFrom}
              onChange={setMonthFrom}
              options={availableMonthsFrom}
              getLabel={(val) => MONTHS[val - 1]}
              accent="purple"
              className="w-24 sm:w-28"
            />

            <ArrowRight size={13} className="text-slate-400 mx-0.5" />

            {/* To */}
            <CustomSelect
              value={yearTo}
              onChange={setYearTo}
              options={availableYearsTo}
              getLabel={(val) => String(val)}
              accent="blue"
            />
            <CustomSelect
              value={monthTo}
              onChange={setMonthTo}
              options={availableMonthsTo}
              getLabel={(val) => MONTHS[val - 1]}
              accent="purple"
              className="w-24 sm:w-28"
            />

            <button
              onClick={handleLoad}
              disabled={isLoading}
              className={cn(
                "inline-flex h-8 w-[72px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-all duration-200 active:scale-95 outline-none shrink-0 shadow-sm",
                isLoading
                  ? "bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed opacity-70"
                  : "bg-sky-600 hover:bg-sky-700 text-white border-sky-600 shadow-[0_2px_8px_rgba(2,132,199,0.25)]"
              )}
            >
              {isLoading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Load</span>
                </>
              ) : (
                <span>Load</span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* â”€â”€ Scrollable Body â”€â”€ */}
      <div className="flex-1 overflow-y-auto elegant-scrollbar px-6 py-4 flex flex-col gap-6">
        {/* â”€â”€ Stats Bar â”€â”€ */}
        {/* ── Theme 09 Sapphire Platinum Sovereign KPI Cards Grid ── */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* Card 1: TOTAL NET PROFIT */}
          <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Net Profit</span>
              <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
                ALL TIME
              </span>
            </div>
            <div className="font-sans text-2xl sm:text-[28px] font-black tracking-tight text-slate-900">
              {runningProfit >= 0 ? `+$${runningProfit.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-$${Math.abs(runningProfit).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </div>
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
              <span className={runningProfit >= 0 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                {runningProfit >= 0 ? "+" : ""}{initialBalance > 0 ? ((runningProfit / initialBalance) * 100).toFixed(1) : "0.0"}%
              </span>
              <span>dari deposit awal ${initialBalance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>

          {/* Card 2: WIN RATE */}
          <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Win Rate</span>
              <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
                {tradeStats.total} TRADES
              </span>
            </div>
            <div className="font-sans text-2xl sm:text-[28px] font-black tracking-tight text-slate-900">
              {winRate}%
            </div>
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
              <span className="text-emerald-600 font-bold">{tradeStats.wins} Win</span>
              <span>•</span>
              <span className="text-rose-600 font-bold">{tradeStats.losses} Loss</span>
              <span>•</span>
              <span>Ratio {tradeStats.losses > 0 ? (tradeStats.wins / tradeStats.losses).toFixed(2) : tradeStats.wins > 0 ? tradeStats.wins.toFixed(1) : "0.00"}x</span>
            </div>
          </div>

          {/* Card 3: PLAYBACK */}
          <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Playback</span>
              <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
                {replayData?.meta.timeframe || "M15"} TF
              </span>
            </div>
            <div className="font-sans text-2xl sm:text-[28px] font-black tracking-tight text-slate-900 flex items-baseline gap-1.5">
              <span>{currentIndex.toLocaleString()}</span>
              <span className="text-sm font-semibold text-slate-400">/ {totalCandles.toLocaleString()}</span>
              <span className="text-xs font-bold text-sky-600 ml-auto">({progress}%)</span>
            </div>
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
              {currentCandle ? (
                <span>Candle: <strong className="text-slate-700 font-semibold">{new Date(currentCandle.time * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC</strong></span>
              ) : (
                <span>{replayData ? `${replayData.meta.date_from} s/d ${replayData.meta.date_to}` : "Awaiting dataset"}</span>
              )}
            </div>
          </div>

          {/* Card 4: ACCOUNT VALUE */}
          <div className="relative flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] hover:shadow-[0_20px_45px_-15px_rgba(37,99,235,0.18)] hover:-translate-y-0.5 transition-all duration-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Account Value</span>
              <span className="font-mono text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700 shadow-sm uppercase tracking-wider">
                REALTIME
              </span>
            </div>
            <div className={cn("font-sans text-2xl sm:text-[28px] font-black tracking-tight", currentEquity >= initialBalance ? "text-slate-900" : "text-rose-600")}>
              ${currentEquity.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5 truncate">
              <span>Modal: <strong className="text-slate-700 font-semibold">${initialBalance.toFixed(2)}</strong></span>
              <span>•</span>
              <span className={runningProfit >= 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
                Net: {runningProfit >= 0 ? "+" : ""}${runningProfit.toFixed(2)}
              </span>
            </div>
          </div>

        </section>

        {/* â”€â”€ Error â”€â”€ */}
        {loadError && (
          <div className="px-4 py-3 rounded bg-red-900/30 border border-red-500/30 text-red-400 text-sm">
            {loadError}
          </div>
        )}

        {/* â”€â”€ Empty state â”€â”€ */}
        {!replayData && !loadError && (
          <div
            className="flex items-center justify-center flex-col gap-3 text-[var(--text-secondary,#94a3b8)] flex-shrink-0"
            style={{ height: "790px" }}
          >
            <Clapperboard size={44} strokeWidth={1.5} aria-hidden="true" className="opacity-70 mx-auto" />
            <p className="text-sm">Pilih rentang tanggal dan klik <strong>Load</strong> untuk memulai replay.</p>
          </div>
        )}

        {/* â”€â”€ Chart â”€â”€ */}
        <div className="relative px-4 pt-3 pb-0 flex-shrink-0" style={{ height: "790px", display: replayData ? "block" : "none" }}>
          {strategyParams.show_probability_radar && probabilitySnapshot && (
            <TargetRadarHud snapshot={probabilitySnapshot} />
          )}
          {positionManagementMode === "liquidity" && liquiditySnapshot && (
            <div className="pointer-events-auto absolute left-7 top-6 z-20 w-[330px]">
              <LiquidityEngineHud snapshot={liquiditySnapshot} />
            </div>
          )}

          {!isAutoFollowEnabled && (
            <button
              type="button"
              onClick={() => {
                isAutoFollowEnabledRef.current = true;
                setIsAutoFollowEnabled(true);
                if (chartRef.current) {
                  followReplayPlayhead(chartRef.current, true);
                }
              }}
              className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full border border-amber-400/80 bg-slate-950/90 px-4 py-1.5 font-mono text-xs font-bold text-amber-300 backdrop-blur-xl hover:bg-slate-900 cursor-pointer shadow-[0_10px_30px_rgba(0,0,0,0.7)] animate-pulse transition-all select-none"
              title="Klik untuk mengunci kembali tampilan grafik ke candle replay aktif (Auto-Follow)"
            >
              <Unlock size={13} className="text-amber-400" />
              <span>Tampilan Digeser • Klik Kunci ke Playhead</span>
            </button>
          )}
          {/* Floating Tooltip/Legend */}
          {hoveredInfo && (
            <div className="absolute top-6 left-8 z-10 bg-white/95 border border-blue-200/80 rounded px-3 py-1.5 text-[10px] font-mono flex items-center gap-3 text-slate-600 backdrop-blur-md pointer-events-none shadow-xl">
              {hoveredInfo.time && (
                <span className="text-slate-500 mr-1">{hoveredInfo.time}</span>
              )}
              {hoveredInfo.open !== null && (
                <span className="flex items-center gap-0.5">
                  <span className="text-slate-500">O</span>
                  <span className={hoveredInfo.close! >= hoveredInfo.open! ? "text-green-400" : "text-red-400"}>
                    {hoveredInfo.open.toFixed(2)}
              </span>
                </span>
              )}
              {hoveredInfo.high !== null && (
                <span className="flex items-center gap-0.5">
                  <span className="text-slate-500">H</span>
                  <span className="text-slate-800">{hoveredInfo.high.toFixed(2)}</span>
                </span>
              )}
              {hoveredInfo.low !== null && (
                <span className="flex items-center gap-0.5">
                  <span className="text-slate-500">L</span>
                  <span className="text-slate-800">{hoveredInfo.low.toFixed(2)}</span>
                </span>
              )}
              {hoveredInfo.close !== null && (
                <span className="flex items-center gap-0.5">
                  <span className="text-slate-500">C</span>
                  <span className={hoveredInfo.close! >= hoveredInfo.open! ? "text-green-400" : "text-red-400"}>
                    {hoveredInfo.close.toFixed(2)}
                  </span>
                </span>
              )}
              {hoveredInfo.hoveredPrice !== null && (
                <span className="border-l border-blue-200 pl-3 flex items-center gap-1">
                  <span className="text-cyan-400">PRICE</span>
                  <span className="text-cyan-300 font-bold">{hoveredInfo.hoveredPrice.toFixed(2)}</span>
                </span>
              )}
            </div>
          )}

          {/* â”€â”€ TradingView-style Ultra Premium Draggable Long/Short Toolbar â”€â”€ */}
          <div
            style={{ left: toolbarPos.x, top: toolbarPos.y }}
            className="absolute z-20 flex items-center gap-1.5 rounded-xl border border-blue-300/75 bg-white/85 px-2 py-1.5 backdrop-blur-2xl shadow-[0_12px_40px_rgba(0,0,0,0.7)] select-none transition-shadow hover:shadow-[0_16px_50px_rgba(0,0,0,0.85)] border-blue-300/65 hover:border-cyan-500/40 animate-in fade-in"
          >
            {/* Drag Grip Handle */}
            <div
              onMouseDown={handleToolbarMouseDown}
              title="Klik & tahan untuk memindahkan toolbar"
              className="flex items-center justify-center p-1 text-slate-500 hover:text-cyan-400 cursor-grab active:cursor-grabbing rounded hover:bg-[#BFDBFE]/70 transition-colors"
            >
              <GripVertical size={14} />
            </div>

            {/* Long Tool Button */}
            <button
              type="button"
              id="btn-long-tool"
              onClick={() => {
                setPlannerTool((prev) => (prev === "long" ? "none" : "long"));
                if (isCutMode) setIsCutMode(false);
              }}
              title="Long Position Tool (Klik pada chart untuk meletakkan posisi Buy)"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer",
                plannerTool === "long"
                  ? "bg-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.5)] border border-emerald-400"
                  : "text-emerald-400 hover:bg-emerald-500/15 border border-emerald-500/25 bg-emerald-500/5 hover:border-emerald-500/40"
              )}
            >
              <TrendingUp size={14} className={plannerTool === "long" ? "text-slate-950 stroke-[2.5]" : "text-emerald-400"} />
              <span>Long</span>
            </button>

            {/* Short Tool Button */}
            <button
              type="button"
              id="btn-short-tool"
              onClick={() => {
                setPlannerTool((prev) => (prev === "short" ? "none" : "short"));
                if (isCutMode) setIsCutMode(false);
              }}
              title="Short Position Tool (Klik pada chart untuk meletakkan posisi Sell)"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer",
                plannerTool === "short"
                  ? "bg-rose-500 text-slate-950 shadow-[0_0_16px_rgba(244,63,94,0.5)] border border-rose-400"
                  : "text-rose-400 hover:bg-rose-500/15 border border-rose-500/25 bg-rose-500/5 hover:border-rose-500/40"
              )}
            >
              <TrendingDown size={14} className={plannerTool === "short" ? "text-slate-950 stroke-[2.5]" : "text-rose-400"} />
              <span>Short</span>
            </button>

            {/* Jump to Bar (TradingView Bar Replay ) */}
            <button
              type="button"
              id="btn-cut-tool"
              onClick={() => {
                setIsCutMode((prev) => !prev);
                if (plannerTool !== "none") setPlannerTool("none");
              }}
              title="Jump to Bar (TradingView ) - Klik candle di chart untuk memotong & melompat ke waktu tersebut"
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer",
                isCutMode
                  ? "bg-amber-500 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.6)] border border-amber-400 animate-pulse"
                  : "text-amber-400 hover:bg-amber-500/15 border border-amber-500/25 bg-amber-500/5 hover:border-amber-500/40"
              )}
            >
              <Scissors size={14} className={isCutMode ? "text-slate-950 stroke-[2.5]" : "text-amber-400"} />
              <span>Jump Bar</span>
            </button>

            {/* Divider */}
            <div className="h-4 w-px bg-slate-700/60" />

            {/* Target RR Selector */}
            <div className="flex items-center gap-1 text-[11px] font-mono text-slate-600">
              <span className="text-[10px] text-slate-500 uppercase font-semibold">RR</span>
              {[1.0, 1.5, 2.0, 3.0].map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => {
                    setSelectedRrRatio(ratio);
                    if (activePlanner) {
                      const slDist = Math.abs(activePlanner.entryPrice - activePlanner.slPrice);
                      const newTpPrice =
                        activePlanner.type === "long"
                          ? activePlanner.entryPrice + slDist * ratio
                          : activePlanner.entryPrice - slDist * ratio;
                      setActivePlanner((prev) =>
                        prev ? { ...prev, riskRewardRatio: ratio, tpPrice: newTpPrice } : null
                      );
                    }
                  }}
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-bold transition-all cursor-pointer",
                    selectedRrRatio === ratio
                      ? "bg-cyan-400 text-slate-950 shadow-[0_0_10px_rgba(6,182,212,0.4)]"
                      : "text-slate-500 hover:bg-[#BFDBFE] hover:text-slate-800 border border-transparent hover:border-blue-300"
                  )}
                >
                  1:{ratio}
                </button>
              ))}
            </div>

            {/* Clear Button */}
            {(activePlanner || plannerTool !== "none") && (
              <>
                <div className="h-4 w-px bg-slate-700/60" />
                <button
                  type="button"
                  id="btn-clear-planner"
                  onClick={() => {
                    setActivePlanner(null);
                    setPlannerTool("none");
                  }}
                  title="Hapus Position Tool"
                  className="flex items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 transition-all cursor-pointer hover:border hover:border-rose-500/30"
                >
                  <X size={14} />
                </button>
              </>
            )}
          </div>

          {/* â”€â”€ Position Planner Adaptive & Customizable Control HUD Card â”€â”€ */}
          {activePlanner && (
            <div
              style={{ left: hudCardPos.x, top: hudCardPos.y }}
              className="absolute z-20 w-[380px] rounded-2xl border border-blue-300/75 bg-gradient-to-b from-slate-900/95 via-slate-950/90 to-slate-900/95 p-4 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.1)] font-mono text-xs text-slate-800 select-none hover:border-cyan-500/40 transition-all"
            >
              {/* Header: Grip Handle, Type Toggle, Snap Structure, Minimize, Close */}
              <div className="flex items-center justify-between border-b border-blue-200/80 pb-2.5">
                <div className="flex items-center gap-2">
                  <div
                    onMouseDown={handleHudMouseDown}
                    title="Klik & tahan untuk memindahkan kartu"
                    className="flex items-center justify-center p-1 text-slate-500 hover:text-cyan-400 cursor-grab active:cursor-grabbing rounded hover:bg-[#BFDBFE]/70 transition-colors"
                  >
                    <GripVertical size={14} />
                  </div>

                  <button
                    type="button"
                    onClick={togglePlannerType}
                    title="Klik untuk ubah arah Long â†” Short"
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition-all cursor-pointer",
                      activePlanner.type === "long"
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                        : "bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 shadow-[0_0_12px_rgba(244,63,94,0.15)]"
                    )}
                  >
                    {activePlanner.type === "long" ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                    <span>{activePlanner.type === "long" ? "Long" : "Short"}</span>
                    <span className="text-[9px] opacity-60">â‡„</span>
                  </button>

                  <button
                    type="button"
                    onClick={snapPlannerStructure}
                    title="Snap SL otomatis ke Swing High (Short) / Swing Low (Long)"
                    className="flex items-center gap-1 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 px-2 py-1 text-[10px] font-bold text-fuchsia-300 hover:bg-fuchsia-500/20 hover:border-fuchsia-500/50 transition-all cursor-pointer shadow-[0_0_10px_rgba(217,70,239,0.15)]"
                  >
                    <Target size={12} />
                    <span>Snap HH/LL</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-300 border border-cyan-500/25">
                    RR 1:{activePlanner.riskRewardRatio}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsHudMinimized((prev) => !prev)}
                    className="text-slate-500 hover:text-cyan-300 cursor-pointer p-1 rounded hover:bg-[#BFDBFE] transition-colors"
                    title={isHudMinimized ? "Perbesar Panel" : "Perkecil Panel"}
                  >
                    {isHudMinimized ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePlanner(null)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer p-1 rounded hover:bg-rose-500/20 transition-colors"
                    title="Tutup Planner"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              {isHudMinimized ? (
                <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                  <span className="text-emerald-400">TP: {activePlanner.tpPrice.toFixed(2)}</span>
                  <span className="text-rose-400">SL: {activePlanner.slPrice.toFixed(2)}</span>
                  <span className="text-cyan-300">
                    +$
                    {(
                      Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                      (activePlanner.lotSize || 0.05) *
                      100
                    ).toFixed(2)}
                  </span>
                </div>
              ) : (
                <>

              {/* Entry Price Row */}
              <div className="mt-3 flex items-center justify-between gap-3 bg-[#F0F6FF]/80 rounded-lg p-2 border border-blue-200/80">
                <span className="text-[10px] font-semibold text-slate-500 uppercase">Entry Price</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    data-planner-input="entry"
                    aria-label="Entry Price"
                    value={plannerEntryInput}
                    onChange={(e) => {
                      setPlannerEntryInput(e.target.value);
                      const val = parseFloat(e.target.value.replace(",", "."));
                      if (!isNaN(val) && val > 0) updatePlannerEntry(val);
                    }}
                    onBlur={() => {
                      if (!plannerEntryInput || isNaN(parseFloat(plannerEntryInput.replace(",", ".")))) {
                        setPlannerEntryInput(activePlanner.entryPrice.toFixed(2));
                      } else {
                        const val = parseFloat(plannerEntryInput.replace(",", "."));
                        setPlannerEntryInput(val.toFixed(2));
                        updatePlannerEntry(val);
                      }
                    }}
                    className="h-6 w-24 rounded border border-blue-300 bg-white px-1.5 text-right font-mono text-xs font-bold text-slate-900 outline-none focus:border-cyan-500"
                  />
                  {currentCandle && (
                    <button
                      type="button"
                      onClick={() => updatePlannerEntry(currentCandle.close)}
                      title="Set Entry ke harga candle replay saat ini"
                      className="rounded border border-blue-300 bg-[#BFDBFE] px-1.5 py-0.5 text-[9px] font-bold text-cyan-400 hover:bg-slate-700 cursor-pointer"
                    >
                      <MapPin size={9} className="inline mr-0.5 -mt-px" aria-hidden="true" />Candle
                    </button>
                  )}
                </div>
              </div>

              {/* Target (TP) Section */}
              <div className="mt-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/25 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-emerald-400">Target (Take Profit)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustPlannerTPDistance(-10)}
                      title="Kurangi TP $10"
                      className="rounded bg-emerald-900/40 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 hover:bg-emerald-800/50 cursor-pointer"
                    >
                      -$10
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustPlannerTPDistance(10)}
                      title="Tambah TP $10"
                      className="rounded bg-emerald-900/40 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 hover:bg-emerald-800/50 cursor-pointer"
                    >
                      +$10
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-planner-input="tp"
                      aria-label="TP Price"
                      value={plannerTpInput}
                      onChange={(e) => {
                        setPlannerTpInput(e.target.value);
                        const val = parseFloat(e.target.value.replace(",", "."));
                        if (!isNaN(val) && val > 0) updatePlannerTPPrice(val);
                      }}
                      onBlur={() => {
                        if (!plannerTpInput || isNaN(parseFloat(plannerTpInput.replace(",", ".")))) {
                          setPlannerTpInput(activePlanner.tpPrice.toFixed(2));
                        } else {
                          const val = parseFloat(plannerTpInput.replace(",", "."));
                          setPlannerTpInput(val.toFixed(2));
                          updatePlannerTPPrice(val);
                        }
                      }}
                      className="h-6 w-24 rounded border border-emerald-500/40 bg-white px-1.5 text-left font-mono text-xs font-bold text-emerald-300 outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="text-right text-[10px] text-emerald-400/90 font-medium">
                    +{(Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) * 10).toFixed(1)} Pips (
                    +{(Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) * 100).toFixed(0)} pts)
                  </div>
                </div>

                {/* RR Quick Pills */}
                <div className="mt-2 flex items-center gap-1">
                  <span className="text-[9px] text-slate-500 font-semibold mr-1">R:R</span>
                  {[1.0, 1.5, 2.0, 2.5, 3.0, 4.0].map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => {
                        const slDist = Math.abs(activePlanner.entryPrice - activePlanner.slPrice);
                        const newTP =
                          activePlanner.type === "long"
                            ? activePlanner.entryPrice + slDist * ratio
                            : activePlanner.entryPrice - slDist * ratio;
                        setActivePlanner((prev) =>
                          prev ? { ...prev, riskRewardRatio: ratio, tpPrice: newTP } : null
                        );
                      }}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold transition-all cursor-pointer",
                        Math.abs(activePlanner.riskRewardRatio - ratio) < 0.05
                          ? "bg-emerald-400 text-slate-950 shadow-sm"
                          : "bg-white/85 text-slate-500 hover:bg-emerald-500/20 hover:text-emerald-300"
                      )}
                    >
                      1:{ratio}
                    </button>
                  ))}
                </div>

                <div className="mt-1.5 text-[10px] font-bold text-emerald-300">
                  Est. Profit: +$
                  {(
                    Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                    (activePlanner.lotSize || 0.05) *
                    100
                  ).toFixed(2)}{" "}
                  <span className="text-emerald-500/70 font-normal">
                    (+
                    {(
                      ((Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100) /
                        (strategyParams.initial_balance || 1000)) *
                      100
                    ).toFixed(1)}
                    % modal)
                  </span>
                </div>
              </div>

              {/* Stop Loss (SL) Section */}
              <div className="mt-2.5 rounded-lg bg-rose-950/20 border border-rose-500/25 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-rose-400">Stop Loss (SL)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustPlannerSLDistance(-5)}
                      title="Rapatkan SL $5"
                      className="rounded bg-rose-900/40 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 hover:bg-rose-800/50 cursor-pointer"
                    >
                      -$5
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustPlannerSLDistance(5)}
                      title="Lebarkan SL $5"
                      className="rounded bg-rose-900/40 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 hover:bg-rose-800/50 cursor-pointer"
                    >
                      +$5
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustPlannerSLDistance(10)}
                      title="Lebarkan SL $10"
                      className="rounded bg-rose-900/40 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 hover:bg-rose-800/50 cursor-pointer"
                    >
                      +$10
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-planner-input="sl"
                      aria-label="SL Price"
                      value={plannerSlInput}
                      onChange={(e) => {
                        setPlannerSlInput(e.target.value);
                        const val = parseFloat(e.target.value.replace(",", "."));
                        if (!isNaN(val) && val > 0) updatePlannerSLPrice(val);
                      }}
                      onBlur={() => {
                        if (!plannerSlInput || isNaN(parseFloat(plannerSlInput.replace(",", ".")))) {
                          setPlannerSlInput(activePlanner.slPrice.toFixed(2));
                        } else {
                          const val = parseFloat(plannerSlInput.replace(",", "."));
                          setPlannerSlInput(val.toFixed(2));
                          updatePlannerSLPrice(val);
                        }
                      }}
                      className="h-6 w-24 rounded border border-rose-500/40 bg-white px-1.5 text-left font-mono text-xs font-bold text-rose-300 outline-none focus:border-rose-400"
                    />
                  </div>
                  <div className="text-right text-[10px] text-rose-400/90 font-medium">
                    -{(Math.abs(activePlanner.entryPrice - activePlanner.slPrice) * 10).toFixed(1)} Pips (
                    -{(Math.abs(activePlanner.entryPrice - activePlanner.slPrice) * 100).toFixed(0)} pts)
                  </div>
                </div>

                <div className="mt-1.5 text-[10px] font-bold text-rose-300">
                  Risk Loss: -$
                  {(
                    Math.abs(activePlanner.entryPrice - activePlanner.slPrice) *
                    (activePlanner.lotSize || 0.05) *
                    100
                  ).toFixed(2)}{" "}
                  <span className="text-rose-500/70 font-normal">
                    (-
                    {(
                      ((Math.abs(activePlanner.entryPrice - activePlanner.slPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100) /
                        (strategyParams.initial_balance || 1000)) *
                      100
                    ).toFixed(1)}
                    % modal)
                  </span>
                </div>
              </div>

              {/* Lot & Risk Management Footer */}
              <div className="mt-3 border-t border-blue-200/80 pt-2.5">
                <div className="flex items-center justify-between text-[10px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-semibold">Mode:</span>
                    <button
                      type="button"
                      onClick={() => setActivePlanner((prev) => (prev ? { ...prev, isAutoRisk: false } : null))}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold transition-all cursor-pointer",
                        !activePlanner.isAutoRisk
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "text-slate-500 hover:text-slate-600"
                      )}
                    >
                      Fixed Lot
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePlannerRiskAmount(activePlanner.riskAmountUsd || 100)}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold transition-all cursor-pointer",
                        activePlanner.isAutoRisk
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "text-slate-500 hover:text-slate-600"
                      )}
                    >
                      Auto Risk ($)
                    </button>
                  </div>

                  {!activePlanner.isAutoRisk ? (
                    <div className="flex items-center gap-1">
                      <span className="text-slate-500">Lot:</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        data-planner-input="lot"
                        aria-label="Planner Lot Size"
                        value={plannerLotInput}
                        onChange={(e) => {
                          setPlannerLotInput(e.target.value);
                          const val = parseFloat(e.target.value.replace(",", "."));
                          if (!isNaN(val) && val > 0) updatePlannerLot(val);
                        }}
                        onBlur={() => {
                          if (!plannerLotInput || isNaN(parseFloat(plannerLotInput.replace(",", ".")))) {
                            setPlannerLotInput(activePlanner.lotSize.toFixed(2));
                          } else {
                            const val = parseFloat(plannerLotInput.replace(",", "."));
                            setPlannerLotInput(val.toFixed(2));
                            updatePlannerLot(val);
                          }
                        }}
                        className="h-5 w-14 rounded border border-blue-300 bg-[#DBEAFE] px-1 text-center font-mono text-[10px] font-bold text-cyan-300 outline-none focus:border-cyan-500"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="text-slate-500">Risk $:</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        data-planner-input="risk"
                        aria-label="Planner Risk USD"
                        value={plannerRiskInput}
                        onChange={(e) => {
                          setPlannerRiskInput(e.target.value);
                          const val = Number(e.target.value.replace(/\D/g, ""));
                          if (Number.isFinite(val) && val > 0) updatePlannerRiskAmount(val);
                        }}
                        onBlur={() => {
                          if (!plannerRiskInput || isNaN(Number(plannerRiskInput.replace(/\D/g, "")))) {
                            setPlannerRiskInput(String(activePlanner.riskAmountUsd || 100));
                          } else {
                            const val = Math.max(1, Number(plannerRiskInput.replace(/\D/g, "")));
                            setPlannerRiskInput(String(val));
                            updatePlannerRiskAmount(val);
                          }
                        }}
                        className="h-5 w-14 rounded border border-cyan-500/50 bg-[#DBEAFE] px-1 text-center font-mono text-[10px] font-bold text-cyan-300 outline-none focus:border-cyan-400"
                      />
                      <span className="text-[9px] text-cyan-400 font-bold">({activePlanner.lotSize.toFixed(2)}L)</span>
                    </div>
                  )}
                </div>
              </div>
                </>
              )}
            </div>
          )}

          {/* Top Center Non-Obstructive Live HUD Indicator */}
          {(dragMode !== "none" || hoveredDragTarget !== "none") && activePlanner && (
            <div
              className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-white/95 px-4 py-1.5 font-mono text-xs font-bold shadow-[0_8px_30px_rgba(0,0,0,0.6)] border border-blue-300/80 backdrop-blur-md transition-all select-none animate-in fade-in zoom-in-95"
            >
              {dragMode === "tp" || hoveredDragTarget === "tp" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-emerald-400">
                    <Target size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Target TP:</span>
                    <span className="text-white font-bold">{activePlanner.tpPrice.toFixed(2)}</span>
                    <span className="text-emerald-400/80 font-normal text-[11px]">
                      (+{(Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) * 10).toFixed(1)} pips)
                    </span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-emerald-300">
                      Est. Profit: +$
                      {(
                        Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100
                      ).toFixed(2)}
                    </span>
                    <span className="text-cyan-300">RR 1:{activePlanner.riskRewardRatio}</span>
                    <span className="text-slate-500">({activePlanner.lotSize.toFixed(2)} Lot)</span>
                  </div>
                </div>
              ) : dragMode === "sl" || hoveredDragTarget === "sl" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-rose-400">
                    <Shield size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Stop Loss:</span>
                    <span className="text-white font-bold">{activePlanner.slPrice.toFixed(2)}</span>
                    <span className="text-rose-400/80 font-normal text-[11px]">
                      (-{(Math.abs(activePlanner.entryPrice - activePlanner.slPrice) * 10).toFixed(1)} pips)
                    </span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-rose-300">
                      Max Risk: -$
                      {(
                        Math.abs(activePlanner.entryPrice - activePlanner.slPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100
                      ).toFixed(2)}
                    </span>
                    <span className="text-cyan-300">RR 1:{activePlanner.riskRewardRatio}</span>
                    <span className="text-slate-500">({activePlanner.lotSize.toFixed(2)} Lot)</span>
                  </div>
                </div>
              ) : dragMode === "width" || hoveredDragTarget === "width" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-violet-400">
                    <Clock3 size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Lebar Waktu:</span>
                    <span className="text-white font-bold">{activePlanner.durationBars || 15} Candle M15</span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="text-[11px] text-slate-600 font-normal">
                    Durasi: {Math.floor(((activePlanner.durationBars || 15) * 15) / 60) > 0 ? `${Math.floor(((activePlanner.durationBars || 15) * 15) / 60)} Jam ` : ""}
                    {((activePlanner.durationBars || 15) * 15) % 60} Menit (Tarik ↔ untuk perlebar)
                  </div>
                </div>
              ) : dragMode === "move" || hoveredDragTarget === "move" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-cyan-400">
                    <Move size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Pindah Posisi Bebas:</span>
                    <span className="text-white font-bold">${activePlanner.entryPrice.toFixed(2)}</span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="text-[11px] text-slate-600 font-normal">
                    Tarik bebas ke Atas/Bawah (Harga) & Kiri/Kanan (Waktu Candle)
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-cyan-400">
                  <span className="text-xs"><MapPin size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" />Entry Level:</span>
                  <span className="text-white font-bold">{activePlanner.entryPrice.toFixed(2)}</span>
                </div>
              )}
            </div>
          )}

          {/* ── TradingView-Style Jump / Cut Line Overlay (✂️ Bar Replay) ── */}
          {isCutMode && cutHoverInfo && (
            <div className="pointer-events-none absolute inset-x-4 top-3 bottom-0 z-30 overflow-hidden select-none">
              {/* Vertical Cut Dotted Line */}
              <div
                className="absolute top-0 bottom-0 w-0 border-l-2 border-dashed border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.7)]"
                style={{ left: `${cutHoverInfo.x}px` }}
              >
                {/* Top Floating Badge with Scissors Icon & Timestamp */}
                <div className="absolute top-4 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 border border-amber-400 text-amber-300 text-xs font-mono font-bold shadow-[0_8px_30px_rgba(0,0,0,0.8)] backdrop-blur-md whitespace-nowrap animate-bounce">
                  <Scissors size={13} className="text-amber-400" />
                  <span>Potong Replay ke: {cutHoverInfo.formattedTime}</span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    (Bar #{cutHoverInfo.index + 1})
                  </span>
                </div>

                {/* Bottom Instruction Pill */}
                <div className="absolute bottom-6 -translate-x-1/2 px-3 py-1 rounded-md bg-amber-950/90 border border-amber-500/80 text-[11px] text-amber-200 font-sans font-semibold shadow-lg whitespace-nowrap">
                  <Scissors size={11} className="inline mr-1 -mt-px" aria-hidden="true" />Klik untuk memotong replay ke titik ini (Esc untuk batal)
                </div>
              </div>
            </div>
          )}

          <div
            ref={chartContainerRef}
            onMouseDown={handleChartMouseDown}
            onMouseMove={handleChartMouseMove}
            onMouseUp={handleChartMouseUp}
            onMouseLeave={handleChartMouseLeave}
            className={cn(
              "w-full h-full rounded-lg overflow-hidden transition-all",
              isCutMode
                ? "cursor-crosshair"
                : dragMode === "move" || hoveredDragTarget === "move"
                ? "cursor-move select-none"
                : dragMode === "width" || hoveredDragTarget === "width"
                ? "cursor-ew-resize select-none"
                : dragMode !== "none" || hoveredDragTarget !== "none"
                ? "cursor-ns-resize select-none"
                : plannerTool !== "none"
                ? "cursor-crosshair"
                : "cursor-default"
            )}
            style={{ background: "rgba(224,237,255,0.6)" }}
          />
        </div>



        {/* ── Active Positions Panel ── */}
        {replayData && (
          <div className="glass-card flex-shrink-0">
            <button
              type="button"
              onClick={() => setIsPositionsPanelOpen((open) => !open)}
              aria-expanded={isPositionsPanelOpen}
              aria-controls="replay-positions-panel"
              className="flex w-full cursor-pointer items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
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
                <span className="flex items-center gap-1.5 rounded border border-blue-200 bg-[#F0F6FF]/60 px-2 py-1 text-[10px] font-semibold text-slate-500">
                  {isPositionsPanelOpen ? "Tutup Panel" : "Buka Panel"}
                  <ChevronDown
                    className={cn("h-3 w-3 transition-transform duration-200", isPositionsPanelOpen && "rotate-180")}
                    aria-hidden="true"
                  />
                </span>
              </span>
            </button>

            {isPositionsPanelOpen && (
              <div id="replay-positions-panel" className="mt-4 border-t border-blue-200/70 pt-4">

            {/* ── LLM Trade Setup Recommendation Panel ── */}
            {(useLLMSetup || decisionEngine === "llm" || llmLoading || decisionLoading || llmRecommendation) && (
              <div className="mb-4 rounded-xl border border-purple-200 bg-purple-50/70 p-4 shadow-sm backdrop-blur-md">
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
                                      {continuationTrend.status.replaceAll("_", " ")}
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

        {/* â”€â”€ Monthly Summary Section (100% Identical to trades.tsx) â”€â”€ */}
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
              <div className="flex bg-sky-100/40 p-1 rounded-lg border border-sky-200/80 backdrop-blur-md shadow-sm gap-1">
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
                      <td className={`px-4 py-3.5 whitespace-nowrap font-mono font-semibold ${((month.net_profit ?? 0) / 1000 * 100) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                        {((month.net_profit ?? 0) / 1000 * 100).toFixed(2)}%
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
                const totalWins   = filtered.reduce((s, m) => s + Math.round(((m.win_rate ?? 0) / 100) * (m.executed_trades ?? m.trades ?? 0)), 0);
                const avgWinRate  = totalTrades > 0 ? (totalWins / totalTrades) * 100 : 0;
                const initialBal  = strategyParams.initial_balance ?? 1000;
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
      </div>



      {/* Progress popup for Loading Replay Data - Sovereign Platinum Glassmorphism */}
      {loadProgress.visible && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-md animate-in fade-in duration-200">
          <style>{`
            @keyframes spinRing1 {
              0% { transform: rotateZ(0deg); }
              100% { transform: rotateZ(360deg); }
            }
            @keyframes spinRing2 {
              0% { transform: rotateZ(0deg) rotateX(30deg); }
              100% { transform: rotateZ(360deg) rotateX(30deg); }
            }
            @keyframes spinRing3 {
              0% { transform: rotateZ(0deg); }
              100% { transform: rotateZ(360deg); }
            }
            @keyframes pulseCoreDot {
              0% { transform: scale(0.8); opacity: 0.7; }
              100% { transform: scale(1.25); opacity: 1; filter: drop-shadow(0 0 10px rgba(2,132,199,0.8)); }
            }
          `}</style>
          
          <div className="relative w-full max-w-sm rounded-3xl border border-blue-200/90 bg-white/95 p-7 shadow-[0_25px_60px_-15px_rgba(37,99,235,0.22),0_10px_30px_rgba(0,0,0,0.06)] backdrop-blur-2xl text-center flex flex-col items-center animate-in zoom-in-95 duration-200 overflow-hidden">
            {/* Top Accent Line */}
            <div className="absolute top-0 left-0 w-full h-[3px] bg-gradient-to-r from-sky-400 via-blue-600 to-indigo-600 shadow-[0_0_12px_rgba(37,99,235,0.5)]" />

            {/* Kinetic 3D Multi-Ring Gyro Stage */}
            <div className="relative w-32 h-32 mb-5 flex items-center justify-center rounded-2xl bg-gradient-to-br from-sky-50/90 via-blue-50/50 to-indigo-50/60 border border-blue-100/80 shadow-inner" style={{ perspective: "800px" }}>
              <div
                className="relative w-24 h-24"
                style={{
                  transformStyle: "preserve-3d",
                  transform: "rotateX(55deg) rotateY(15deg)",
                }}
              >
                {/* Ring 1 - Sapphire Sky */}
                <div
                  className="absolute inset-0 rounded-full border-2 border-transparent border-t-sky-500 border-r-sky-500 shadow-[0_0_12px_rgba(2,132,199,0.5)]"
                  style={{ animation: "spinRing1 1.8s cubic-bezier(0.4, 0, 0.2, 1) infinite" }}
                />
                {/* Ring 2 - Deep Indigo */}
                <div
                  className="absolute inset-2.5 rounded-full border-2 border-transparent border-b-indigo-600 border-l-indigo-600 shadow-[0_0_12px_rgba(79,70,229,0.5)]"
                  style={{ animation: "spinRing2 1.4s cubic-bezier(0.4, 0, 0.2, 1) infinite reverse" }}
                />
                {/* Ring 3 - Vibrant Cyan */}
                <div
                  className="absolute inset-5 rounded-full border-2 border-transparent border-t-cyan-500 border-l-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]"
                  style={{ animation: "spinRing3 2.2s linear infinite" }}
                />
                {/* Center Glowing Core */}
                <div
                  className="absolute top-1/2 left-1/2 w-3.5 h-3.5 -mt-[7px] -ml-[7px] rounded-full bg-gradient-to-tr from-sky-600 to-indigo-600 shadow-[0_0_12px_rgba(2,132,199,0.9),0_0_20px_rgba(56,189,248,0.8)]"
                  style={{ animation: "pulseCoreDot 1s ease-in-out infinite alternate" }}
                />
              </div>
            </div>

            {/* Title & Status */}
            <div className="text-xs font-extrabold uppercase tracking-widest text-sky-700 mb-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-ping inline-block" />
              <span>Memuat Dataset Replay</span>
            </div>

            {/* Percentage Display */}
            <div className="text-4xl font-black font-mono tracking-tight text-slate-900 mb-1.5">
              {loadProgress.percent}%
            </div>

            {/* Step Label */}
            <div className="text-xs text-slate-600 font-semibold max-w-[280px] truncate mb-4">
              {loadProgress.step || "Memproses dataset..."}
            </div>

            {/* Progress Bar Container */}
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-blue-200/80 p-0.5 shadow-inner">
              <div
                className="h-full bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 rounded-full transition-all duration-150 shadow-[0_0_10px_rgba(37,99,235,0.4)]"
                style={{ width: `${loadProgress.percent}%` }}
              />
            </div>
          </div>
        </div>
      )}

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
                            .sort((a, b) => (a.entry_time || "").localeCompare(b.entry_time || ""))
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
    </div>
  );
}
