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
import {
  ArrowRight,
  Calendar,
  Clapperboard,
  Download,
  Loader2,
  Pause,
  Play,
  Rewind,
  Scissors,
  SkipForward,
  Square,
} from "lucide-react";
import {
  StructureLinesPrimitive,
  type StructureLineItem,
} from "@/components/valuecell/charts/structure-lines-primitive";
import { TradesOverlayPrimitive } from "@/components/valuecell/charts/trades-overlay-primitive";
import {
  SessionZonesPrimitive,
  type SessionZoneBox,
} from "@/components/valuecell/charts/session-zones-primitive";
import { SupplyDemandPrimitive } from "@/components/valuecell/charts/supply-demand-primitive";
import { LiquidityPoolsPrimitive } from "@/components/valuecell/charts/liquidity-pools-primitive";
import { useSessionZones } from "@/api/mt5_agents";
import { followReplayPlayhead } from "./replay-chart";
import InstrumentSelector from "./components/InstrumentSelector";
import { useMt5Symbol } from "./useMt5Symbol";
import { ReplayLoadingModal } from "./replay/components/ReplayLoadingModal";
import {
  computePlaybackFrameStep,
  getPlaybackSpeedConfig,
} from "./replay/engine/playbackScheduler";
import { preserveUnchangedClosedPositions } from "./replay/engine/hotPathCache";
import type {
  PositionPlanner,
  ReplayCandle,
  ReplayData,
  ReplayTrade,
  StrategyParams,
  StructureEvent,
} from "./replay-original/types";
import {
  BASE_URL,
  DEFAULT_ENTRY_FILTER_PARAMS,
  DEFAULT_STRATEGY_PARAMS,
  INITIAL_BALANCE,
  MONTHS,
  SPEED_MAP,
  formatMT5Time,
} from "./replay-original/constants";
import {
  getCandleAtOrBefore,
  getCandleIndexAtOrBefore,
  getEntryStructureInfo,
  getLastAcceptedHH,
  getLastAcceptedLL,
  getProcessedReplayTrades,
  getSimpleMovingAverage,
} from "./replay-original/engine/originalFilters";
import {
  calculateATR,
  calculateLiquidityPools,
  calculateSupplyDemandZones,
  calculateTradeSwap,
  getActualLotSize,
  processTradesForPlayhead,
  simulateTrailingSLTP,
} from "./replay-original/engine/originalSimulation";
import { CustomSelect } from "./replay-original/components/OriginalPrimitives";
import { OriginalPositionPlannerOverlay } from "./replay-original/components/OriginalPositionPlannerOverlay";
import { OriginalLlmAndActivePanel } from "./replay-original/components/OriginalLlmAndActivePanel";
import { OriginalStrategySettingsPanel } from "./replay-original/components/OriginalStrategySettingsPanel";
import {
  OriginalMonthlySummarySection,
  OriginalTransactionDetailModal,
} from "./replay-original/components/OriginalMonthlySummarySection";

export type { PositionPlanner } from "./replay-original/types";
export { DEFAULT_STRATEGY_PARAMS } from "./replay-original/constants";
export {
  calculateSupplyDemandZones,
  calculateLiquidityPools,
} from "./replay-original/engine/originalSimulation";

const AVAILABLE_YEARS = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const SPEED_OPTIONS = ["1x", "2x", "3x", "5x", "10x", "50x", "100x", "1000x"];
const TIMEFRAME_OPTIONS = ["M15", "H1", "H4"];
const EMPTY_POSITIONS: any[] = [];
const EMPTY_STRUCTURES: StructureEvent[] = [];

const RUST_REPLAY_BASE_URL = "http://127.0.0.1:8090/api/v1";

async function fetchReplayData(
  yearFrom: number, monthFrom: number,
  yearTo: number, monthTo: number,
  timeframe: string,
  symbol: string = "XAUUSD"
): Promise<ReplayData> {
  const qs = `year_from=${yearFrom}&month_from=${monthFrom}&year_to=${yearTo}&month_to=${monthTo}&timeframe=${timeframe}&symbol=${encodeURIComponent(symbol)}`;
  try {
    const r = await fetch(`${RUST_REPLAY_BASE_URL}/trading/replay?${qs}`);
    if (r.ok) return r.json();
  } catch {
    // Fallback to FastAPI when :8090 is offline.
  }
  const res = await fetch(`${BASE_URL}/trading/replay?${qs}`);
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  return res.json();
}

