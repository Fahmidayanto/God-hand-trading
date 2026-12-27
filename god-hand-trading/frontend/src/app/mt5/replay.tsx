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
import { Play, Pause, SkipForward, Square, Loader2, Calendar, X, Rewind, Target, Download, Scissors, Clapperboard, Move, Brain, Check, Scale, ArrowRight, Unlock, Database, ChevronDown } from "lucide-react";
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
import {
  BASE_URL,
  DEFAULT_LIQUIDITY_TARGET_TOGGLES,
  INITIAL_BALANCE,
  MONTHS,
  SPEED_MAP,
  TIMEFRAME_SECONDS,
  formatMT5Time,
  liquidityTradeKey,
} from "./replay/constants";
import type { LiquidityTargetToggles, PositionPlanner } from "./replay/types";
export type { PositionPlanner } from "./replay/types";
import {
  CustomSelect,
  EntryToggle,
  SlideOnOffToggle,
  StrategyTooltip,
  StructureSchemaMap,
} from "./replay/components/ReplayPrimitives";
import { ReplayLoadingModal } from "./replay/components/ReplayLoadingModal";
import {
  MonthlySummarySection,
  TransactionDetailModal,
} from "./replay/components/MonthlySummarySection";
import { PositionPlannerOverlay } from "./replay/components/PositionPlannerOverlay";
import { LlmAndActivePanel } from "./replay/components/LlmAndActivePanel";
import { StrategySettingsPanel } from "./replay/components/StrategySettingsPanel";
import {
  calculateSupplyDemandZones,
  calculateLiquidityPools,
  calculateDailyLiquidityLevels,
  calculateWeeklyLiquidityLevels,
  calculateSessionLiquidityLevels,
} from "./replay/engine/smcZones";
import {
  computeStructureLinesForPlayhead,
  getSimpleMovingAverage,
  getLastAcceptedHH,
  getLastAcceptedLL,
} from "./replay/engine/structureLines";
import { processTradesForPlayhead } from "./replay/engine/playheadTrades";
import {
  createFairValueGapCache,
  getCachedFairValueGaps,
  preserveUnchangedClosedPositions,
} from "./replay/engine/hotPathCache";
import {
  computePlaybackFrameStep,
  getPlaybackSpeedConfig,
} from "./replay/engine/playbackScheduler";
export {
  calculateSupplyDemandZones,
  calculateLiquidityPools,
  calculateDailyLiquidityLevels,
  calculateWeeklyLiquidityLevels,
  calculateSessionLiquidityLevels,
} from "./replay/engine/smcZones";
export { computeStructureLinesForPlayhead } from "./replay/engine/structureLines";

// â”€â”€ API helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const RUST_REPLAY_BASE_URL = "http://127.0.0.1:8090/api/v1";

async function fetchReplayData(
  yearFrom: number, monthFrom: number,
  yearTo: number, monthTo: number,
  timeframe: string,
  symbol: string = "XAUUSD"
): Promise<ReplayData> {
  const qs = `year_from=${yearFrom}&month_from=${monthFrom}&year_to=${yearTo}&month_to=${monthTo}&timeframe=${timeframe}&symbol=${encodeURIComponent(symbol)}`;
  try {
    const rustRes = await fetch(`${RUST_REPLAY_BASE_URL}/trading/replay?${qs}`);
    if (rustRes.ok) return rustRes.json();
  } catch {
    // Fallback to FastAPI backend when rust-replay-server (:8090) is not running.
  }
  const res = await fetch(`${BASE_URL}/trading/replay?${qs}`);
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  return res.json();
}