export default function ReplayTrades() {
  const { symbol } = useMt5Symbol();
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
  const candleTimeArrayRef = useRef<number[]>([]);
  const candleTimeMapRef = useRef<Map<number, ReplayCandle>>(new Map());
  const rafIdRef = useRef<number | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const playbackIdxRef = useRef<number>(0);
  const lastSyncedIdxRef = useRef<number>(0);

  // Filter state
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

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [speed, setSpeed] = useState<string>("1x");

  // Strategy params state
  const [strategyParams, setStrategyParams] = useState({ ...DEFAULT_STRATEGY_PARAMS });
  const [entryFilterParams, setEntryFilterParams] = useState({ ...DEFAULT_ENTRY_FILTER_PARAMS });
  const [isStrategyPanelOpen, setIsStrategyPanelOpen] = useState(false);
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
  const [decisionEngine, setDecisionEngine] = useState<"rule" | "llm" | "off">("off");
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [llmPositions, setLlmPositions] = useState<any[]>([]);
  const [isMa20Visible, setIsMa20Visible] = useState(false);
  const [isMa50Visible, setIsMa50Visible] = useState(false);

  // Position Planner (TradingView Style)
  const [plannerTool, setPlannerTool] = useState<"none" | "long" | "short">("none");
  const [selectedRrRatio, setSelectedRrRatio] = useState<number>(2.0);
  const [activePlanner, setActivePlanner] = useState<PositionPlanner | null>(null);

  // Cut / Jump to Bar Replay
  const [isCutMode, setIsCutMode] = useState<boolean>(false);
  const [cutHoverInfo, setCutHoverInfo] = useState<{
    x: number;
    time: number;
    index: number;
    formattedTime: string;
  } | null>(null);
  const isCutModeRef = useRef<boolean>(false);

  useEffect(() => {
    isCutModeRef.current = isCutMode;
  }, [isCutMode]);

  const plannerToolRef = useRef<"none" | "long" | "short">("none");
  const selectedRrRatioRef = useRef<number>(2.0);
  const replayDataRef = useRef<ReplayData | null>(null);
  const allReplayDataRef = useRef<Record<string, ReplayData>>({});
  const strategyParamsRef = useRef<StrategyParams>(DEFAULT_STRATEGY_PARAMS);
  const activePlannerRef = useRef<PositionPlanner | null>(null);
  const currentIndexRef = useRef<number>(0);
  const llmRecommendationRef = useRef<any | null>(null);
  const syncPlayheadFullRef = useRef<((idx: number, data: ReplayData) => void) | null>(null);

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

  useEffect(() => {
    llmRecommendationRef.current = llmRecommendation;
  }, [llmRecommendation]);

  // Position Planner Input Strings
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

  // Draggable Floating Panels State
  const [toolbarPos, setToolbarPos] = useState<{ x: number; y: number }>({ x: 24, y: 64 });
  const [hudCardPos, setHudCardPos] = useState<{ x: number; y: number }>({ x: 24, y: 124 });
  const [isHudMinimized, setIsHudMinimized] = useState(false);

  const toolbarPosRef = useRef<{ x: number; y: number }>({ x: 24, y: 64 });
  const hudCardPosRef = useRef<{ x: number; y: number }>({ x: 24, y: 124 });
  const isDraggingToolbarRef = useRef(false);
  const toolbarDragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingHudRef = useRef(false);
  const hudDragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    toolbarPosRef.current = toolbarPos;
  }, [toolbarPos]);

  useEffect(() => {
    hudCardPosRef.current = hudCardPos;
  }, [hudCardPos]);

  const handleToolbarMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    isDraggingToolbarRef.current = true;
    toolbarDragOffsetRef.current = {
      x: e.clientX - toolbarPosRef.current.x,
      y: e.clientY - toolbarPosRef.current.y,
    };
    e.stopPropagation();
  }, []);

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
        const nextPos = { x: newX, y: newY };
        toolbarPosRef.current = nextPos;
        setToolbarPos(nextPos);
      }
      if (isDraggingHudRef.current) {
        const newX = Math.max(10, Math.min(window.innerWidth - 380, e.clientX - hudDragOffsetRef.current.x));
        const newY = Math.max(10, Math.min(window.innerHeight - 80, e.clientY - hudDragOffsetRef.current.y));
        const nextPos = { x: newX, y: newY };
        hudCardPosRef.current = nextPos;
        setHudCardPos(nextPos);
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

  // Position Planner Interactive Helpers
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
      const data = replayDataRef.current;
      if (!prev || !data) return prev;
      const currentStructures = data.structures ?? [];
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

  const onToggleLongTool = useCallback(() => {
    setPlannerTool((prev) => (prev === "long" ? "none" : "long"));
    setIsCutMode(false);
  }, []);

  const onToggleShortTool = useCallback(() => {
    setPlannerTool((prev) => (prev === "short" ? "none" : "short"));
    setIsCutMode(false);
  }, []);

  const onToggleCutMode = useCallback(() => {
    setIsCutMode((prev) => !prev);
    setPlannerTool("none");
  }, []);

  const onSelectRrRatio = useCallback((ratio: number) => {
    setSelectedRrRatio(ratio);
    setActivePlanner((prev) => {
      if (!prev) return null;
      const slDist = Math.abs(prev.entryPrice - prev.slPrice);
      const newTpPrice =
        prev.type === "long"
          ? prev.entryPrice + slDist * ratio
          : prev.entryPrice - slDist * ratio;
      return { ...prev, riskRewardRatio: ratio, tpPrice: newTpPrice };
    });
  }, []);

  const onClearPlanner = useCallback(() => {
    setActivePlanner(null);
    setPlannerTool("none");
  }, []);

  const onClosePlanner = useCallback(() => {
    setActivePlanner(null);
  }, []);

  const onSelectPlannerCardRr = useCallback((ratio: number) => {
    setActivePlanner((prev) => {
      if (!prev) return null;
      const slDist = Math.abs(prev.entryPrice - prev.slPrice);
      const newTP =
        prev.type === "long"
          ? prev.entryPrice + slDist * ratio
          : prev.entryPrice - slDist * ratio;
      return { ...prev, riskRewardRatio: ratio, tpPrice: newTP };
    });
  }, []);

  const onSetPlannerManualMode = useCallback(() => {
    setActivePlanner((prev) => (prev ? { ...prev, isAutoRisk: false } : null));
  }, []);

  const onToggleUseLLMSetup = useCallback(() => {
    setUseLLMSetup((prev) => {
      const next = !prev;
      setAutoDecisionEnabled(next);
      return next;
    });
  }, []);

  const onToggleSupplyDemand = useCallback(() => {
    setStrategyParams((prev) => {
      const next = !prev.show_supply_demand;
      if (supplyDemandPrimitiveRef.current) {
        supplyDemandPrimitiveRef.current.setVisible(next);
      }
      return { ...prev, show_supply_demand: next };
    });
  }, []);

  const onToggleLiquidityPools = useCallback(() => {
    setStrategyParams((prev) => {
      const next = !prev.show_liquidity_pools;
      if (liquidityPoolsPrimitiveRef.current) {
        liquidityPoolsPrimitiveRef.current.setVisible(next);
      }
      return { ...prev, show_liquidity_pools: next };
    });
  }, []);

  const onToggleMa20 = useCallback(() => {
    setIsMa20Visible((visible) => !visible);
  }, []);

  const onToggleMa50 = useCallback(() => {
    setIsMa50Visible((visible) => !visible);
  }, []);

  // Drag & Drop Position Lines & 2D Free Move on Chart Canvas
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

    const currentData = replayDataRef.current;
    if (!currentData || currentData.candles.length === 0) return null;
    const curIdx = currentIndexRef.current;
    const activeIdx = Math.max(0, Math.min(curIdx > 0 ? curIdx - 1 : currentData.candles.length - 1, currentData.candles.length - 1));
    const lastCandle = currentData.candles[activeIdx];
    if (!lastCandle) return null;

    const lastCandleX = timeScale.timeToCoordinate(lastCandle.time as any);
    if (lastCandleX === null) return null;

    const barSpacing = (timeScale.options() as any)?.barSpacing || 6;
    const secondsPerBar = activeTimeframe === "H4" ? 14400 : activeTimeframe === "H1" ? 3600 : activeTimeframe === "M30" ? 1800 : 900;
    const barsAhead = (time - lastCandle.time) / secondsPerBar;
    return lastCandleX + barsAhead * barSpacing;
  };

  const processedTradesMemo = useMemo(() => {
    if (!replayData) return { executedTrades: [], rejectedTrades: [] };
    const m15Data = allReplayData.M15 ?? (replayData.meta?.timeframe === "M15" ? replayData : null);
    const h1Data = allReplayData.H1 ?? (replayData.meta?.timeframe === "H1" ? replayData : null);
    const h4Data = allReplayData.H4 ?? (replayData.meta?.timeframe === "H4" ? replayData : null);
    const m15Candles = m15Data?.candles ?? replayData.candles ?? [];
    const h1Candles = h1Data?.candles ?? [];
    const h4Candles = h4Data?.candles ?? [];

    return getProcessedReplayTrades(
      replayData,
      replayData.structures,
      entryFilterParams,
      m15Candles,
      h1Candles,
      h4Candles,
      useLLMSetup || decisionEngine === "llm",
    );
  }, [replayData, allReplayData, entryFilterParams, useLLMSetup, decisionEngine]);

  // Running stats
  const [runningProfit, setRunningProfit] = useState(0);
  const [tradeStats, setTradeStats] = useState({ total: 0, wins: 0, losses: 0 });
  const [activePositions, setActivePositions] = useState<any[]>(EMPTY_POSITIONS);

  // LLM Trade Setup: request recommendation from backend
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
      return;
    }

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
    setLlmRecommendation(null);

    try {
      const atr = calculateATR(replayData.candles, entryTs, strategyParams.atr_period);
      const priorCandles = replayData.candles.filter(c => c.time <= entryTs).slice(-30);
      const localCandles = priorCandles.slice(-10);
      const candlesSummary = priorCandles.length > 0
        ? `recent 10-bar local pullback: high=${Math.max(...localCandles.map(c => c.high)).toFixed(2)}, low=${Math.min(...localCandles.map(c => c.low)).toFixed(2)} | 30-bar range: swingHigh=${Math.max(...priorCandles.map(c => c.high)).toFixed(2)}, swingLow=${Math.min(...priorCandles.map(c => c.low)).toFixed(2)}, lastClose=${priorCandles[priorCandles.length - 1].close.toFixed(2)}`
        : "no prior candles";

      const loadedMap = allReplayDataRef.current || allReplayData;
      const m15Candles = loadedMap.M15?.candles ?? replayData.candles;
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
          console.warn("[LLM Setup] Auto-fetch H1 candles fallback warning:", err);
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

      const sdZones = calculateSupplyDemandZones(replayData.candles, replayData.structures, entryTs);
      const activeSupply = sdZones.filter(z => z.type === "SUPPLY" && !z.isMitigated && z.bottomPrice > entryPrice).sort((a, b) => a.bottomPrice - b.bottomPrice)[0];
      const activeDemand = sdZones.filter(z => z.type === "DEMAND" && !z.isMitigated && z.topPrice < entryPrice).sort((a, b) => b.topPrice - a.topPrice)[0];

      const pools = calculateLiquidityPools(replayData.candles, replayData.structures, entryTs);
      const activeBsl = pools.filter(p => p.type === "BSL" && !p.isSwept && p.price > entryPrice).sort((a, b) => a.price - b.price)[0];
      const activeSsl = pools.filter(p => p.type === "SSL" && !p.isSwept && p.price < entryPrice).sort((a, b) => b.price - a.price)[0];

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
        console.log("Permintaan rekomendasi LLM dibatalkan.");
        return;
      }
      console.error("LLM setup request failed:", e);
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
  }, [replayData, currentIndex, activePositions, strategyParams, activeTimeframe, entryFilterParams, allReplayData, yearFrom, monthFrom, yearTo, monthTo, symbol]);

  // Decision Engine (SmartRuleEngine vs LLMDecisionEngine 7-Step Reasoning)
  const requestDecisionSetup = useCallback(async () => {
    if (!replayData || currentIndex === 0) {
      return;
    }

    setDecisionLoading(true);
    setLlmLoading(true);
    setLlmRecommendation(null);

    try {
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
        symbol: "XAUUSD",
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
  }, [replayData, currentIndex, allReplayData, decisionEngine, strategyParams, yearFrom, monthFrom, yearTo, monthTo, symbol]);

  // LLM Trade Setup: execute the recommendation
  const executeLLMSetup = useCallback(() => {
    const rec = llmRecommendationRef.current;
    const data = replayDataRef.current;
    if (!rec || !data) return;
    const isTradeable = (rec.signal === "BUY" || rec.signal === "SELL") && (rec.sl_price ?? rec.sl ?? 0) > 0;
    if (!isTradeable) return;

    const idx = currentIndexRef.current;
    const entryTs = idx > 0 ? (data.candles[idx - 1]?.time ?? 0) : (data.candles[0]?.time ?? 0);
    const candleClose = idx > 0 ? (data.candles[idx - 1]?.close ?? 0) : (data.candles[0]?.close ?? 0);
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

    console.log("LLM setup executed:", rec);
    setLlmRecommendation(null);
  }, []);

  // LLM Trade Setup: reject or handle HOLD recommendation
  const rejectLLMSetup = useCallback((reason = "Ditolak oleh User") => {
    const rec = llmRecommendationRef.current;
    const data = replayDataRef.current;
    if (!rec || !data) {
      setLlmRecommendation(null);
      return;
    }
    const idx = currentIndexRef.current;
    const entryTs = idx > 0 ? (data.candles[idx - 1]?.time ?? 0) : (data.candles[0]?.time ?? 0);
    const entryPrice = idx > 0 ? (data.candles[idx - 1]?.close ?? 0) : (data.candles[0]?.close ?? 0);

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

    console.log("LLM setup rejected:", rejectedPos);
    setLlmRecommendation(null);
  }, []);

  // Auto-trigger LLM Trade Setup on CHoCH & BOS
  const processedLLMEventsRef = useRef<Set<number>>(new Set());
  const [autoDecisionEnabled, setAutoDecisionEnabled] = useState(false);

  useEffect(() => {
    const isLLMActive = useLLMSetup || decisionEngine === "llm";
    if (!isLLMActive || !autoDecisionEnabled || !replayData || currentIndex === 0) return;
    if (llmLoading || decisionLoading) return;

    const candle = replayData.candles[currentIndex - 1];
    if (!candle) return;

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
      console.log(`Auto LLM Trade Setup (SL/TP/Lot) triggered by ${event.type} @ ${new Date(key * 1000).toISOString()}`);
      requestLLMSetup(event);
    } else if (decisionEngine === "llm") {
      console.log(`Auto LLM 7-Step Reasoning triggered by ${event.type} @ ${new Date(key * 1000).toISOString()}`);
      requestDecisionSetup();
    }
  }, [useLLMSetup, decisionEngine, autoDecisionEnabled, replayData, currentIndex, llmLoading, decisionLoading, requestLLMSetup, requestDecisionSetup]);

  // Auto-sync Entry Filter toggles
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

  // Session Zones
  const sessionFromDate = `${yearFrom}-${String(monthFrom).padStart(2, "0")}-01`;
  const { data: sessionZonesData } = useSessionZones(sessionFromDate, symbol);
  useEffect(() => {
    const primitive = sessionZonesPrimitiveRef.current;
    if (!primitive || !sessionZonesData?.zones?.length) return;
    const boxes: SessionZoneBox[] = sessionZonesData.zones.map((z) => ({
      start: z.start_time,
      end: z.end_time,
      session: z.session,
      open: z.status === "OPEN",
    }));
    primitive.setBoxes(boxes);
  }, [sessionZonesData]);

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

  // Init chart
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
    });

    markersPluginRef.current = createSeriesMarkers(candleSeriesRef.current, []);

    try {
      const structPrimitive = new StructureLinesPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(structPrimitive);
      structurePrimitiveRef.current = structPrimitive;
    } catch (e) {
      console.warn("Could not attach structure lines primitive in replay:", e);
    }

    try {
      const tradesPrimitive = new TradesOverlayPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(tradesPrimitive);
      tradesPrimitiveRef.current = tradesPrimitive;
    } catch (e) {
      console.warn("Could not attach trades overlay primitive in replay:", e);
    }

    try {
      const sessionPrimitive = new SessionZonesPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(sessionPrimitive);
      sessionZonesPrimitiveRef.current = sessionPrimitive;
    } catch (e) {
      console.warn("Could not attach session zones primitive in replay:", e);
    }

    try {
      const sdPrimitive = new SupplyDemandPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(sdPrimitive);
      supplyDemandPrimitiveRef.current = sdPrimitive;
    } catch (e) {
      console.warn("Could not attach supply demand primitive in replay:", e);
    }

    try {
      const lpPrimitive = new LiquidityPoolsPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(lpPrimitive);
      liquidityPoolsPrimitiveRef.current = lpPrimitive;
    } catch (e) {
      console.warn("Could not attach liquidity pools primitive in replay:", e);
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

    chart.subscribeCrosshairMove((param) => {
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

  // Fetch Available Months
  useEffect(() => {
    const loadMonths = async () => {
      try {
        const res = await fetch(`${BASE_URL}/trading/replay/months?symbol=${encodeURIComponent(symbol)}`);
        if (res.ok) {
          const data = await res.json();
          setDbMonths(data);

          if (data.length > 0) {
            const monthsData = data as { year: number; month: number }[];
            const sorted = [...monthsData].sort((a, b) => (a.year * 12 + a.month) - (b.year * 12 + b.month));
            const first = sorted[0];
            const last = sorted[sorted.length - 1];

            const hasCurrentYear = monthsData.some(d => d.year === currentYear);
            if (hasCurrentYear) {
              setYearFrom(currentYear);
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
        console.error("Failed to load available months:", e);
      }
    };
    loadMonths();
  }, [symbol, currentYear]);

  // Load Monthly Performance Summary on mount
  useEffect(() => {
    const loadMonthlyPNL = async () => {
      try {
        const response = await fetch(`${BASE_URL}/performance/monthly-pnl?symbol=${encodeURIComponent(symbol)}`);
        if (response.ok) {
          const res = await response.json();
          setMonthlyPNL(res.data && Array.isArray(res.data) ? res.data : []);
        }
      } catch (error) {
        console.error("Error loading monthly P&L:", error);
      }
    };
    loadMonthlyPNL();
  }, [symbol]);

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

    if (liquidityPoolsPrimitiveRef.current && candle) {
      liquidityPoolsPrimitiveRef.current.setVisible(strategyParams.show_liquidity_pools);
      if (strategyParams.show_liquidity_pools) {
        const pools = calculateLiquidityPools(replayData.candles, replayData.structures, candle.time);
        liquidityPoolsPrimitiveRef.current.setLastCandleTime(candle.time);
        liquidityPoolsPrimitiveRef.current.setPools(pools);
      } else {
        liquidityPoolsPrimitiveRef.current.setPools([]);
      }
    }
  }, [strategyParams, entryFilterParams, replayData, currentIndex, activeTimeframe, activePlanner, llmPositions, allReplayData, useLLMSetup, processedTradesMemo]);

  const setChartDataToIndex = useCallback((targetIdx: number, data: ReplayData) => {
    if (!data) return;
    const limit = Math.min(targetIdx, data.candles.length);
    playbackIdxRef.current = limit;
    lastSyncedIdxRef.current = limit;
    currentIndexRef.current = limit;

    const chartCandles = data.candles.slice(0, limit).map(c => ({
      time: c.time as any,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeriesRef.current?.setData(chartCandles);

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

    markersPluginRef.current?.setMarkers([]);

    if (limit > 0) {
      if (supplyDemandPrimitiveRef.current) {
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

      if (liquidityPoolsPrimitiveRef.current) {
        const lastCandle = data.candles[limit - 1];
        liquidityPoolsPrimitiveRef.current.setVisible(strategyParams.show_liquidity_pools);
        if (strategyParams.show_liquidity_pools && lastCandle) {
          const pools = calculateLiquidityPools(data.candles, data.structures, lastCandle.time);
          liquidityPoolsPrimitiveRef.current.setLastCandleTime(lastCandle.time);
          liquidityPoolsPrimitiveRef.current.setPools(pools);
        } else {
          liquidityPoolsPrimitiveRef.current.setPools([]);
        }
      }
    } else {
      markersPluginRef.current?.setMarkers([]);
      structurePrimitiveRef.current?.setLines([]);
      tradesPrimitiveRef.current?.setTrades([]);
      supplyDemandPrimitiveRef.current?.setZones([]);
      liquidityPoolsPrimitiveRef.current?.setPools([]);
    }

    if (chartRef.current && limit > 0) {
      followReplayPlayhead(chartRef.current);
    }
  }, [strategyParams.show_supply_demand, strategyParams.show_liquidity_pools]);

  const handleChartMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!chartContainerRef.current) return;
    const rect = chartContainerRef.current.getBoundingClientRect();
    const mouseY = e.clientY - rect.top;
    const mouseX = e.clientX - rect.left;

    // Handle Cut / Jump to Bar Click (TradingView Bar Replay)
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
        if (isPlayingRef.current) stopPlayback();
        const newIdx = targetIdx + 1;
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

    // Handle Cut / Jump to Bar hover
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
        const secondsPerBar = activeTimeframe === "H4" ? 14400 : activeTimeframe === "H1" ? 3600 : activeTimeframe === "M30" ? 1800 : 900;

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
        const secondsPerBar = activeTimeframe === "H4" ? 14400 : activeTimeframe === "H1" ? 3600 : activeTimeframe === "M30" ? 1800 : 900;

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

  // Load Data
  const handleLoad = useCallback(async () => {
    if (isPlayingRef.current) stopPlayback();
    setIsLoading(true);
    setLoadError(null);
    playbackIdxRef.current = 0;
    lastSyncedIdxRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions(EMPTY_POSITIONS);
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

    setLoadProgress({
      visible: true,
      percent: 0,
      step: "Connecting to database...",
    });

    let currentPercent = 0;
    let step = "Connecting to database...";
    const interval = setInterval(() => {
      if (currentPercent < 25) {
        currentPercent += 4;
        step = "Connecting to database...";
      } else if (currentPercent < 80) {
        currentPercent += 2.5;
        step = "Fetching all timeframes (M15, H1, H4) candles & structures...";
      } else if (currentPercent < 95) {
        currentPercent += 0.5;
        step = "Processing indicator caches & EMA200...";
      }
      setLoadProgress({
        visible: true,
        percent: Math.min(95, Math.round(currentPercent)),
        step,
      });
    }, 45);

    try {
      const timeframes = ["M15", "H1", "H4"];
      const results = await Promise.all(
        timeframes.map(tf => fetchReplayData(yearFrom, monthFrom, yearTo, monthTo, tf, symbol))
      );
      clearInterval(interval);

      setLoadProgress({
        visible: true,
        percent: 100,
        step: "Complete!",
      });

      await new Promise(resolve => setTimeout(resolve, 300));

      const loadedDataMap: Record<string, ReplayData> = {};
      timeframes.forEach((tf, idx) => {
        loadedDataMap[tf] = results[idx];
      });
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
    } catch (err: unknown) {
      clearInterval(interval);
      setLoadError(err instanceof Error ? err.message : "Gagal memuat data");
    } finally {
      setIsLoading(false);
      setLoadProgress(prev => ({ ...prev, visible: false }));
    }
  }, [yearFrom, monthFrom, yearTo, monthTo, activeTimeframe, symbol, stopPlayback, setChartDataToIndex]);

  const handleTimeframeChange = useCallback((tf: string) => {
    if (isPlayingRef.current) stopPlayback();

    const currentData = replayData;
    let targetTime = 0;
    if (currentData && currentData.candles.length > 0) {
      const activeCandle = currentData.candles[Math.max(0, currentIndex - 1)];
      if (activeCandle) {
        targetTime = activeCandle.time;
      }
    }

    setActiveTimeframe(tf);

    const newData = allReplayData[tf];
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
  }, [replayData, currentIndex, allReplayData, setChartDataToIndex, stopPlayback]);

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

  // Heavy playhead synchronization (structure lines, SMC zones, trades, chart follow)
  const syncPlayheadFull = useCallback((idx: number, data: ReplayData) => {
    if (idx < 0 || idx >= data.candles.length) return;
    const candle = data.candles[idx];

    const lowerBound = (target: number): number => {
      const arr = candleTimeArrayRef.current;
      let lo = 0, hi = arr.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (arr[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };

    const bosChochEvents = data.structures.filter(evt => {
      const t = evt.type?.toUpperCase();
      return t === "BOS" || t === "CHOCH";
    });

    const isLevelBrokenAtPlayhead = (h: StructureEvent, currentCandleTime: number): boolean => {
      const hType = h.type?.toUpperCase();
      if (hType !== "HH" && hType !== "LL" && hType !== "LH" && hType !== "HL") {
        return false;
      }

      const hBucket = Math.round(h.price / 0.05);

      const breakEvent = bosChochEvents.find(b => {
        const bBucket = Math.round(b.price / 0.05);
        const priceMatch = Math.abs(bBucket - hBucket) <= 1;
        const timeMatch = b.previous_time ? Math.abs(b.previous_time - h.time) <= 7200 : true;
        return priceMatch && timeMatch && b.time > h.time && b.timeframe === h.timeframe;
      });

      return breakEvent ? currentCandleTime >= breakEvent.time : false;
    };

    const findLevelFormationTime = (
      levelPrice: number,
      direction: string,
      eventTime: number,
      timeframe: string
    ): number | undefined => {
      const isBullish = direction?.toUpperCase() === "BULLISH";
      const targetTypes = isBullish ? ["HH", "LH"] : ["LL", "HL"];

      let bestTime: number | undefined;
      let hasCandleMatch = false;

      for (const item of data.structures) {
        const itemType = item.type?.toUpperCase();
        if (targetTypes.includes(itemType) && item.time < eventTime && item.timeframe === timeframe) {
          if (Math.abs(item.price - levelPrice) <= 0.08) {
            const cIdx = lowerBound(item.time);
            const c = data.candles[cIdx];
            const isExactPeak = c && c.time === item.time &&
              (isBullish ? Math.abs(c.high - levelPrice) <= 0.08 : Math.abs(c.low - levelPrice) <= 0.08);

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
    const currentCandleTime = candle.time;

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
            color: isBullish ? "#10b981" : "#ef4444",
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

        const startTime = s.time;
        if (startTime > currentCandleTime) continue;

        const startIdx = lowerBound(startTime + 1);
        const maxIdx = Math.min(startIdx + 20, data.candles.length);

        let endTime = currentCandleTime;
        let broke = false;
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

        if (startTime < endTime) {
          const isHigh = typeUpper === "HH" || typeUpper === "LH";
          const color = isHigh ? "#60a5fa" : "#fb923c";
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

    const filteredLinesToDraw: StructureLineItem[] = [];
    const sortedLines = [...linesToDraw].sort((a, b) => a.startTime - b.startTime);
    for (const line of sortedLines) {
      const isHhOrLl = line.label.startsWith("HH") || line.label.startsWith("LL") ||
        line.label.startsWith("LH") || line.label.startsWith("HL");
      if (isHhOrLl) {
        const lineTypePrefix = line.label.slice(0, 2);
        const hasOlderSameLevel = filteredLinesToDraw.some(existing => {
          const existingTypePrefix = existing.label.slice(0, 2);
          const sameType = existingTypePrefix === lineTypePrefix;
          const samePrice = Math.abs(existing.price - line.price) <= 0.08;
          return sameType && samePrice;
        });
        if (hasOlderSameLevel) {
          continue;
        }
      }
      filteredLinesToDraw.push(line);
    }

    structurePrimitiveRef.current?.setLines(filteredLinesToDraw);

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

    // Update Liquidity Pools primitive (BSL / SSL)
    if (liquidityPoolsPrimitiveRef.current) {
      liquidityPoolsPrimitiveRef.current.setVisible(strategyParams.show_liquidity_pools);
      if (strategyParams.show_liquidity_pools) {
        const pools = calculateLiquidityPools(data.candles, data.structures, candle.time);
        liquidityPoolsPrimitiveRef.current.setLastCandleTime(candle.time);
        liquidityPoolsPrimitiveRef.current.setPools(pools);
      } else {
        liquidityPoolsPrimitiveRef.current.setPools([]);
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
      followReplayPlayhead(chartRef.current);
    }
  }, [strategyParams, processedTradesMemo, llmPositions, useLLMSetup, activePlanner, activeTimeframe]);

  syncPlayheadFullRef.current = syncPlayheadFull;

  // Advance one candle
  const advanceCandle = useCallback((idx: number, data: ReplayData, isBatchIntermediate: boolean = false) => {
    if (idx >= data.candles.length) return idx;

    const candle = data.candles[idx];

    candleSeriesRef.current?.update({
      time: candle.time as any,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    });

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

    if (isBatchIntermediate) {
      return idx + 1;
    }

    syncPlayheadFullRef.current?.(idx, data);
    return idx + 1;
  }, []);

  // Playback controls (requestAnimationFrame delta-time loop)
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

  // Derived
  const totalCandles = replayData?.candles.length ?? 0;
  const progress = totalCandles > 0 ? Math.round((currentIndex / totalCandles) * 100) : 0;
  const isReplayFinished = totalCandles > 0 && currentIndex >= totalCandles;
  const currentCandle = replayData?.candles[Math.max(0, currentIndex - 1)];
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

    for (const t of executedTrades) {
      const entryTs = t.entry_time ?? 0;
      const actualLot = getActualLotSize(t);
      const baseLot = strategyParams.lot_override > 0 ? strategyParams.lot_override : actualLot;
      const entryPriceVal = t.entry_price ?? 0;
      const ratio = (strategyParams.use_price_ratio_scaling && strategyParams.base_reference_price > 0 && entryPriceVal > 0)
        ? entryPriceVal / strategyParams.base_reference_price
        : 1.0;
      const lotSize = strategyParams.use_price_ratio_scaling
        ? Math.max(0.01, Number((baseLot / ratio).toFixed(2)))
        : baseLot;

      const dynamicLevels = simulateTrailingSLTP(t, replayData.candles, simTime, replayData.structures, strategyParams);
      const activePos = activePositions?.find(p => String(p.ticket) === String(t.ticket));
      const isClosed = activePos ? activePos.is_closed : dynamicLevels.isClosedSimulated;
      const exitPrice = activePos ? activePos.current_price : (isClosed ? (dynamicLevels.exitPriceSimulated ?? entryPriceVal) : (replayData.candles[replayData.candles.length - 1]?.close ?? entryPriceVal));
      const exitTs = isClosed ? dynamicLevels.exitTimeSimulated : (replayData.candles[replayData.candles.length - 1]?.time ?? entryTs);

      const typeLower = t.type.toLowerCase();
      const entryCandle = replayData.candles.find(c => c.time === entryTs) || replayData.candles.find(c => c.time === (entryTs - 900));
      const entrySpreadPts = (entryCandle?.spread != null && entryCandle.spread > 0) ? entryCandle.spread : 4;
      const spreadCost = (t.spread_cost != null && t.spread_cost > 0)
        ? t.spread_cost
        : Number(((entrySpreadPts * 0.01) * lotSize * 100).toFixed(2));
      const commission = 0.0;
      const swap = t.swap != null && t.swap !== 0
        ? t.swap
        : calculateTradeSwap(entryTs, exitTs ?? entryTs, lotSize, typeLower === "buy");

      let grossProfit = 0;
      if (typeLower === "buy") {
        grossProfit = Number(((exitPrice - entryPriceVal) * lotSize * 100).toFixed(2));
      } else {
        grossProfit = Number(((entryPriceVal - exitPrice) * lotSize * 100).toFixed(2));
      }
      const netProfit = Number((grossProfit - spreadCost - commission + swap).toFixed(2));

      const { latestType, bosCycle } = getEntryStructureInfo(entryTs, replayData.structures, t.type);
      const entryStructure = latestType === "CHOCH" ? "CHoCH" : (bosCycle > 0 ? `BoS_${bosCycle}` : "BoS");

      let closeType = "UNKNOWN";
      const cReason = (dynamicLevels.closeReason as string) ?? "";
      if (cReason === "24H_FORCE") closeType = "24H_FORCE";
      else if (cReason === "PROFIT_TARGET") closeType = "PROFIT_TARGET";
      else if (cReason === "3_BOS_EXIT") closeType = "3_BOS_EXIT";
      else if (isClosed) {
        if (netProfit > 0) {
          closeType = dynamicLevels.expansionCount > 0 ? `HIT_TP${dynamicLevels.expansionCount + 1}` : "HIT_TP1";
        } else {
          closeType = "HIT_SL";
        }
      } else {
        closeType = "OPEN";
      }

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
        "XAUUSD",
        t.type.toUpperCase(),
        entryStructure,
        closeType,
        entryPriceVal.toFixed(2),
        exitPrice.toFixed(2),
        finalSL.toFixed(2),
        finalTP.toFixed(2),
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

    for (const r of rejectedTrades) {
      const entryTs = r.entry_time ?? 0;
      const entryPriceVal = r.entry_price ?? 0;
      const { latestType, bosCycle } = getEntryStructureInfo(entryTs, replayData.structures, r.type);
      const entryStructure = latestType === "CHOCH" ? "CHoCH" : (bosCycle > 0 ? `BoS_${bosCycle}` : "BoS");

      const row = [
        r.ticket,
        "XAUUSD",
        r.type.toUpperCase(),
        entryStructure,
        "REJECTED",
        entryPriceVal.toFixed(2),
        "0.00",
        (r.sl ?? 0).toFixed(2),
        (r.tp ?? 0).toFixed(2),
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

    const csvContent = "data:text/csv;charset=utf-8," + encodeURIComponent(rows.join("\n"));
    const downloadAnchor = document.createElement("a");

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
  }, [replayData, allReplayData, entryFilterParams, strategyParams, useLLMSetup, decisionEngine, activePositions, yearFrom, monthTo, yearTo, symbol]);

  return (
    <div
      className="flex flex-col size-full text-[var(--text-primary)] transition-all duration-300 ease-in-out"
      style={{ background: "var(--bg-page)", paddingLeft: "var(--sidebar-offset, 250px)", transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)", overflow: "hidden" }}
    >
      {/* Header */}
      <div
        className="relative z-30 flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3 border-b backdrop-blur-md bg-[rgba(255,255,255,0.65)] overflow-visible flex-nowrap"
        style={{ borderColor: "rgba(var(--neon-blue-rgb), 0.15)", boxShadow: "0 4px 30px rgba(0,0,0,0.2)" }}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-md text-lg sm:text-xl hover:scale-105 transition-transform duration-200 ease-out shadow-[0_0_15px_rgba(var(--neon-cyan-rgb),0.15)] select-none">
            <Clapperboard size={18} strokeWidth={1.8} aria-hidden="true" className="text-[var(--text-primary)]" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-none mb-0.5 whitespace-nowrap">
              Replay Trades
            </h1>
            <p className="text-[var(--text-tertiary)] text-[10px] sm:text-[11px] whitespace-nowrap">
              Replay historical trades & evaluate strategy
            </p>
          </div>
        </div>

        {/* Filter controls + Playback Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap justify-end min-w-0 shrink-0">
          {replayData && (
            <>
              {/* Playback Control Deck */}
              <div className="inline-flex items-center gap-1 p-0.5 sm:p-1 bg-[rgba(240,247,255,0.7)] border border-blue-200/80 rounded-xl shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.8)]">
                <button
                  onClick={onToggleCutMode}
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

                <button
                  onClick={handlePrev}
                  disabled={isPlaying || currentIndex <= 0}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 disabled:hover:bg-transparent"
                >
                  <Rewind size={12} />
                  <span>Prev</span>
                </button>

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

                <button
                  onClick={handleNext}
                  disabled={isPlaying || currentIndex >= totalCandles}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 disabled:hover:bg-transparent"
                >
                  <SkipForward size={12} />
                  <span>Next</span>
                </button>

                <button
                  onClick={handleStop}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 cursor-pointer text-red-400 hover:text-red-300 hover:bg-red-500/10"
                >
                  <Square size={12} />
                  <span>Stop</span>
                </button>
              </div>

              {/* Speed Selector */}
              <div className="flex items-center gap-1 ml-0.5">
                <CustomSelect
                  value={speed}
                  onChange={(val) => setSpeed(val as any)}
                  options={SPEED_OPTIONS}
                  getLabel={(s) => `${s}`}
                  accent="cyan"
                  className="w-20 text-xs"
                />
              </div>

              {/* Progress Bar */}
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

              {/* Export CSV Button */}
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

              <div className="w-[1px] h-5 bg-[#BFDBFE]/70 self-center mx-0.5" />
            </>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <InstrumentSelector align="right" compact />
              <div className="inline-flex items-center gap-1 p-0.5 sm:p-1 bg-sky-100/40 border border-sky-200/80 rounded-xl shadow-sm">
                {TIMEFRAME_OPTIONS.map((tf) => (
                  <button
                    key={tf}
                    disabled={isLoading}
                    onClick={() => handleTimeframeChange(tf)}
                    className={cn(
                      "px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-xs font-bold transition-all duration-150 active:scale-95 cursor-pointer disabled:opacity-40",
                      tf === activeTimeframe
                        ? "bg-sky-600 text-white shadow-sm border border-sky-600"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                    )}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <Calendar size={14} className="text-[var(--neon-blue,#38bdf8)] animate-pulse hidden xl:inline-block" />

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
                "inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-all duration-200 active:scale-95 outline-none shrink-0 shadow-sm",
                isLoading
                  ? "bg-slate-200 text-slate-500 border-slate-300 cursor-not-allowed opacity-70"
                  : "bg-sky-600 hover:bg-sky-700 text-white border-sky-600 shadow-[0_2px_8px_rgba(2,132,199,0.25)]"
              )}
            >
              {isLoading ? (
                <>
                  <Loader2 size={12} className="animate-spin mr-1.5" />
                  <span>Loading...</span>
                </>
              ) : (
                <span>Load</span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto elegant-scrollbar px-6 py-4 flex flex-col gap-6">
        {/* Theme 09 Sapphire Platinum Sovereign KPI Cards Grid */}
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

        {/* Error */}
        {loadError && (
          <div className="px-4 py-3 rounded bg-red-900/30 border border-red-500/30 text-red-400 text-sm">
            {loadError}
          </div>
        )}

        {/* Empty state */}
        {!replayData && !loadError && (
          <div
            className="flex items-center justify-center flex-col gap-3 text-[var(--text-secondary,#94a3b8)] flex-shrink-0"
            style={{ height: "790px" }}
          >
            <Clapperboard size={44} strokeWidth={1.5} aria-hidden="true" className="opacity-70 mx-auto" />
            <p className="text-sm">Pilih rentang tanggal dan klik <strong>Load</strong> untuk memulai replay.</p>
          </div>
        )}

        {/* Chart */}
        <div className="relative px-4 pt-3 pb-0 flex-shrink-0" style={{ height: "790px", display: replayData ? "block" : "none" }}>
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

          <OriginalPositionPlannerOverlay
            toolbarPos={toolbarPos}
            handleToolbarMouseDown={handleToolbarMouseDown}
            plannerTool={plannerTool}
            onToggleLongTool={onToggleLongTool}
            onToggleShortTool={onToggleShortTool}
            isCutMode={isCutMode}
            onToggleCutMode={onToggleCutMode}
            selectedRrRatio={selectedRrRatio}
            onSelectRrRatio={onSelectRrRatio}
            activePlanner={activePlanner}
            onClearPlanner={onClearPlanner}
            hudCardPos={hudCardPos}
            handleHudMouseDown={handleHudMouseDown}
            togglePlannerType={togglePlannerType}
            snapPlannerStructure={snapPlannerStructure}
            isHudMinimized={isHudMinimized}
            setIsHudMinimized={setIsHudMinimized}
            onClosePlanner={onClosePlanner}
            plannerEntryInput={plannerEntryInput}
            setPlannerEntryInput={setPlannerEntryInput}
            updatePlannerEntry={updatePlannerEntry}
            currentCandle={currentCandle}
            adjustPlannerTPDistance={adjustPlannerTPDistance}
            plannerTpInput={plannerTpInput}
            setPlannerTpInput={setPlannerTpInput}
            updatePlannerTPPrice={updatePlannerTPPrice}
            onSelectPlannerCardRr={onSelectPlannerCardRr}
            initialBalance={strategyParams.initial_balance || 1000}
            adjustPlannerSLDistance={adjustPlannerSLDistance}
            plannerSlInput={plannerSlInput}
            setPlannerSlInput={setPlannerSlInput}
            updatePlannerSLPrice={updatePlannerSLPrice}
            onSetPlannerManualMode={onSetPlannerManualMode}
            updatePlannerRiskAmount={updatePlannerRiskAmount}
            plannerLotInput={plannerLotInput}
            setPlannerLotInput={setPlannerLotInput}
            updatePlannerLot={updatePlannerLot}
            plannerRiskInput={plannerRiskInput}
            setPlannerRiskInput={setPlannerRiskInput}
            dragMode={dragMode}
            hoveredDragTarget={hoveredDragTarget}
            cutHoverInfo={cutHoverInfo}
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
            style={{ background: "rgba(224,237,255,0.6)" }}
          />
        </div>

        {/* Active Positions & LLM Trade Setup Panel */}
        {replayData && (
          <OriginalLlmAndActivePanel
            activePositions={activePositions}
            structures={replayData.structures ?? EMPTY_STRUCTURES}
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
            initialBalance={strategyParams.initial_balance ?? 1000}
          />
        )}

        {/* Strategy Settings & Parameters */}
        {replayData && (
          <OriginalStrategySettingsPanel
            isStrategyPanelOpen={isStrategyPanelOpen}
            setIsStrategyPanelOpen={setIsStrategyPanelOpen}
            entryFilterParams={entryFilterParams}
            setEntryFilterParams={setEntryFilterParams}
            isAutoDecisionActive={isAutoDecisionActive}
            maxBosCycleInput={maxBosCycleInput}
            setMaxBosCycleInput={setMaxBosCycleInput}
            decisionEngine={decisionEngine}
            setDecisionEngine={setDecisionEngine}
            useLLMSetup={useLLMSetup}
            onToggleUseLLMSetup={onToggleUseLLMSetup}
            strategyParams={strategyParams}
            setStrategyParams={setStrategyParams}
            onToggleSupplyDemand={onToggleSupplyDemand}
            onToggleLiquidityPools={onToggleLiquidityPools}
            isMa20Visible={isMa20Visible}
            onToggleMa20={onToggleMa20}
            isMa50Visible={isMa50Visible}
            onToggleMa50={onToggleMa50}
            initialBalanceInput={initialBalanceInput}
            setInitialBalanceInput={setInitialBalanceInput}
            lotSizeInput={lotSizeInput}
            setLotSizeInput={setLotSizeInput}
            profitTargetExitInput={profitTargetExitInput}
            setProfitTargetExitInput={setProfitTargetExitInput}
            initialTpDistInput={initialTpDistInput}
            setInitialTpDistInput={setInitialTpDistInput}
            slSafetyBufferInput={slSafetyBufferInput}
            setSlSafetyBufferInput={setSlSafetyBufferInput}
            minSlDistInput={minSlDistInput}
            setMinSlDistInput={setMinSlDistInput}
            maxSlDistInput={maxSlDistInput}
            setMaxSlDistInput={setMaxSlDistInput}
            trailingDistanceInput={trailingDistanceInput}
            setTrailingDistanceInput={setTrailingDistanceInput}
            tpTriggerInput={tpTriggerInput}
            setTpTriggerInput={setTpTriggerInput}
            tpEkspansiInput={tpEkspansiInput}
            setTpEkspansiInput={setTpEkspansiInput}
            maxEkspansiInput={maxEkspansiInput}
            setMaxEkspansiInput={setMaxEkspansiInput}
            beTriggerInput={beTriggerInput}
            setBeTriggerInput={setBeTriggerInput}
            beBufferInput={beBufferInput}
            setBeBufferInput={setBeBufferInput}
            baseRefPriceInput={baseRefPriceInput}
            setBaseRefPriceInput={setBaseRefPriceInput}
            atrPeriodInput={atrPeriodInput}
            setAtrPeriodInput={setAtrPeriodInput}
            atrSlMultInput={atrSlMultInput}
            setAtrSlMultInput={setAtrSlMultInput}
            atrTpMultInput={atrTpMultInput}
            setAtrTpMultInput={setAtrTpMultInput}
          />
        )}

        {/* Monthly Performance Summary */}
        <OriginalMonthlySummarySection
          monthlyPNL={monthlyPNL}
          monthlySummaryYearFilter={monthlySummaryYearFilter}
          setMonthlySummaryYearFilter={setMonthlySummaryYearFilter}
          monthlySummaryPerformanceFilter={monthlySummaryPerformanceFilter}
          setMonthlySummaryPerformanceFilter={setMonthlySummaryPerformanceFilter}
          isYearDropdownOpen={isYearDropdownOpen}
          setIsYearDropdownOpen={setIsYearDropdownOpen}
          availableYears={AVAILABLE_YEARS}
          handleMonthRowClick={handleMonthRowClick}
          strategyParams={strategyParams}
        />
      </div>

      {/* Loading Progress Modal */}
      <ReplayLoadingModal loadProgress={loadProgress} />

      {/* Transaction Detail Pop-up Modal */}
      <OriginalTransactionDetailModal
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