// â”€â”€ Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const EMPTY_TRADES: ReplayTrade[] = [];
const EMPTY_POSITIONS: any[] = [];
const AVAILABLE_YEARS = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];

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
  const rafIdRef = useRef<number | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const playbackIdxRef = useRef<number>(0);
  const lastSyncedIdxRef = useRef<number>(0);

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

  const legendRef = useRef<HTMLDivElement | null>(null);
  const legendTimeRef = useRef<HTMLSpanElement | null>(null);
  const legendOpenRef = useRef<HTMLSpanElement | null>(null);
  const legendHighRef = useRef<HTMLSpanElement | null>(null);
  const legendLowRef = useRef<HTMLSpanElement | null>(null);
  const legendCloseRef = useRef<HTMLSpanElement | null>(null);
  const legendPriceRef = useRef<HTMLSpanElement | null>(null);
  const legendPriceWrapRef = useRef<HTMLSpanElement | null>(null);
  const legendRafRef = useRef<number | null>(null);
  const pendingLegendRef = useRef<{
    time: string | null;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    hoveredPrice: number | null;
  } | null>(null);

  const scheduleLegendUpdate = useCallback((next: {
    time: string | null;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    hoveredPrice: number | null;
  } | null) => {
    pendingLegendRef.current = next;
    if (legendRafRef.current !== null) return;
    legendRafRef.current = requestAnimationFrame(() => {
      legendRafRef.current = null;
      const box = legendRef.current;
      if (!box) return;
      const info = pendingLegendRef.current;
      if (!info) {
        box.style.display = "none";
        return;
      }
      box.style.display = "flex";
      if (legendTimeRef.current) {
        legendTimeRef.current.textContent = info.time ?? "";
        legendTimeRef.current.style.display = info.time ? "" : "none";
      }
      const isBull = info.close !== null && info.open !== null && info.close >= info.open;
      const ohlcClass = isBull ? "text-green-400" : "text-red-400";
      if (legendOpenRef.current) {
        legendOpenRef.current.textContent = info.open !== null ? info.open.toFixed(2) : "";
        legendOpenRef.current.className = ohlcClass;
        if (legendOpenRef.current.parentElement) {
          legendOpenRef.current.parentElement.style.display = info.open !== null ? "" : "none";
        }
      }
      if (legendHighRef.current) {
        legendHighRef.current.textContent = info.high !== null ? info.high.toFixed(2) : "";
        if (legendHighRef.current.parentElement) {
          legendHighRef.current.parentElement.style.display = info.high !== null ? "" : "none";
        }
      }
      if (legendLowRef.current) {
        legendLowRef.current.textContent = info.low !== null ? info.low.toFixed(2) : "";
        if (legendLowRef.current.parentElement) {
          legendLowRef.current.parentElement.style.display = info.low !== null ? "" : "none";
        }
      }
      if (legendCloseRef.current) {
        legendCloseRef.current.textContent = info.close !== null ? info.close.toFixed(2) : "";
        legendCloseRef.current.className = ohlcClass;
        if (legendCloseRef.current.parentElement) {
          legendCloseRef.current.parentElement.style.display = info.close !== null ? "" : "none";
        }
      }
      if (legendPriceRef.current && legendPriceWrapRef.current) {
        if (info.hoveredPrice !== null) {
          legendPriceRef.current.textContent = info.hoveredPrice.toFixed(2);
          legendPriceWrapRef.current.style.display = "";
        } else {
          legendPriceWrapRef.current.style.display = "none";
        }
      }
    });
  }, []);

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
  useEffect(() => {
    setStrategyParameterSlide(positionManagementMode === "three-brain" ? 1 : 0);
  }, [positionManagementMode]);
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
  const syncPlayheadFullRef = useRef<((idx: number, data: ReplayData) => void) | null>(null);
  const fvgCacheRef = useRef(createFairValueGapCache());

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
  const toolbarPosRef = useRef(toolbarPos);
  toolbarPosRef.current = toolbarPos;

  const handleToolbarMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    isDraggingToolbarRef.current = true;
    toolbarDragOffsetRef.current = {
      x: e.clientX - toolbarPosRef.current.x,
      y: e.clientY - toolbarPosRef.current.y,
    };
    e.stopPropagation();
  }, []);

  const isDraggingHudRef = useRef(false);
  const hudDragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hudCardPosRef = useRef(hudCardPos);
  hudCardPosRef.current = hudCardPos;

  const handleHudMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    isDraggingHudRef.current = true;
    hudDragOffsetRef.current = {
      x: e.clientX - hudCardPosRef.current.x,
      y: e.clientY - hudCardPosRef.current.y,
    };
    e.stopPropagation();
  }, []);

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
  }, []);

  // â”€â”€ Position Planner Interactive Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const updatePlannerEntry = useCallback((newEntry: number) => {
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
  }, []);

  const updatePlannerSLPrice = useCallback((newSL: number) => {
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
  }, []);

  const adjustPlannerSLDistance = useCallback((deltaUsd: number) => {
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
  }, []);

  const updatePlannerTPPrice = useCallback((newTP: number) => {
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
  }, []);

  const adjustPlannerTPDistance = useCallback((deltaUsd: number) => {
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
  }, []);

  const snapPlannerStructure = useCallback(() => {
    setActivePlanner((prev) => {
      const currentReplayData = replayDataRef.current;
      if (!prev || !currentReplayData) return prev;
      const currentStructures = currentReplayData.structures ?? [];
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
  }, []);

  const togglePlannerType = useCallback(() => {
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
  }, []);

  const updatePlannerLot = useCallback((lot: number) => {
    setActivePlanner((prev) => (prev ? { ...prev, lotSize: lot, isAutoRisk: false } : null));
  }, []);

  const updatePlannerRiskAmount = useCallback((riskUsd: number) => {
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
  }, []);

  // â”€â”€ Drag & Drop Position Lines & 2D Free Move on Chart Canvas â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [dragMode, setDragMode] = useState<"none" | "tp" | "sl" | "entry" | "width" | "move">("none");
  const dragModeRef = useRef<"none" | "tp" | "sl" | "entry" | "width" | "move">("none");
  const [hoveredDragTarget, setHoveredDragTarget] = useState<"none" | "tp" | "sl" | "entry" | "width" | "move">("none");
  const hoveredDragTargetRef = useRef<"none" | "tp" | "sl" | "entry" | "width" | "move">("none");
  const [dragMousePos, setDragMousePos] = useState<{ x: number; y: number } | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const pendingDragRef = useRef<{ x: number; y: number } | null>(null);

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
        currentIndexRef.current = newIdx;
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
      pendingDragRef.current = { x: mouseX, y: mouseY };
      if (dragRafRef.current !== null) return;
      dragRafRef.current = requestAnimationFrame(() => {
        dragRafRef.current = null;
        const pending = pendingDragRef.current;
        if (!pending || !activePlannerRef.current || !candleSeriesRef.current) return;
        const { x: mx, y: my } = pending;
        setDragMousePos({ x: mx, y: my });

        if (dragModeRef.current === "width" && dragStartRef.current) {
          const currentStart = dragStartRef.current;
          const tsOptions = chartRef.current?.timeScale().options() as any;
          const barSpacing = tsOptions?.barSpacing || 6;
          const secondsPerBar = activeTimeframe === "W1" || activeTimeframe === "Week" ? 604800 : activeTimeframe === "D1" || activeTimeframe === "Day" ? 86400 : activeTimeframe === "H4" ? 14400 : activeTimeframe === "H1" ? 3600 : activeTimeframe === "M30" ? 1800 : 900;

          const pixelDeltaX = mx - currentStart.mouseX;
          const barsDelta = Math.round(pixelDeltaX / barSpacing);
          const newDurationBars = Math.max(2, currentStart.durationBars + barsDelta);
          const newExitTime = currentStart.entryTime + newDurationBars * secondsPerBar;

          setActivePlanner((prev) => (prev ? { ...prev, exitTime: newExitTime, durationBars: newDurationBars } : null));
          return;
        }

        if (dragModeRef.current === "move" && dragStartRef.current) {
          const price = candleSeriesRef.current.coordinateToPrice(my);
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

          const pixelDeltaX = mx - currentStart.mouseX;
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

        const price = candleSeriesRef.current.coordinateToPrice(my);
        if (price === null) return;

        if (dragModeRef.current === "tp") {
          updatePlannerTPPrice(price);
        } else if (dragModeRef.current === "sl") {
          updatePlannerSLPrice(price);
        }
      });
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

    let nextHover: "none" | "tp" | "sl" | "entry" | "width" | "move" = "none";
    if (exitX !== null && Math.abs(mouseX - exitX) <= 14 && mouseY >= minY - 10 && mouseY <= maxY + 10) {
      nextHover = "width";
    } else if (tpY !== null && Math.abs(mouseY - tpY) <= 14) {
      nextHover = "tp";
    } else if (slY !== null && Math.abs(mouseY - slY) <= 14) {
      nextHover = "sl";
    } else if (minX !== -9999 && maxX !== 9999 && mouseX >= minX - 12 && mouseX <= maxX + 12 && mouseY >= minY - 10 && mouseY <= maxY + 10) {
      nextHover = "move";
    }

    if (nextHover !== hoveredDragTargetRef.current) {
      hoveredDragTargetRef.current = nextHover;
      setHoveredDragTarget(nextHover);
      setDragMousePos(nextHover === "none" ? null : { x: mouseX, y: mouseY });
    }
  };

  const handleChartMouseUp = () => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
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
    if (!replayData) return { executedTrades: EMPTY_TRADES, rejectedTrades: EMPTY_TRADES };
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

      const currentCandle = currentIndex > 0 ? (replayData.candles[currentIndex - 1] || replayData.candles[0]) : replayData.candles[0];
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
    const currentReplayData = replayDataRef.current;
    const curIdx = currentIndexRef.current;
    if (!llmRecommendation || !currentReplayData) return;
    const isTradeable = (llmRecommendation.signal === "BUY" || llmRecommendation.signal === "SELL") && (llmRecommendation.sl_price ?? llmRecommendation.sl ?? 0) > 0;
    if (!isTradeable) return;

    const rec = llmRecommendation;
    const entryTs = curIdx > 0 ? (currentReplayData.candles[curIdx - 1]?.time ?? 0) : (currentReplayData.candles[0]?.time ?? 0);
    const candleClose = curIdx > 0 ? (currentReplayData.candles[curIdx - 1]?.close ?? 0) : (currentReplayData.candles[0]?.close ?? 0);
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
  }, [llmRecommendation]);

  // â”€â”€ LLM Trade Setup: reject or handle HOLD recommendation â”€â”€
  const rejectLLMSetup = useCallback((reason = "Ditolak oleh User") => {
    const currentReplayData = replayDataRef.current;
    const curIdx = currentIndexRef.current;
    if (!llmRecommendation || !currentReplayData) {
      setLlmRecommendation(null);
      return;
    }
    const entryTs = curIdx > 0 ? (currentReplayData.candles[curIdx - 1]?.time ?? 0) : (currentReplayData.candles[0]?.time ?? 0);
    const entryPrice = curIdx > 0 ? (currentReplayData.candles[curIdx - 1]?.close ?? 0) : (currentReplayData.candles[0]?.close ?? 0);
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
  }, [llmRecommendation]);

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
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    isPlayingRef.current = false;
    setIsPlaying(false);
    cancelLLMSetup();
  }, [cancelLLMSetup]);

  const pausePlayback = useCallback(() => {
    stopPlayback();
    const data = replayDataRef.current;
    const idx = playbackIdxRef.current;
    if (data && idx > 0 && idx !== lastSyncedIdxRef.current) {
      syncPlayheadFullRef.current?.(idx - 1, data);
      lastSyncedIdxRef.current = idx;
      currentIndexRef.current = idx;
      setCurrentIndex(idx);
    }
  }, [stopPlayback]);

  const handleStop = useCallback(() => {
    stopPlayback();
    cancelLLMSetup();
    playbackIdxRef.current = 0;
    lastSyncedIdxRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions(EMPTY_POSITIONS);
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
        scheduleLegendUpdate(null);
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

        scheduleLegendUpdate({
          time: timeStr,
          open: candleData.open ?? null,
          high: candleData.high ?? null,
          low: candleData.low ?? null,
          close: candleData.close ?? null,
          hoveredPrice: price ?? null,
        });
      } else {
        scheduleLegendUpdate({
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
    playbackIdxRef.current = 0;
    lastSyncedIdxRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions(EMPTY_POSITIONS);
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
    if (!replayData || replayData.candles.length === 0 || currentIndex === 0) return;
    const activeIdx = Math.max(0, currentIndex - 1);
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
    setTradeStats((prev) =>
      prev.total === processed.tradeStats.total
        && prev.wins === processed.tradeStats.wins
        && prev.losses === processed.tradeStats.losses
        ? prev
        : processed.tradeStats
    );
    setActivePositions((prev) => preserveUnchangedClosedPositions(prev, processed.activePositions));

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
        ? getCachedFairValueGaps(fvgCacheRef.current, replayData.candles, candle.time, timeframe)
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
    playbackIdxRef.current = limit;
    lastSyncedIdxRef.current = limit;
    currentIndexRef.current = limit;
    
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
          ? getCachedFairValueGaps(fvgCacheRef.current, data.candles, lastCandle.time, timeframe)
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
          liquidityLevelsPrimitiveRef.current.setCandleTimes(chartCandles.map(c => c.time));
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
    playbackIdxRef.current = 0;
    lastSyncedIdxRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions(EMPTY_POSITIONS);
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
    if (isPlaying) pausePlayback();

    const effectiveIndex = Math.max(currentIndexRef.current, playbackIdxRef.current);
    const currentData = replayData;
    let targetTime = 0;
    if (currentData && currentData.candles.length > 0) {
      const activeCandle = currentData.candles[Math.max(0, effectiveIndex - 1)];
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
  }, [isPlaying, replayData, allReplayData, setChartDataToIndex, pausePlayback, yearFrom, monthFrom, yearTo, monthTo]);

  const replayMonthlySummary = useMemo(() => {
    if (!replayData || replayData.candles.length === 0) return null;
    const endCandle = replayData.candles[replayData.candles.length - 1];
    const processed = processTradesForPlayhead(
      processedTradesMemo.executedTrades,
      processedTradesMemo.rejectedTrades,
      llmPositions,
      endCandle,
      replayData.candles,
      replayData.structures,
      strategyParams,
      positionManagementMode,
      liquidityManualCloses,
      positionManagementMode === "liquidity" ? liquidityStrategySnapshotRef.current : new Map(),
      threeBrainConfig,
      continuationObserverEnabled,
      exitTargetObserverEnabled,
      useLLMSetup,
      activePlanner,
    );

    const buckets = new Map<string, {
      year: number;
      month_num: number;
      month: string;
      month_label: string;
      trades: number;
      executed_trades: number;
      winning_trades: number;
      losing_trades: number;
      profit: number;
      loss: number;
      net_profit: number;
      win_rate: number;
    }>();
    const tradesByMonth = new Map<string, any[]>();

    for (const pos of processed.activePositions) {
      if (pos.is_rejected) continue;
      const ts = pos.is_closed && pos.exit_time ? pos.exit_time : pos.entry_time;
      if (!ts) continue;
      const d = new Date(ts * 1000);
      const year = d.getUTCFullYear();
      const monthNum = d.getUTCMonth() + 1;
      const key = `${year}-${monthNum}`;
      const monthName = MONTHS[monthNum - 1] ?? `M${monthNum}`;
      const monthLabel = `${monthName.slice(0, 3)} ${year}`;

      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          year,
          month_num: monthNum,
          month: monthName,
          month_label: monthLabel,
          trades: 0,
          executed_trades: 0,
          winning_trades: 0,
          losing_trades: 0,
          profit: 0,
          loss: 0,
          net_profit: 0,
          win_rate: 0,
        };
        buckets.set(key, bucket);
      }

      const pnl = Number(pos.pnl ?? 0);
      bucket.trades += 1;
      bucket.executed_trades += 1;
      if (pnl > 0) {
        bucket.winning_trades += 1;
        bucket.profit += pnl;
      } else if (pnl < 0) {
        bucket.losing_trades += 1;
        bucket.loss += pnl;
      }
      bucket.net_profit += pnl;

      const list = tradesByMonth.get(key) ?? [];
      list.push({
        ticket: pos.ticket,
        type: String(pos.type ?? "").toUpperCase(),
        lot_size: pos.lot_size ?? 0,
        entry_price: pos.entry_price ?? 0,
        sl: pos.sl ?? null,
        tp: pos.tp ?? null,
        exit_price: pos.exit_price ?? pos.current_price ?? 0,
        net_profit: pnl,
        entry_time: formatMT5Time(pos.entry_time),
        exit_time: formatMT5Time(pos.exit_time ?? endCandle.time),
        is_replay_simulated: true,
      });
      tradesByMonth.set(key, list);
    }

    const rows = Array.from(buckets.values())
      .map((b) => ({
        ...b,
        profit: Number(b.profit.toFixed(2)),
        loss: Number(b.loss.toFixed(2)),
        net_profit: Number(b.net_profit.toFixed(2)),
        win_rate: b.executed_trades > 0 ? (b.winning_trades / b.executed_trades) * 100 : 0,
      }))
      .sort((a, b) => a.year !== b.year ? a.year - b.year : a.month_num - b.month_num);

    return { rows, tradesByMonth };
  }, [replayData, processedTradesMemo, llmPositions, strategyParams, positionManagementMode, liquidityManualCloses, threeBrainConfig, continuationObserverEnabled, exitTargetObserverEnabled, useLLMSetup, activePlanner]);

  const handleMonthRowClick = useCallback(async (year: number, monthNum: number, monthLabel: string) => {
    setModalTitle(monthLabel);
    setIsModalOpen(true);
    setSelectedMonthTrades([]);

    if (replayMonthlySummary) {
      setIsLoadingTrades(false);
      setSelectedMonthTrades(replayMonthlySummary.tradesByMonth.get(`${year}-${monthNum}`) ?? []);
      return;
    }

    setIsLoadingTrades(true);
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
  }, [replayMonthlySummary]);

  // ── Advance one candle ────────────────────────────────────────────────────

  const syncPlayheadFull = useCallback((idx: number, data: ReplayData) => {
    if (idx < 0 || idx >= data.candles.length) return;
    const candle = data.candles[idx];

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
        ? getCachedFairValueGaps(fvgCacheRef.current, data.candles, candle.time, timeframe)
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
    setTradeStats((prev) =>
      prev.total === processed.tradeStats.total
        && prev.wins === processed.tradeStats.wins
        && prev.losses === processed.tradeStats.losses
        ? prev
        : processed.tradeStats
    );
    setActivePositions((prev) => preserveUnchangedClosedPositions(prev, processed.activePositions));

    if (tradesPrimitiveRef.current) {
      tradesPrimitiveRef.current.setLastCandleTime(candle.time);
      tradesPrimitiveRef.current.setTimeframe(activeTimeframe);
      tradesPrimitiveRef.current.setTrades(processed.overlayEntries);
    }

    if (chartRef.current) {
      followReplayPlayhead(chartRef.current, isAutoFollowEnabledRef.current);
    }
  }, [strategyParams, processedTradesMemo, llmPositions, useLLMSetup, activePlanner, activeTimeframe, positionManagementMode, liquidityManualCloses, threeBrainConfig, continuationObserverEnabled, exitTargetObserverEnabled, allReplayData.D1?.candles, allReplayData.W1?.candles]);

  syncPlayheadFullRef.current = syncPlayheadFull;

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

    syncPlayheadFullRef.current?.(idx, data);
    return idx + 1;
  }, []);

  // ── Playback controls (continued) ──

  const startPlayback = useCallback(() => {
    const data = replayDataRef.current;
    const startIdx = currentIndexRef.current;
    if (!data || startIdx >= data.candles.length) return;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    isPlayingRef.current = true;
    setIsPlaying(true);

    let idx = startIdx;
    playbackIdxRef.current = idx;
    lastSyncedIdxRef.current = idx;

    const speedConfig = getPlaybackSpeedConfig(speed, SPEED_MAP);
    let lastFrameMs = performance.now();
    let accumulatorMs = 0;
    let lastHeavySyncMs = lastFrameMs;

    const tick = (now: number) => {
      if (!isPlayingRef.current || rafIdRef.current === null) return;

      const deltaMs = now - lastFrameMs;
      lastFrameMs = now;

      const step = computePlaybackFrameStep({
        deltaMs,
        accumulatorMs,
        msPerBar: speedConfig.msPerBar,
        isHighSpeed: speedConfig.isHighSpeed,
        currentIndex: idx,
        totalCandles: data.candles.length,
        nowMs: now,
        lastHeavySyncMs,
      });
      accumulatorMs = step.nextAccumulatorMs;

      if (step.stepCount > 0) {
        for (let b = 0; b < step.stepCount && idx < data.candles.length; b++) {
          const isLastInFrame = b === step.stepCount - 1;
          const isIntermediate = !(isLastInFrame && step.shouldFullSync);
          idx = advanceCandle(idx, data, isIntermediate);
        }
        playbackIdxRef.current = idx;

        if (step.shouldFullSync) {
          lastHeavySyncMs = now;
          lastSyncedIdxRef.current = idx;
          currentIndexRef.current = idx;
          setCurrentIndex(idx);
        }
      }

      if (idx >= data.candles.length) {
        rafIdRef.current = null;
        isPlayingRef.current = false;
        setIsPlaying(false);
        return;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [speed, advanceCandle]);

  const handleNext = useCallback(() => {
    if (!replayData || currentIndex >= replayData.candles.length) return;
    const next = advanceCandle(currentIndex, replayData);
    playbackIdxRef.current = next;
    lastSyncedIdxRef.current = next;
    currentIndexRef.current = next;
    setCurrentIndex(next);
  }, [replayData, currentIndex, advanceCandle]);

  const handlePrev = useCallback(() => {
    if (!replayData || currentIndex <= 0) return;
    const prev = currentIndex - 1;
    setChartDataToIndex(prev, replayData);
    setCurrentIndex(prev);
  }, [replayData, currentIndex, setChartDataToIndex]);

  // Re-start rAF playback synchronously when speed changes while playing
  useEffect(() => {
    if (isPlayingRef.current) {
      pausePlayback();
      startPlayback();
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
      const candleAtTime = closedReplayCandles[closedReplayCandles.length - 1] ?? null;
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
    if (!strategyParams.show_probability_radar || !replayData || !currentCandle || currentIndex <= 0) return null;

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

  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isSavingMinio, setIsSavingMinio] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const handleExportCSVRef = useRef<() => { csvText: string; filename: string; metadata: Record<string, unknown> } | null>(null);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [isExportMenuOpen]);

  const buildExportCSV = useCallback(() => {
    if (!replayData || !replayData.candles.length) return null;

    const tfLabel = replayData.meta.timeframe || "M15";
    const nowUtc = new Date();
    const pad2 = (n: number) => String(n).padStart(2, "0");
    const stampUtc = `${nowUtc.getUTCFullYear()}${pad2(nowUtc.getUTCMonth() + 1)}${pad2(nowUtc.getUTCDate())}_${pad2(nowUtc.getUTCHours())}${pad2(nowUtc.getUTCMinutes())}${pad2(nowUtc.getUTCSeconds())}`;
    const fromTag = `${yearFrom}-${pad2(monthFrom)}`;
    const toTag = `${yearTo}-${pad2(monthTo)}`;
    const runId = `Replay_${symbol}_${tfLabel}_${fromTag}_${toTag}_${positionManagementMode}_${stampUtc}`;
    const decisionEngineLabel = useLLMSetup || decisionEngine === "llm" ? "llm" : "rule";
    const activeFilters = [
      entryFilterParams.entry_choch ? "CHOCH" : "",
      entryFilterParams.entry_bos ? "BOS" : "",
      entryFilterParams.h1_ema200_filter ? "H1" : "",
      entryFilterParams.h4_ema_filter ? "H4" : "",
      entryFilterParams.ema_slope_filter ? "SLOPE" : "",
      entryFilterParams.body_ratio_filter ? "BR" : "",
      entryFilterParams.session_filter ? "SESS" : "",
      entryFilterParams.ema_stretch_filter ? "STRETCH" : "",
      entryFilterParams.bos_cycle_filter ? `BOS${entryFilterParams.max_bos_cycle}` : "",
    ].filter(Boolean).join("|");
    const buildSetupCols = (p: typeof strategyParams, ratioVal: number) => [
      runId,
      positionManagementMode,
      decisionEngineLabel,
      ratioVal.toFixed(4),
      (p.use_price_ratio_scaling ? p.base_reference_price : 0).toFixed(2),
      p.lot_override.toFixed(2),
      p.initial_tp_dist,
      `${p.min_sl_dist}/${p.max_sl_dist}`,
      p.sl_safety_buffer,
      p.trailing_distance,
      `${p.tp_trigger}/${p.tp_ekspansi}/${p.max_ekspansi}`,
      p.force_24h_close ? "YES" : "NO",
      activeFilters,
    ];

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
      "CloseReason",
      "RunId", "ExecutionMode", "DecisionEngine", "PriceRatio", "BaseRefPrice",
      "LotOverride", "InitialTpDist", "MinMaxSlDist", "SlSafetyBuffer",
      "TrailingDistance", "TpTriggerExpand", "Force24hClose", "ActiveFilters"
    ];

    const rows: string[] = [headers.join(",")];
    let execWins = 0;
    let execLosses = 0;
    let execNetSum = 0;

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
      const hasCustomLot = exportStrategyParams.lot_override > 0;
      const baseLot = hasCustomLot ? exportStrategyParams.lot_override : actualLot;
      const entryPriceVal = t.entry_price ?? 0;
      const ratio = (exportStrategyParams.use_price_ratio_scaling && exportStrategyParams.base_reference_price > 0 && entryPriceVal > 0)
        ? entryPriceVal / exportStrategyParams.base_reference_price
        : 1.0;
      // MT5 actualLot is already price-ratio scaled; only scale when user sets a custom lot_override.
      const lotSize = hasCustomLot && exportStrategyParams.use_price_ratio_scaling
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
      // MT5 Net_Profit = Gross + Swap - Commission (spread is already inside Bid/Ask fill prices).
      netProfit = Number((grossProfit - commission + swap).toFixed(2));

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
        dynamicLevels.closeReason || (isClosed ? closeType : ""),
        ...buildSetupCols(exportStrategyParams, ratio),
      ];
      if (netProfit > 0) execWins++;
      else if (netProfit < 0) execLosses++;
      execNetSum += netProfit;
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
        `"${(r.reject_reason || "FILTER_REJECTED").replace(/"/g, '""')}"`,
        ...buildSetupCols(
          strategyParams,
          strategyParams.use_price_ratio_scaling && strategyParams.base_reference_price > 0 && entryPriceVal > 0
            ? entryPriceVal / strategyParams.base_reference_price
            : 1.0,
        ),
      ];
      rows.push(row.join(","));
    }

    const firstCandle = replayData.candles[0];
    const lastCandle = replayData.candles[replayData.candles.length - 1];
    const totalExec = executedTrades.length;
    const netRounded = Number(execNetSum.toFixed(2));
    const metadata = {
      run_id: runId,
      created_at_utc: nowUtc.toISOString(),
      symbol,
      timeframe: tfLabel,
      date_range: {
        year_from: yearFrom,
        month_from: monthFrom,
        year_to: yearTo,
        month_to: monthTo,
        first_candle_utc: firstCandle ? formatMT5Time(firstCandle.time) : "",
        last_candle_utc: lastCandle ? formatMT5Time(lastCandle.time) : "",
        total_candles: replayData.candles.length,
      },
      execution: {
        mode: positionManagementMode,
        decision_engine: decisionEngineLabel,
        use_llm_setup: useLLMSetup,
        continuation_observer_enabled: continuationObserverEnabled,
        exit_target_observer_enabled: exitTargetObserverEnabled,
      },
      entry_filter_params: { ...entryFilterParams },
      strategy_params: { ...strategyParams },
      three_brain_config: { ...threeBrainConfig },
      summary: {
        total_rows: totalExec + rejectedTrades.length,
        executed_trades: totalExec,
        rejected_trades: rejectedTrades.length,
        wins: execWins,
        losses: execLosses,
        win_rate_pct: totalExec > 0 ? Number(((execWins / totalExec) * 100).toFixed(2)) : 0,
        net_profit: netRounded,
        final_balance: Number((strategyParams.initial_balance + netRounded).toFixed(2)),
      },
    };

    const filename = `${runId}.csv`;
    const csvText = rows.join("\n");
    return { csvText, filename, metadata };
  }, [replayData, allReplayData, entryFilterParams, strategyParams, useLLMSetup, decisionEngine, positionManagementMode, liquidityManualCloses, threeBrainConfig, continuationObserverEnabled, exitTargetObserverEnabled, yearFrom, monthFrom, yearTo, monthTo, symbol]);

  handleExportCSVRef.current = buildExportCSV;

  const handleExportCSV = useCallback(() => {
    const built = buildExportCSV();
    if (!built) return;
    const csvContent = "data:text/csv;charset=utf-8," + encodeURIComponent(built.csvText);
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", csvContent);
    downloadAnchor.setAttribute("download", built.filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setIsExportMenuOpen(false);
  }, [buildExportCSV]);

  const handleSaveToMinIO = useCallback(async () => {
    const built = buildExportCSV();
    if (!built || isSavingMinio) return;
    setIsSavingMinio(true);
    try {
      const res = await fetch(`${BASE_URL}/trading/replay/save-minio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          filename: built.filename,
          csv_content: built.csvText,
          metadata: built.metadata,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail || `HTTP ${res.status}`);
      }
      setIsExportMenuOpen(false);
      window.alert(
        `Saved to MinIO (${data.rows} rows):\nParquet: ${data.bucket}/${data.path}` +
          (data.meta_path ? `\nMeta: ${data.bucket}/${data.meta_path}` : ""),
      );
    } catch (err) {
      window.alert(`Gagal simpan ke MinIO: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSavingMinio(false);
    }
  }, [buildExportCSV, isSavingMinio, symbol]);

  // â”€â”€ Render â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  return (
    <div
      className="flex flex-col size-full text-[var(--text-primary)] transition-all duration-300 ease-in-out"
      style={{ background: "var(--bg-page)", paddingLeft: "var(--sidebar-offset, 250px)", transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)", overflow: "hidden" }}
    >
      {/* â”€â”€ Header â”€â”€ */}
      <div
        className="relative z-30 flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3 border-b bg-[rgba(255,255,255,0.95)] overflow-visible flex-nowrap"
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
                  onClick={isPlaying ? pausePlayback : startPlayback}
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

              {/* Export Dropdown (CSV local + Save to MinIO) */}
              <div ref={exportMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => isReplayFinished && setIsExportMenuOpen((prev) => !prev)}
                  disabled={!isReplayFinished || isSavingMinio}
                  title={isReplayFinished ? "Export CSV atau Save to MinIO" : "Export aktif otomatis setelah replay selesai (100%)"}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-xs transition-all duration-200 active:scale-95 shadow-sm border select-none whitespace-nowrap",
                    isReplayFinished
                      ? "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.25)] cursor-pointer"
                      : "bg-[#BFDBFE]/50 text-slate-500 border-blue-300/50 opacity-40 cursor-not-allowed"
                  )}
                >
                  {isSavingMinio ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                  <span>{isSavingMinio ? "Saving..." : "Export"}</span>
                  <ChevronDown size={11} className={cn("transition-transform", isExportMenuOpen && "rotate-180")} />
                </button>
                {isExportMenuOpen && isReplayFinished ? (
                  <div className="absolute right-0 top-full z-[999] mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-slate-700 text-xs transition-colors hover:bg-emerald-50 hover:text-emerald-700"
                    >
                      <Download size={13} className="text-emerald-600" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveToMinIO}
                      disabled={isSavingMinio}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-slate-700 text-xs transition-colors hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                    >
                      <Database size={13} className="text-blue-600" />
                      <span>Save to MinIO</span>
                    </button>
                  </div>
                ) : null}
              </div>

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
            <LiquidityEngineHud snapshot={liquiditySnapshot} />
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
          {/* Floating Tooltip/Legend (imperative DOM refs, zero root re-renders) */}
          <div
            ref={legendRef}
            style={{ display: "none" }}
            className="absolute top-6 left-8 z-10 bg-white/95 border border-blue-200/80 rounded px-3 py-1.5 text-[10px] font-mono items-center gap-3 text-slate-600 pointer-events-none shadow-lg"
          >
            <span ref={legendTimeRef} className="text-slate-500 mr-1" />
            <span className="flex items-center gap-0.5">
              <span className="text-slate-500">O</span>
              <span ref={legendOpenRef} />
            </span>
            <span className="flex items-center gap-0.5">
              <span className="text-slate-500">H</span>
              <span ref={legendHighRef} className="text-slate-800" />
            </span>
            <span className="flex items-center gap-0.5">
              <span className="text-slate-500">L</span>
              <span ref={legendLowRef} className="text-slate-800" />
            </span>
            <span className="flex items-center gap-0.5">
              <span className="text-slate-500">C</span>
              <span ref={legendCloseRef} />
            </span>
            <span ref={legendPriceWrapRef} className="border-l border-blue-200 pl-3 flex items-center gap-1">
              <span className="text-cyan-400">PRICE</span>
              <span ref={legendPriceRef} className="text-cyan-300 font-bold" />
            </span>
          </div>

          <PositionPlannerOverlay
            plannerTool={plannerTool}
            setPlannerTool={setPlannerTool}
            selectedRrRatio={selectedRrRatio}
            setSelectedRrRatio={setSelectedRrRatio}
            activePlanner={activePlanner}
            setActivePlanner={setActivePlanner}
            isCutMode={isCutMode}
            setIsCutMode={setIsCutMode}
            cutHoverInfo={cutHoverInfo}
            toolbarPos={toolbarPos}
            hudCardPos={hudCardPos}
            isHudMinimized={isHudMinimized}
            setIsHudMinimized={setIsHudMinimized}
            plannerEntryInput={plannerEntryInput}
            setPlannerEntryInput={setPlannerEntryInput}
            plannerTpInput={plannerTpInput}
            setPlannerTpInput={setPlannerTpInput}
            plannerSlInput={plannerSlInput}
            setPlannerSlInput={setPlannerSlInput}
            plannerLotInput={plannerLotInput}
            setPlannerLotInput={setPlannerLotInput}
            plannerRiskInput={plannerRiskInput}
            setPlannerRiskInput={setPlannerRiskInput}
            strategyParams={strategyParams}
            dragMode={dragMode}
            hoveredDragTarget={hoveredDragTarget}
            currentCandle={currentCandle}
            handleToolbarMouseDown={handleToolbarMouseDown}
            handleHudMouseDown={handleHudMouseDown}
            updatePlannerEntry={updatePlannerEntry}
            updatePlannerTPPrice={updatePlannerTPPrice}
            updatePlannerSLPrice={updatePlannerSLPrice}
            adjustPlannerTPDistance={adjustPlannerTPDistance}
            adjustPlannerSLDistance={adjustPlannerSLDistance}
            updatePlannerLot={updatePlannerLot}
            updatePlannerRiskAmount={updatePlannerRiskAmount}
            snapPlannerStructure={snapPlannerStructure}
            togglePlannerType={togglePlannerType}
            positionManagementMode={positionManagementMode}
            setPositionManagementMode={setPositionManagementMode}
          />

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
            style={{ background: "rgba(224,237,255,0.6)", contain: "layout paint", transform: "translateZ(0)" }}
          />
        </div>



        <LlmAndActivePanel
          replayData={replayData}
          isPositionsPanelOpen={isPositionsPanelOpen}
          setIsPositionsPanelOpen={setIsPositionsPanelOpen}
          activePositions={activePositions}
          useLLMSetup={useLLMSetup}
          decisionEngine={decisionEngine}
          llmLoading={llmLoading}
          decisionLoading={decisionLoading}
          llmRecommendation={llmRecommendation}
          cancelLLMSetup={cancelLLMSetup}
          requestDecisionSetup={requestDecisionSetup}
          requestLLMSetup={requestLLMSetup}
          rejectLLMSetup={rejectLLMSetup}
          executeLLMSetup={executeLLMSetup}
          positionManagementMode={positionManagementMode}
          handleLiquidityManualClose={handleLiquidityManualClose}
          strategyParams={strategyParams}
        />

        <StrategySettingsPanel
          replayData={replayData}
          isStrategyPanelOpen={isStrategyPanelOpen}
          setIsStrategyPanelOpen={setIsStrategyPanelOpen}
          positionManagementMode={positionManagementMode}
          setPositionManagementMode={setPositionManagementMode}
          positionManagementComparison={positionManagementComparison}
          liquidityTargetToggles={liquidityTargetToggles}
          setLiquidityTargetToggles={setLiquidityTargetToggles}
          strategyParameterSlide={strategyParameterSlide}
          setStrategyParameterSlide={setStrategyParameterSlide}
          activeStrategyBrain={activeStrategyBrain}
          setActiveStrategyBrain={setActiveStrategyBrain}
          decisionEngine={decisionEngine}
          setDecisionEngine={setDecisionEngine}
          useLLMSetup={useLLMSetup}
          setUseLLMSetup={setUseLLMSetup}
          setAutoDecisionEnabled={setAutoDecisionEnabled}
          isAutoDecisionActive={isAutoDecisionActive}
          continuationObserverEnabled={continuationObserverEnabled}
          setContinuationObserverEnabled={setContinuationObserverEnabled}
          exitTargetObserverEnabled={exitTargetObserverEnabled}
          setExitTargetObserverEnabled={setExitTargetObserverEnabled}
          exitTargetObserver={exitTargetObserver}
          observerPosition={observerPosition}
          observerStructureAligned={observerStructureAligned}
          continuationStrength={continuationStrength}
          continuationTrend={continuationTrend}
          currentCandle={currentCandle}
          strategyParams={strategyParams}
          setStrategyParams={setStrategyParams}
          entryFilterParams={entryFilterParams}
          setEntryFilterParams={setEntryFilterParams}
          isMa20Visible={isMa20Visible}
          setIsMa20Visible={setIsMa20Visible}
          isMa50Visible={isMa50Visible}
          setIsMa50Visible={setIsMa50Visible}
          supplyDemandPrimitiveRef={supplyDemandPrimitiveRef}
          liquidityPoolsPrimitiveRef={liquidityPoolsPrimitiveRef}
          clearSwingPrimitiveRef={clearSwingPrimitiveRef}
          fvgPrimitiveRef={fvgPrimitiveRef}
          liquidityLevelsPrimitiveRef={liquidityLevelsPrimitiveRef}
          atrPeriodInput={atrPeriodInput}
          setAtrPeriodInput={setAtrPeriodInput}
          atrSlMultInput={atrSlMultInput}
          setAtrSlMultInput={setAtrSlMultInput}
          atrTpMultInput={atrTpMultInput}
          setAtrTpMultInput={setAtrTpMultInput}
          baseRefPriceInput={baseRefPriceInput}
          setBaseRefPriceInput={setBaseRefPriceInput}
          beTriggerInput={beTriggerInput}
          setBeTriggerInput={setBeTriggerInput}
          beBufferInput={beBufferInput}
          setBeBufferInput={setBeBufferInput}
          initialBalanceInput={initialBalanceInput}
          setInitialBalanceInput={setInitialBalanceInput}
          initialTpDistInput={initialTpDistInput}
          setInitialTpDistInput={setInitialTpDistInput}
          lotSizeInput={lotSizeInput}
          setLotSizeInput={setLotSizeInput}
          trailingDistanceInput={trailingDistanceInput}
          setTrailingDistanceInput={setTrailingDistanceInput}
          tpTriggerInput={tpTriggerInput}
          setTpTriggerInput={setTpTriggerInput}
          tpEkspansiInput={tpEkspansiInput}
          setTpEkspansiInput={setTpEkspansiInput}
          maxEkspansiInput={maxEkspansiInput}
          setMaxEkspansiInput={setMaxEkspansiInput}
          slSafetyBufferInput={slSafetyBufferInput}
          setSlSafetyBufferInput={setSlSafetyBufferInput}
          minSlDistInput={minSlDistInput}
          setMinSlDistInput={setMinSlDistInput}
          maxSlDistInput={maxSlDistInput}
          setMaxSlDistInput={setMaxSlDistInput}
          profitTargetExitInput={profitTargetExitInput}
          setProfitTargetExitInput={setProfitTargetExitInput}
          maxBosCycleInput={maxBosCycleInput}
          setMaxBosCycleInput={setMaxBosCycleInput}
        />

        <MonthlySummarySection
          monthlyPNL={replayMonthlySummary ? replayMonthlySummary.rows : monthlyPNL}
          monthlySummaryYearFilter={monthlySummaryYearFilter}
          setMonthlySummaryYearFilter={setMonthlySummaryYearFilter}
          monthlySummaryPerformanceFilter={monthlySummaryPerformanceFilter}
          setMonthlySummaryPerformanceFilter={setMonthlySummaryPerformanceFilter}
          isYearDropdownOpen={isYearDropdownOpen}
          setIsYearDropdownOpen={setIsYearDropdownOpen}
          availableYears={AVAILABLE_YEARS}
          handleMonthRowClick={handleMonthRowClick}
          strategyParams={strategyParams}
          positionManagementMode={positionManagementMode}
          setPositionManagementMode={setPositionManagementMode}
        />
      </div>



      <ReplayLoadingModal loadProgress={loadProgress} />

      <TransactionDetailModal
        isModalOpen={isModalOpen}
        setIsModalOpen={setIsModalOpen}
        modalTitle={modalTitle}
        isLoadingTrades={isLoadingTrades}
        selectedMonthTrades={selectedMonthTrades}
        getActualLotSize={getActualLotSize}
      />
    </div>
  );
}
