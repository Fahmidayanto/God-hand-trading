import { useEffect, useRef, useState, useCallback } from "react";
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
  Play,
  Pause,
  SkipForward,
  Square,
  Loader2,
  Calendar,
  Rewind,
  Clapperboard,
  Ghost,
  Brain,
  Clock3,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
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
import { useSessionZones } from "@/api/mt5_agents";
import { selectSetupExtremeEvents } from "./structure-extremes";
import InstrumentSelector from "./components/InstrumentSelector";
import { useMt5Symbol } from "./useMt5Symbol";
import {
  computePlaybackFrameStep,
  getPlaybackSpeedConfig,
} from "./replay/engine/playbackScheduler";
import type {
  ReplayCandle,
  StructureEvent,
  ReplayData,
  SimFrame,
} from "./simulation/types";
import {
  SPEED_MAP,
  INITIAL_BALANCE,
  MONTHS,
  STRUCTURE_COLORS,
  BASE_URL,
  DEFAULT_STRATEGY_PARAMS,
} from "./simulation/constants";
import {
  getEventCycleInfo,
  getSignalType,
  getRejectReason,
} from "./simulation/engine/simulationEngine";
import { CustomSelect } from "./simulation/components/SimulationPrimitives";
import { SimulationStrategyPanel } from "./simulation/components/SimulationStrategyPanel";
import {
  AgentConsensusPanel,
  ActivePositionsPanel,
  MonthlySummaryPanel,
  SimulationLoadingOverlay,
  MonthlyTradesModal,
  AgentDetailModal,
} from "./simulation/components/SimulationPanels";

export {
  MarketStructure3DVisualizer,
  VetoConsensus3DVisualizer,
  PatternCandle3DVisualizer,
} from "./simulation/components/Simulation3DVisualizers";

// ── API helper ───────────────────────────────────────────────────────────────

const RUST_API_URL = "http://127.0.0.1:8090/api/v1";

async function fetchRustFirst(path: string, fallbackBase: string): Promise<Response> {
  try {
    const res = await fetch(`${RUST_API_URL}${path}`);
    if (res.ok) return res;
  } catch {
    // Fallback to FastAPI when :8090 is offline.
  }
  return fetch(`${fallbackBase}${path}`);
}

async function fetchReplayData(
  yearFrom: number, monthFrom: number,
  yearTo: number, monthTo: number,
  timeframe: string,
  symbol: string = "XAUUSD"
): Promise<ReplayData> {
  const path = `/trading/replay?year_from=${yearFrom}&month_from=${monthFrom}&year_to=${yearTo}&month_to=${monthTo}&timeframe=${timeframe}&symbol=${encodeURIComponent(symbol)}`;
  const res = await fetchRustFirst(path, BASE_URL);
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  return res.json();
}

// ── Component ────────────────────────────────────────────────────────────────

export default function SimulationOfDead() {
  const { symbol } = useMt5Symbol();
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const emaSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<any> | null>(null);
  const structurePrimitiveRef = useRef<StructureLinesPrimitive | null>(null);
  const tradesPrimitiveRef = useRef<TradesOverlayPrimitive | null>(null);
  const sessionZonesPrimitiveRef = useRef<SessionZonesPrimitive | null>(null);
  const candleTimeArrayRef = useRef<number[]>([]);
  const candleTimeMapRef = useRef<Map<number, ReplayCandle>>(new Map());
  const rafIdRef = useRef<number | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const replayDataRef = useRef<ReplayData | null>(null);
  const currentIndexRef = useRef<number>(0);
  const playbackIdxRef = useRef<number>(0);
  const lastSyncedIdxRef = useRef<number>(0);
  const syncPlayheadFullRef = useRef<((idx: number, data: ReplayData) => void) | null>(null);

  // ── Filter state
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const [dbMonths, setDbMonths] = useState<{ year: number; month: number }[]>([]);
  const [yearFrom, setYearFrom] = useState(currentYear);
  const [monthFrom, setMonthFrom] = useState(1);
  const [yearTo, setYearTo] = useState(currentYear);
  const [monthTo, setMonthTo] = useState(currentMonth);
  const [activeTimeframe, setActiveTimeframe] = useState("M15");

  const [replayData, setReplayData] = useState<ReplayData | null>(null);
  replayDataRef.current = replayData;
  const [allReplayData, setAllReplayData] = useState<Record<string, ReplayData>>({});
  const [orchestratorEnabled, setOrchestratorEnabled] = useState<boolean>(true);
  const [simSignals, setSimSignals] = useState<any[]>([]);
  const [agentTrades, setAgentTrades] = useState<any[]>([]);
  const [simMetrics, setSimMetrics] = useState<any | null>(null);
  const [simFrames, setSimFrames] = useState<SimFrame[]>([]);
  const [simError, setSimError] = useState<string | null>(null);
  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [simFramesMap, setSimFramesMap] = useState<Record<string, SimFrame>>({});
  const [isFrameLoading, setIsFrameLoading] = useState<boolean>(false);
  const isFrameLoadingRef = useRef<boolean>(false);
  useEffect(() => {
    isFrameLoadingRef.current = isFrameLoading;
  }, [isFrameLoading]);
  const [activeFrame, setActiveFrame] = useState<SimFrame | null>(null);
  const activeFrameAbortControllerRef = useRef<AbortController | null>(null);
  // ponytail: limit concurrent simulate-event fetches — drop excess, not queue
  const activeSimFetchesRef = useRef<number>(0);
  const pendingSimTimesRef = useRef<Set<string>>(new Set());
  const completedSimTimesRef = useRef<Set<string>>(new Set());
  const MAX_SIM_FETCHES = 3;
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

  // ── Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [speed, setSpeed] = useState<string>("1x");

  // ── Strategy params state
  const [strategyParams, setStrategyParams] = useState({ ...DEFAULT_STRATEGY_PARAMS });
  const [vetoMode, setVetoMode] = useState<"hard" | "soft" | "none">("hard");
  const [allowChochEntry, setAllowChochEntry] = useState(false);
  const [allowBosCycle1, setAllowBosCycle1] = useState(true);
  const [allowBosCycle2, setAllowBosCycle2] = useState(false);
  const [allowBosCycle3Plus, setAllowBosCycle3Plus] = useState(false);
  const [force24hClose, setForce24hClose] = useState(false);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [scenarioName, setScenarioName] = useState("");
  const [isStrategyPanelOpen, setIsStrategyPanelOpen] = useState(false);

  // Running stats
  const [runningProfit, setRunningProfit] = useState(0);
  const [tradeStats, setTradeStats] = useState({ total: 0, wins: 0, losses: 0 });
  const [activePositions, setActivePositions] = useState<any[]>([]);

  // Monthly summary stats
  const [monthlyPNL, setMonthlyPNL] = useState<any[]>([]);
  const [monthlySummaryYearFilter, setMonthlySummaryYearFilter] = useState<string>("2026");
  const [monthlySummaryPerformanceFilter, setMonthlySummaryPerformanceFilter] = useState<string>("all");
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState("");
  const [isLoadingTrades, setIsLoadingTrades] = useState(false);
  const [selectedMonthTrades, setSelectedMonthTrades] = useState<any[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<any>(null);
  const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
  const [selectedPattern, setSelectedPattern] = useState<any>(null);
  const [patternCandles, setPatternCandles] = useState<any[]>([]);
  const [patternStructures, setPatternStructures] = useState<any[]>([]);
  const [patternCandlesLoading, setPatternCandlesLoading] = useState(false);
  const [patternSort, setPatternSort] = useState<{ key: string; dir: "asc" | "desc" }>({ key: "similarity", dir: "desc" });

  // Stable UI callbacks for memoized child panels
  const closeAgentModal = useCallback(() => {
    setIsAgentModalOpen(false);
    setSelectedPattern(null);
  }, []);
  const togglePatternSort = useCallback((key: string) => {
    setPatternSort(prev => (prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
  }, []);
  const handleSelectAgent = useCallback((agent: any) => {
    setSelectedAgent(agent);
    setIsAgentModalOpen(true);
  }, []);
  const toggleStrategyPanel = useCallback(() => setIsStrategyPanelOpen(p => !p), []);
  const toggleChochEntry = useCallback(() => setAllowChochEntry(p => !p), []);
  const toggleBosCycle1 = useCallback(() => setAllowBosCycle1(p => !p), []);
  const toggleBosCycle2 = useCallback(() => setAllowBosCycle2(p => !p), []);
  const toggleBosCycle3Plus = useCallback(() => setAllowBosCycle3Plus(p => !p), []);
  const toggleForce24hClose = useCallback(() => setForce24hClose(p => !p), []);
  const handleChangeVetoMode = useCallback((mode: "hard" | "soft" | "none") => setVetoMode(mode), []);
  const toggleYearDropdown = useCallback(() => setIsYearDropdownOpen(prev => !prev), []);
  const closeYearDropdown = useCallback(() => setIsYearDropdownOpen(false), []);
  const closeMonthlyModal = useCallback(() => setIsModalOpen(false), []);

  useEffect(() => {
    if (!isAgentModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAgentModal();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeAgentModal, isAgentModalOpen]);

  // ── Fetch OHLC window + nearby BOS/CHoCH/HH/LL structures for the pattern-detail popup ──
  useEffect(() => {
    if (!selectedPattern) {
      setPatternCandles([]);
      setPatternStructures([]);
      return;
    }
    let cancelled = false;
    setPatternCandlesLoading(true);
    const params = new URLSearchParams({
      timestamp: selectedPattern.timestamp ?? "",
      timeframe: selectedPattern.timeframe ?? "M15",
      symbol,
    });

    fetchRustFirst(`/trading/pattern-candles?${params.toString()}`, BASE_URL)
      .then(res => (res.ok ? res.json() : Promise.reject(res.status)))
      .then(data => {
        if (cancelled) return;
        setPatternCandles(data.candles ?? []);
        setPatternStructures(data.structures ?? []);
      })
      .catch(() => {
        if (cancelled) return;
        setPatternCandles([]);
        setPatternStructures([]);
      })
      .finally(() => {
        if (!cancelled) setPatternCandlesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedPattern, symbol]);

  // Session zones for replay chart
  const fromDateStr = `${yearFrom}-${String(monthFrom).padStart(2, "0")}-01`;
  const { data: sessionZonesData } = useSessionZones(fromDateStr, symbol);
  useEffect(() => {
    const primitive = sessionZonesPrimitiveRef.current;
    if (!primitive) return;
    const isIntraday = activeTimeframe === "M15" || activeTimeframe === "H1";
    primitive.setVisible(isIntraday);
    if (!sessionZonesData?.zones?.length) return;
    const boxes: SessionZoneBox[] = sessionZonesData.zones.map((z) => ({
      start: z.start_time,
      end: z.end_time,
      session: z.session,
      open: z.status === "OPEN",
    }));
    primitive.setBoxes(boxes);
  }, [sessionZonesData, activeTimeframe]);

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

    // 3. Update structure markers
    if (limit > 0) {
      const lastCandle = data.candles[limit - 1];
      const markers: any[] = [];
      for (const s of data.structures) {
        if (s.time <= lastCandle.time) {
          const color = STRUCTURE_COLORS[s.type?.toUpperCase()] ?? "#94a3b8";
          const typeUpper = s.type?.toUpperCase() ?? "";
          const dirLower = s.direction?.toLowerCase() ?? "";

          let position: "aboveBar" | "belowBar";
          if (typeUpper === "HH" || typeUpper === "LH") {
            position = "aboveBar";
          } else if (typeUpper === "HL" || typeUpper === "LL") {
            position = "belowBar";
          } else {
            position = dirLower.includes("bear") ? "aboveBar" : "belowBar";
          }

          markers.push({
            time: s.time as any,
            position,
            color,
            shape: "arrowDown",
            text: typeUpper,
          });
        }
      }

      // Orchestrator simulation signals
      for (const sig of simSignals) {
        if (sig.time <= lastCandle.time) {
          const isBuy = sig.signal === "BUY";
          markers.push({
            time: sig.time as any,
            position: isBuy ? "belowBar" : "aboveBar",
            color: isBuy ? "#22c55e" : "#ef4444",
            shape: isBuy ? "arrowUp" : "arrowDown",
            text: sig.signal,
            size: 1,
          });
        }
      }

      markersPluginRef.current?.setMarkers(markers);
    } else {
      markersPluginRef.current?.setMarkers([]);
      structurePrimitiveRef.current?.setLines([]);
      tradesPrimitiveRef.current?.setTrades([]);
    }
  }, [simSignals]);

  const stopPlayback = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    isPlayingRef.current = false;
    setIsPlaying(false);
  }, []);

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
    playbackIdxRef.current = 0;
    lastSyncedIdxRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions([]);
    setAgentTrades([]);
    setSimFramesMap({});
    setIsFrameLoading(false);
    setActiveFrame(null);
    completedSimTimesRef.current.clear();
    pendingSimTimesRef.current.clear();
    if (activeFrameAbortControllerRef.current) {
      activeFrameAbortControllerRef.current.abort();
      activeFrameAbortControllerRef.current = null;
    }

    // Clear backend replay cache and delete simulation decisions for the selected year range when stop is clicked
    fetch(`${RUST_API_URL}/trading/replay/clear-cache?year_from=${yearFrom}&year_to=${yearTo}&symbol=${encodeURIComponent(symbol)}`, { method: "POST" })
      .catch(() => fetch(`${BASE_URL}/trading/replay/clear-cache?year_from=${yearFrom}&year_to=${yearTo}&symbol=${encodeURIComponent(symbol)}`, { method: "POST" }))
      .catch(err => console.error("Failed to clear replay cache:", err));

    if (replayData) {
      setChartDataToIndex(0, replayData);
    } else {
      // Clear chart series
      candleSeriesRef.current?.setData([]);
      emaSeriesRef.current?.setData([]);
      structurePrimitiveRef.current?.setLines([]);
      tradesPrimitiveRef.current?.setTrades([]);
    }
  }, [stopPlayback, replayData, setChartDataToIndex, yearFrom, yearTo, symbol]);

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

  // ── Init chart ───────────────────────────────────────────────────────────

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
      timeScale: { borderColor: "rgba(100,116,139,0.2)", timeVisible: true, secondsVisible: false },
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

    // Init session zones primitive
    try {
      const sessionPrimitive = new SessionZonesPrimitive();
      (candleSeriesRef.current as any).attachPrimitive(sessionPrimitive);
      sessionZonesPrimitiveRef.current = sessionPrimitive;
    } catch (e) {
      console.warn("Could not attach session zones primitive in replay:", e);
    }

    emaSeriesRef.current = chart.addSeries(LineSeries, {
      color: "#facc15",
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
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

  // Cancel playback if symbol changes
  useEffect(() => {
    stopPlayback();
  }, [symbol, stopPlayback]);

  // ── Fetch Available Months ───────────────────────────────────────────────
  useEffect(() => {
    const loadMonths = async () => {
      try {
        const res = await fetchRustFirst(`/trading/replay/months?symbol=${encodeURIComponent(symbol)}`, BASE_URL);
        if (res.ok) {
          const data = await res.json();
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
        console.error("Failed to load available months:", e);
      }
    };
    loadMonths();
  }, [symbol]);

  // Load Monthly Performance Summary on mount
  useEffect(() => {
    const loadMonthlyPNL = async () => {
      try {
        const response = await fetchRustFirst(`/performance/monthly-pnl?symbol=${encodeURIComponent(symbol)}`, BASE_URL);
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

  // Load saved scenarios on mount
  useEffect(() => {
    fetchRustFirst(`/scenarios`, BASE_URL)
      .then(r => r.ok ? r.json() : [])
      .then(setScenarios)
      .catch(() => { });
  }, []);

  // Reset simulation cache and playback when parameters change
  useEffect(() => {
    stopPlayback();
    if (activeFrameAbortControllerRef.current) {
      activeFrameAbortControllerRef.current.abort();
      activeFrameAbortControllerRef.current = null;
    }
    setSimFramesMap({});
    setActiveFrame(null);
    setSimSignals([]);
    setAgentTrades([]);
    completedSimTimesRef.current.clear();
    pendingSimTimesRef.current.clear();
    playbackIdxRef.current = 0;
    lastSyncedIdxRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
  }, [vetoMode, allowChochEntry, allowBosCycle1, allowBosCycle2, allowBosCycle3Plus, force24hClose, stopPlayback]);

  // Re-simulate active positions and chart markers whenever strategy parameters change
  useEffect(() => {
    if (isPlaying) return; // Bypass re-simulation while replay is playing to prevent screen flickering glitch
    if (!replayData || currentIndex === 0) return;
    const activeIdx = Math.max(0, currentIndex - 1);
    const candle = replayData.candles[activeIdx];
    if (!candle) return;

    let profit = 0;
    let total = 0;
    let wins = 0;
    let losses = 0;
    const activePosList: any[] = [];

    for (const t of agentTrades) {
      const entryTs = t.entry_time ?? 0;
      if (entryTs <= candle.time) {
        if (t.status === "Rejected" || t.type === "REJECTED" || t.type === "HOLD") {
          activePosList.push({
            ticket: t.ticket,
            type: t.type,
            lot_size: t.lot_size || 0.0,
            entry_price: t.entry_price,
            current_price: t.entry_price,
            sl: null,
            tp: null,
            original_sl: null,
            original_tp: null,
            status: "Rejected",
            pnl: 0,
            be_trigger_price: null,
            is_be_active: false,
            tp_trigger_price: null,
            is_tp_maxed: false,
            signal_type: t.signal_type,
            reject_reason: t.reject_reason,
            reject_detail: t.reject_detail,
            entry_time: t.entry_time,
          });
          continue;
        }
        total++;
        const typeLower = t.type.toLowerCase();
        const lotSize = t.lot_size;
        const entryPrice = t.entry_price;
        const slPrice = t.sl;
        const tpPrice = t.tp;

        // Check candles since entryTs up to current candle.time
        const activeCandles = (replayData?.candles ?? []).filter(c => c.time >= entryTs && c.time <= candle.time);

        let isClosed = false;
        let exitPrice = null;
        let exitTime = null;
        let tradeProfit = 0;

        for (const c of activeCandles) {
          // Force 24h Close
          if (force24hClose && (c.time - entryTs) >= 86400) {
            isClosed = true;
            exitPrice = c.close;
            exitTime = c.time;
            break;
          }

          if (typeLower === "buy") {
            if (slPrice !== null && c.low <= slPrice) {
              isClosed = true;
              exitPrice = slPrice;
              exitTime = c.time;
              break;
            }
            if (tpPrice !== null && c.high >= tpPrice) {
              isClosed = true;
              exitPrice = tpPrice;
              exitTime = c.time;
              break;
            }
          } else {
            if (slPrice !== null && c.high >= slPrice) {
              isClosed = true;
              exitPrice = slPrice;
              exitTime = c.time;
              break;
            }
            if (tpPrice !== null && c.low <= tpPrice) {
              isClosed = true;
              exitPrice = tpPrice;
              exitTime = c.time;
              break;
            }
          }
        }

        if (isClosed && exitTime !== null) {
          // Closed trade
          if (typeLower === "buy") {
            tradeProfit = ((exitPrice ?? entryPrice) - entryPrice) * lotSize * 100;
          } else {
            tradeProfit = (entryPrice - (exitPrice ?? entryPrice)) * lotSize * 100;
          }
          profit += tradeProfit;
          if (tradeProfit > 0) wins++;
          else losses++;

          // ponytail: keep closed trades in list with status flag, don't drop on close
          activePosList.push({
            ticket: t.ticket,
            type: t.type,
            lot_size: lotSize,
            entry_price: entryPrice,
            current_price: exitPrice ?? entryPrice,
            sl: slPrice,
            tp: tpPrice,
            original_sl: slPrice,
            original_tp: tpPrice,
            status: tradeProfit >= 0 ? "Closed - Win" : "Closed - Loss",
            pnl: tradeProfit,
            be_trigger_price: null,
            is_be_active: false,
            tp_trigger_price: null,
            is_tp_maxed: false,
            signal_type: t.signal_type,
            reject_reason: t.reject_reason,
            reject_detail: t.reject_detail,
            entry_time: t.entry_time,
          });
        } else {
          // Open trade (active position)
          const currentClose = candle.close;
          let floatingPnL = 0;
          if (typeLower === "buy") {
            floatingPnL = (currentClose - entryPrice) * lotSize * 100;
          } else {
            floatingPnL = (entryPrice - currentClose) * lotSize * 100;
          }
          profit += floatingPnL;

          activePosList.push({
            ticket: t.ticket,
            type: t.type,
            lot_size: lotSize,
            entry_price: entryPrice,
            current_price: currentClose,
            sl: slPrice,
            tp: tpPrice,
            original_sl: slPrice,
            original_tp: tpPrice,
            status: "Running",
            pnl: floatingPnL,
            be_trigger_price: null,
            is_be_active: false,
            tp_trigger_price: null,
            is_tp_maxed: false,
            signal_type: t.signal_type,
            reject_reason: t.reject_reason,
            reject_detail: t.reject_detail,
            entry_time: t.entry_time,
          });
        }
      }
    }

    setRunningProfit(profit);
    setTradeStats({ total, wins, losses });
    setActivePositions(activePosList);

    // Also update chart markers
    if (tradesPrimitiveRef.current) {
      tradesPrimitiveRef.current.setTimeframe(activeTimeframe);
      const mapped = agentTrades
        .filter(t => (t.entry_time ?? 0) <= candle.time)
        .map(t => {
          const entryTs = t.entry_time ?? 0;
          const typeLower = t.type.toLowerCase();
          const lotSize = t.lot_size;
          const entryPrice = t.entry_price;
          const slPrice = t.sl;
          const tpPrice = t.tp;

          // Check if closed at or before candle.time
          const activeCandles = (replayData?.candles ?? []).filter(c => c.time >= entryTs && c.time <= candle.time);
          let isClosed = false;
          let exitPrice = null;
          let exitTime = null;
          let finalProfit = 0;

          for (const c of activeCandles) {
            // Force 24h Close
            if (force24hClose && (c.time - entryTs) >= 86400) {
              isClosed = true;
              exitPrice = c.close;
              exitTime = c.time;
              break;
            }

            if (typeLower === "buy") {
              if (slPrice !== null && c.low <= slPrice) {
                isClosed = true;
                exitPrice = slPrice;
                exitTime = c.time;
                break;
              }
              if (tpPrice !== null && c.high >= tpPrice) {
                isClosed = true;
                exitPrice = tpPrice;
                exitTime = c.time;
                break;
              }
            } else {
              if (slPrice !== null && c.high >= slPrice) {
                isClosed = true;
                exitPrice = slPrice;
                exitTime = c.time;
                break;
              }
              if (tpPrice !== null && c.low <= tpPrice) {
                isClosed = true;
                exitPrice = tpPrice;
                exitTime = c.time;
                break;
              }
            }
          }

          if (isClosed && exitTime !== null) {
            if (typeLower === "buy") {
              finalProfit = ((exitPrice ?? entryPrice) - entryPrice) * lotSize * 100;
            } else {
              finalProfit = (entryPrice - (exitPrice ?? entryPrice)) * lotSize * 100;
            }
          }

          return {
            type: t.type,
            entry_price: entryPrice,
            sl: slPrice,
            tp: tpPrice,
            profit: finalProfit,
            entry_time_ts: entryTs,
            exit_time_ts: isClosed ? exitTime : null,
          };
        });
      tradesPrimitiveRef.current.setTrades(mapped);
    }
  }, [strategyParams, replayData, currentIndex, agentTrades, activeTimeframe, force24hClose, isPlaying]);

  // ── Load Data ────────────────────────────────────────────────────────────

  const handleLoad = useCallback(async () => {
    stopPlayback();
    setIsLoading(true);
    setLoadError(null);
    playbackIdxRef.current = 0;
    lastSyncedIdxRef.current = 0;
    currentIndexRef.current = 0;
    setCurrentIndex(0);
    setRunningProfit(0);
    setTradeStats({ total: 0, wins: 0, losses: 0 });
    setActivePositions([]);

    // Clear chart
    candleSeriesRef.current?.setData([]);
    emaSeriesRef.current?.setData([]);
    structurePrimitiveRef.current?.setLines([]);
    tradesPrimitiveRef.current?.setTrades([]);

    // Initialize progress bar simulation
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

      // Transition to 100% complete
      setLoadProgress({
        visible: true,
        percent: 100,
        step: "Complete!",
      });

      // Brief delay to let the user see the complete state
      await new Promise(resolve => setTimeout(resolve, 300));

      const loadedDataMap: Record<string, ReplayData> = {};
      timeframes.forEach((tf, idx) => {
        loadedDataMap[tf] = results[idx];
      });
      setAllReplayData(loadedDataMap);

      // Default load activeTimeframe data into active display
      const currentData = loadedDataMap[activeTimeframe];
      if (currentData) {
        replayDataRef.current = currentData;
        setReplayData(currentData);
        candleTimeArrayRef.current = currentData.candles.map(c => c.time);
        const map = new Map<number, ReplayCandle>();
        currentData.candles.forEach(c => map.set(c.time, c));
        candleTimeMapRef.current = map;
      }

      // Close the "Loading Replay Data" popup as soon as replay data is ready.
      // The orchestrator simulation below runs independently (see simLoading),
      // so a slow/large simulation must NOT block the popup from closing.
      setLoadProgress(prev => ({ ...prev, visible: false }));

      setSimFramesMap({});
      setActiveFrame(null);
      setIsFrameLoading(false);
      if (activeFrameAbortControllerRef.current) {
        activeFrameAbortControllerRef.current.abort();
        activeFrameAbortControllerRef.current = null;
      }
      setSimSignals([]);
      setAgentTrades([]);
      setSimMetrics(null);
      setSimFrames([]);
      setSimError(null);
    } catch (err: unknown) {
      clearInterval(interval);
      setLoadError(err instanceof Error ? err.message : "Gagal memuat data");
      setSimSignals([]);
      setAgentTrades([]);
      setSimMetrics(null);
      setSimFrames([]);
      setSimFramesMap({});
      setActiveFrame(null);
      setIsFrameLoading(false);
    } finally {
      setIsLoading(false);
      setLoadProgress(prev => ({ ...prev, visible: false }));
    }
  }, [yearFrom, monthFrom, yearTo, monthTo, activeTimeframe, orchestratorEnabled, symbol, stopPlayback]);

  const handleTimeframeChange = useCallback((tf: string) => {
    stopPlayback();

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
      replayDataRef.current = newData;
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
      playbackIdxRef.current = newIndex;
      lastSyncedIdxRef.current = newIndex;
      currentIndexRef.current = newIndex;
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
      const response = await fetchRustFirst(`/performance/backtest/monthly-trades?symbol=${encodeURIComponent(symbol)}&year=${year}&month=${monthNum}`, apiUrl);
      if (response.ok) {
        const result = await response.json();
        setSelectedMonthTrades(result.data || []);
      }
    } catch (error) {
      console.error("Error loading monthly trades:", error);
    } finally {
      setIsLoadingTrades(false);
    }
  }, [symbol]);

  // ── Full playhead sync (markers, structure lines, trade overlay, running stats) ──

  const syncPlayheadFull = useCallback((idx: number, data: ReplayData) => {
    if (idx < 0 || idx >= data.candles.length) return;
    const candle = data.candles[idx];

    // Update structure markers — all events up to this candle
    const markers: any[] = [];
    for (const s of data.structures) {
      if (s.time <= candle.time) {
        const color = STRUCTURE_COLORS[s.type?.toUpperCase()] ?? "#94a3b8";
        const typeUpper = s.type?.toUpperCase() ?? "";
        const dirLower = s.direction?.toLowerCase() ?? "";

        // HH/LH → at the high (aboveBar), HL/LL → at the low (belowBar)
        // CHoCH/BOS → bearish = aboveBar, bullish = belowBar
        let position: "aboveBar" | "belowBar";
        if (typeUpper === "HH" || typeUpper === "LH") {
          position = "aboveBar";
        } else if (typeUpper === "HL" || typeUpper === "LL") {
          position = "belowBar";
        } else {
          // CHoCH, BOS — use direction field
          position = dirLower.includes("bear") ? "aboveBar" : "belowBar";
        }

        markers.push({
          time: s.time as any,
          position,
          color,
          shape: "circle",
          text: "", // Remove text label completely to avoid layout clutter
          size: 0.6,
        });
      }
    }

    // Orchestrator simulation signals
    for (const sig of simSignals) {
      if (sig.time <= candle.time) {
        const isBuy = sig.signal === "BUY";
        markers.push({
          time: sig.time as any,
          position: isBuy ? "belowBar" : "aboveBar",
          color: isBuy ? "#22c55e" : "#ef4444",
          shape: isBuy ? "arrowUp" : "arrowDown",
          text: sig.signal,
          size: 1,
        });
      }
    }

    markersPluginRef.current?.setMarkers(markers);

    // Update structure lines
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

    // Pre-build a list of BOS/CHOCH events in the dataset to find breaks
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

      // Find if there is a BOS/CHOCH event that breaks this HH/LL level
      const breakEvent = bosChochEvents.find(b => {
        const bBucket = Math.round(b.price / 0.05);
        const priceMatch = Math.abs(bBucket - hBucket) <= 1;
        const timeMatch = b.previous_time ? Math.abs(b.previous_time - h.time) <= 7200 : true;
        return priceMatch && timeMatch && b.time > h.time && b.timeframe === h.timeframe;
      });

      // It is broken if the playhead has reached the break time
      return breakEvent ? currentCandleTime >= breakEvent.time : false;
    };

    // Helper: find when a price level was first formed in HH/LL data.
    const findLevelFormationTime = (
      levelPrice: number,
      direction: string, // 'BULLISH' or 'BEARISH'
      eventTime: number,
      timeframe: string
    ): number | undefined => {
      const isBullish = direction?.toUpperCase() === "BULLISH";
      const targetTypes = isBullish ? ["HH", "LH"] : ["LL", "HL"];

      let matchTime: number | undefined;
      for (const item of data.structures) {
        const itemType = item.type?.toUpperCase();
        if (targetTypes.includes(itemType) && item.time < eventTime && item.timeframe === timeframe) {
          // Check price with 0.08 tolerance
          if (Math.abs(item.price - levelPrice) <= 0.08) {
            if (matchTime === undefined || item.time < matchTime) {
              matchTime = item.time;
            }
          }
        }
      }
      return matchTime;
    };

    const linesToDraw: StructureLineItem[] = [];
    const currentCandleTime = candle.time;
    const formedStructures = data.structures.filter(s => s.time <= currentCandleTime);
    const visibleStructureEvents = selectSetupExtremeEvents(formedStructures);

    for (const s of data.structures) {
      const typeUpper = s.type?.toUpperCase() ?? "";
      const dirUpper = s.direction?.toUpperCase() ?? "";
      const isBullish = dirUpper === "BULLISH";

      if (typeUpper === "BOS" || typeUpper === "CHOCH") {
        // Only draw BOS/CHOCH line after the breakout has actually occurred at this playhead
        if (currentCandleTime < s.time) {
          continue;
        }

        const levelFormationTime = findLevelFormationTime(s.price, s.direction, s.time, s.timeframe);
        const startTime = levelFormationTime ?? s.previous_time ?? (s.time - 900);
        let endTime = s.time;

        // Cap or stop line if crossed/broken by any candle close before endTime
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
        if (!visibleStructureEvents.has(s)) {
          continue;
        }

        // Skip HH/LL line drawing if it has already been broken by a BOS/CHOCH event at this playhead
        if (isLevelBrokenAtPlayhead(s, currentCandleTime)) {
          continue;
        }

        const startTime = s.time;
        if (startTime > currentCandleTime) continue; // Point not yet formed

        // Cap at 20 candles after formation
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

    // Filter linesToDraw to only keep the oldest HH/LL line when multiple exist in the same price range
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

    // Update trades overlay
    if (tradesPrimitiveRef.current) {
      const entries: TradeOverlayEntry[] = agentTrades
        .filter(t => (t.entry_time ?? 0) <= candle.time)
        .map(t => {
          const entryTs = t.entry_time ?? 0;
          const typeLower = t.type.toLowerCase();
          const lotSize = t.lot_size;
          const entryPrice = t.entry_price;
          const slPrice = t.sl;
          const tpPrice = t.tp;

          // Check if closed at or before candle.time
          const activeCandles = (replayData?.candles ?? []).filter(c => c.time >= entryTs && c.time <= candle.time);
          let isClosed = false;
          let exitPrice = null;
          let exitTime = null;
          let finalProfit = 0;

          for (const c of activeCandles) {
            // Force 24h Close
            if (force24hClose && (c.time - entryTs) >= 86400) {
              isClosed = true;
              exitPrice = c.close;
              exitTime = c.time;
              break;
            }

            if (typeLower === "buy") {
              if (slPrice !== null && c.low <= slPrice) {
                isClosed = true;
                exitPrice = slPrice;
                exitTime = c.time;
                break;
              }
              if (tpPrice !== null && c.high >= tpPrice) {
                isClosed = true;
                exitPrice = tpPrice;
                exitTime = c.time;
                break;
              }
            } else {
              if (slPrice !== null && c.high >= slPrice) {
                isClosed = true;
                exitPrice = slPrice;
                exitTime = c.time;
                break;
              }
              if (tpPrice !== null && c.low <= tpPrice) {
                isClosed = true;
                exitPrice = tpPrice;
                exitTime = c.time;
                break;
              }
            }
          }

          if (isClosed && exitTime !== null) {
            if (typeLower === "buy") {
              finalProfit = ((exitPrice ?? entryPrice) - entryPrice) * lotSize * 100;
            } else {
              finalProfit = (entryPrice - (exitPrice ?? entryPrice)) * lotSize * 100;
            }
          }

          return {
            type: t.type,
            entry_price: entryPrice,
            sl: slPrice,
            tp: tpPrice,
            profit: finalProfit,
            entry_time_ts: entryTs,
            exit_time_ts: isClosed ? exitTime : null,
          };
        });
      tradesPrimitiveRef.current.setTrades(entries);
      tradesPrimitiveRef.current.setLastCandleTime(candle.time);
      tradesPrimitiveRef.current.setTimeframe(activeTimeframe);
    }

    // Track running trade stats
    let profit = 0;
    let total = 0;
    let wins = 0;
    let losses = 0;
    const activePosList: any[] = [];
    for (const t of agentTrades) {
      const entryTs = t.entry_time ?? 0;
      if (entryTs <= candle.time) {
        if (t.status === "Rejected" || t.type === "REJECTED" || t.type === "HOLD") {
          activePosList.push({
            ticket: t.ticket,
            type: t.type,
            lot_size: t.lot_size || 0.0,
            entry_price: t.entry_price,
            current_price: t.entry_price,
            sl: null,
            tp: null,
            original_sl: null,
            original_tp: null,
            status: "Rejected",
            pnl: 0,
            be_trigger_price: null,
            is_be_active: false,
            tp_trigger_price: null,
            is_tp_maxed: false,
            signal_type: t.signal_type,
            reject_reason: t.reject_reason,
            reject_detail: t.reject_detail,
            entry_time: t.entry_time,
          });
          continue;
        }
        total++;
        const typeLower = t.type.toLowerCase();
        const lotSize = t.lot_size;
        const entryPrice = t.entry_price;
        const slPrice = t.sl;
        const tpPrice = t.tp;

        // Check candles since entryTs up to current candle.time
        const activeCandles = (replayData?.candles ?? []).filter(c => c.time >= entryTs && c.time <= candle.time);

        let isClosed = false;
        let exitPrice = null;
        let exitTime = null;
        let tradeProfit = 0;

        for (const c of activeCandles) {
          if (typeLower === "buy") {
            if (slPrice !== null && c.low <= slPrice) {
              isClosed = true;
              exitPrice = slPrice;
              exitTime = c.time;
              break;
            }
            if (tpPrice !== null && c.high >= tpPrice) {
              isClosed = true;
              exitPrice = tpPrice;
              exitTime = c.time;
              break;
            }
          } else {
            if (slPrice !== null && c.high >= slPrice) {
              isClosed = true;
              exitPrice = slPrice;
              exitTime = c.time;
              break;
            }
            if (tpPrice !== null && c.low <= tpPrice) {
              isClosed = true;
              exitPrice = tpPrice;
              exitTime = c.time;
              break;
            }
          }
        }

        if (isClosed && exitTime !== null) {
          // Closed trade
          if (typeLower === "buy") {
            tradeProfit = ((exitPrice ?? entryPrice) - entryPrice) * lotSize * 100;
          } else {
            tradeProfit = (entryPrice - (exitPrice ?? entryPrice)) * lotSize * 100;
          }
          profit += tradeProfit;
          if (tradeProfit > 0) wins++;
          else losses++;

          // ponytail: keep closed trades in list with status flag, don't drop on close
          activePosList.push({
            ticket: t.ticket,
            type: t.type,
            lot_size: lotSize,
            entry_price: entryPrice,
            current_price: exitPrice ?? entryPrice,
            sl: slPrice,
            tp: tpPrice,
            original_sl: slPrice,
            original_tp: tpPrice,
            status: tradeProfit >= 0 ? "Closed - Win" : "Closed - Loss",
            pnl: tradeProfit,
            be_trigger_price: null,
            is_be_active: false,
            tp_trigger_price: null,
            is_tp_maxed: false,
            signal_type: t.signal_type,
            reject_reason: t.reject_reason,
            reject_detail: t.reject_detail,
            entry_time: t.entry_time,
          });
        } else {
          // Open trade (active position)
          const currentClose = candle.close;
          let floatingPnL = 0;
          if (typeLower === "buy") {
            floatingPnL = (currentClose - entryPrice) * lotSize * 100;
          } else {
            floatingPnL = (entryPrice - currentClose) * lotSize * 100;
          }
          profit += floatingPnL;

          activePosList.push({
            ticket: t.ticket,
            type: t.type,
            lot_size: lotSize,
            entry_price: entryPrice,
            current_price: currentClose,
            sl: slPrice,
            tp: tpPrice,
            original_sl: slPrice,
            original_tp: tpPrice,
            status: "Running",
            pnl: floatingPnL,
            be_trigger_price: null,
            is_be_active: false,
            tp_trigger_price: null,
            is_tp_maxed: false,
            signal_type: t.signal_type,
            reject_reason: t.reject_reason,
            reject_detail: t.reject_detail,
            entry_time: t.entry_time,
          });
        }
      }
    }
    setRunningProfit(profit);
    setTradeStats({ total, wins, losses });
    setActivePositions(activePosList);
  }, [strategyParams, simSignals, agentTrades, replayData, force24hClose, activeTimeframe]);

  syncPlayheadFullRef.current = syncPlayheadFull;

  // ── Advance one candle ───────────────────────────────────────────────────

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

    if (isBatchIntermediate) {
      return idx + 1;
    }

    syncPlayheadFullRef.current?.(idx, data);
    return idx + 1;
  }, []);

  // ── Playback controls (rAF delta-time loop) ──────────────────────────────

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

      if (isFrameLoadingRef.current) {
        rafIdRef.current = requestAnimationFrame(tick);
        return;
      }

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
        if (idx > 0 && idx !== lastSyncedIdxRef.current) {
          syncPlayheadFullRef.current?.(idx - 1, data);
          lastSyncedIdxRef.current = idx;
          currentIndexRef.current = idx;
          setCurrentIndex(idx);
        }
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
    playbackIdxRef.current = prev;
    lastSyncedIdxRef.current = prev;
    currentIndexRef.current = prev;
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

  // ── Derived ──────────────────────────────────────────────────────────────

  const totalCandles = replayData?.candles.length ?? 0;
  const progress = totalCandles > 0 ? Math.round((currentIndex / totalCandles) * 100) : 0;
  const currentCandle = replayData?.candles[Math.max(0, currentIndex - 1)];

  // Fetch and update activeFrame dynamically
  useEffect(() => {
    if (!replayData || !currentCandle || !orchestratorEnabled) {
      setActiveFrame(null);
      return;
    }

    // Find the latest structure event that occurred at or before the current candle
    const triggerEvents = replayData.structures.filter(
      s => s.time <= currentCandle.time && ["CHOCH", "HH", "LL", "BOS"].includes(s.type.toUpperCase())
    );

    if (triggerEvents.length === 0) {
      setActiveFrame(null);
      return;
    }

    // The most recent event
    const latestEvent = triggerEvents[triggerEvents.length - 1];
    const latestType = latestEvent.type.toUpperCase();

    // Orchestrator triggers on CHOCH, BOS, or HH/LL that appear AFTER a CHoCH.
    const hasPriorChoch = triggerEvents.some(
      s => s.type.toUpperCase() === "CHOCH" && s.time < latestEvent.time
    );
    const isHHorLL = ["HH", "LL"].includes(latestType);
    const isChochOrBos = ["CHOCH", "BOS"].includes(latestType);
    const shouldTrigger = isChochOrBos || (isHHorLL && hasPriorChoch);

    if (!shouldTrigger) {
      // No valid trigger — clear frame only if it's stale
      if (activeFrame && activeFrame.event_time !== latestEvent.time) setActiveFrame(null);
      return;
    }

    // Find the most recent baseline event (CHOCH or BOS) in history before latestEvent
    let recentBaseline: string | null = null;
    let recentChochDir: string | null = null;
    for (let i = triggerEvents.length - 2; i >= 0; i--) {
      const ev = triggerEvents[i];
      const t = ev.type.toUpperCase();
      if (t.includes("CHOCH") || t.includes("BOS")) {
        recentBaseline = t.includes("CHOCH") ? "CHOCH" : "BOS";
        if (t.includes("CHOCH")) {
          recentChochDir = (t.includes("BULL") || (ev.direction && ev.direction.toUpperCase().includes("BULL"))) ? "BULLISH" : "BEARISH";
        }
        break;
      }
    }

    const isPostBos = recentBaseline === "BOS";
    const isSetupActive = recentBaseline === "CHOCH";
    const isCounterSwing = !isChochOrBos && (isPostBos || (isSetupActive && (
      ((latestType.includes("LL") || latestType.includes("BEAR")) && recentChochDir === "BULLISH") ||
      ((latestType.includes("HH") || latestType.includes("BULL")) && recentChochDir === "BEARISH")
    )));

    const cacheKey = `${latestEvent.time}_${latestEvent.type}`;

    if (isCounterSwing) {
      if (!simFramesMap[cacheKey]) {
        setSimFramesMap(prev => ({
          ...prev,
          [cacheKey]: { event_time: latestEvent.time, is_counter_swing: true } as any,
        }));
      }
      return;
    }

    // Check Ref cache (synchronous) to avoid duplicate fetching during render races
    if (completedSimTimesRef.current.has(cacheKey)) {
      const cached = simFramesMap[cacheKey];
      if (cached && !cached.is_counter_swing && activeFrame !== cached) {
        setActiveFrame(cached);
      }
      return;
    }

    // Check cache
    if (simFramesMap[cacheKey]) {
      if (!simFramesMap[cacheKey].is_counter_swing) {
        setActiveFrame(simFramesMap[cacheKey]);
      }
      return;
    }

    // Not in cache, fetch it if it's the exact current candle time (so we trigger it exactly when it forms)
    // or if we just jumped to a new index and need the active frame
    if (latestEvent.time === currentCandle.time || !activeFrame || activeFrame.event_time !== latestEvent.time) {
      // Skip if already fetching this same event time
      if (pendingSimTimesRef.current.has(cacheKey)) return;
      // Drop if too many concurrent requests
      if (activeSimFetchesRef.current >= MAX_SIM_FETCHES) return;

      // Abort previous fetch
      if (activeFrameAbortControllerRef.current) {
        activeFrameAbortControllerRef.current.abort();
      }

      const controller = new AbortController();
      activeFrameAbortControllerRef.current = controller;
      setIsFrameLoading(true);
      activeSimFetchesRef.current += 1;
      pendingSimTimesRef.current.add(cacheKey);

      const url = `${BASE_URL}/trading/simulate-event?time=${latestEvent.time}&timeframe=${activeTimeframe}&symbol=${encodeURIComponent(symbol)}&type=${latestEvent.type}&veto_mode=${vetoMode}`;
      fetch(url, { signal: controller.signal })
        .then(res => {
          if (!res.ok) throw new Error("Failed to fetch event simulation");
          return res.json();
        })
        .then(frame => {
          completedSimTimesRef.current.add(cacheKey);
          setSimFramesMap(prev => ({ ...prev, [cacheKey]: frame }));
          // Counter-swing events (e.g. LL after Bullish CHoCH+HH, HH after Bearish CHoCH+LL)
          // should NOT update the Agent Consensus panel — keep warm-up values frozen.
          if (!frame?.is_counter_swing) {
            setActiveFrame(frame);
          }
          setIsFrameLoading(false);

          // Add marker and dynamic position when a new tradeable signal is approved by agent
          if (frame) {
            // Evaluate event cycle dynamically
            const cycleInfo = getEventCycleInfo(latestEvent, triggerEvents);
            let isEntryAllowed = false;
            if (cycleInfo.isChoch && allowChochEntry) {
              isEntryAllowed = true;
            } else if (cycleInfo.isBos) {
              if (cycleInfo.cycle === 1 && allowBosCycle1) {
                isEntryAllowed = true;
              } else if (cycleInfo.cycle === 2 && allowBosCycle2) {
                isEntryAllowed = true;
              } else if (cycleInfo.cycle >= 3 && allowBosCycle3Plus) {
                isEntryAllowed = true;
              }
            }

            const isApproved = frame.approved && ["BUY", "SELL"].includes(frame.final_signal) && isEntryAllowed;
            if (isApproved) {
              setSimSignals(prev => {
                if (prev.some(s => s.time === frame.event_time)) return prev;
                const next = [...prev, { time: frame.event_time, signal: frame.final_signal }];
                // ponytail: instant marker render — don't wait for next candle tick
                if (markersPluginRef.current) {
                  const existingMarkers: any[] = [];
                  for (const sig of next) {
                    existingMarkers.push({
                      time: sig.time as any,
                      position: sig.signal === "BUY" ? "belowBar" : "aboveBar",
                      color: sig.signal === "BUY" ? "#22c55e" : "#ef4444",
                      shape: sig.signal === "BUY" ? "arrowUp" : "arrowDown",
                      text: sig.signal,
                      size: 1,
                    });
                  }
                  markersPluginRef.current.setMarkers(existingMarkers);
                }
                return next;
              });

              setAgentTrades(prev => {
                if (prev.some(t => t.entry_time === frame.event_time)) return prev;
                const slVal = frame.sl_tp?.sl_price || null;
                const tpVal = frame.sl_tp?.tp_price || null;
                const lotVal = frame.position_sizing?.lot_size || 0.01;
                const entryVal = frame.sl_tp?.entry_price || frame.event_price || 0.0;

                return [...prev, {
                  ticket: prev.length + 1,
                  type: frame.final_signal,
                  entry_time: frame.event_time,
                  entry_price: entryVal,
                  sl: slVal,
                  tp: tpVal,
                  lot_size: lotVal,
                  exit_time: null,
                  exit_price: null,
                  net_profit: null,
                  is_agent_trade: true,
                  status: "Running",
                  signal_type: getSignalType(frame.event_type),
                  reject_reason: null,
                  reject_detail: null,
                }];
              });
            } else {
              // Only add Rejected position for the first BOS of a cycle (after CHoCH + HH/LL)
              // HH, LL, CHoCH and subsequent BOS events are not added to Daftar Posisi
              if (frame.is_first_bos) {
                setAgentTrades(prev => {
                  if (prev.some(t => t.entry_time === frame.event_time)) return prev;
                  const entryVal = frame.event_price || 0.0;
                  const typeVal = frame.final_signal || "HOLD";
                  const reject = getRejectReason(frame);

                  return [...prev, {
                    ticket: prev.length + 1,
                    type: typeVal,
                    entry_time: frame.event_time,
                    entry_price: entryVal,
                    sl: null,
                    tp: null,
                    lot_size: 0.0,
                    exit_time: frame.event_time,
                    exit_price: entryVal,
                    net_profit: 0,
                    is_agent_trade: true,
                    status: "Rejected",
                    signal_type: getSignalType(frame.event_type),
                    reject_reason: reject.label,
                    reject_detail: reject.detail,
                  }];
                });
              }
            }
          }
        })
        .catch(err => {
          if (err.name !== "AbortError") {
            console.error("Simulation event fetch error:", err);
            setIsFrameLoading(false);
          }
        })
        .finally(() => {
          activeSimFetchesRef.current -= 1;
          pendingSimTimesRef.current.delete(cacheKey);
        });
    }
  }, [currentCandle, replayData, activeTimeframe, simFramesMap, orchestratorEnabled, activeFrame, vetoMode, symbol, allowChochEntry, allowBosCycle1, allowBosCycle2, allowBosCycle3Plus]);

  // Keep selectedAgent in sync with activeFrame updates while the modal is open
  useEffect(() => {
    if (isAgentModalOpen && selectedAgent && activeFrame) {
      const currentAgentData = (activeFrame.agents as Record<string, any>)?.[selectedAgent.key];
      if (currentAgentData) {
        setSelectedAgent((prev: any) => {
          if (!prev) return prev;
          if (
            prev.reasoning === currentAgentData.reasoning &&
            prev.signal === currentAgentData.signal &&
            prev.confidence === currentAgentData.confidence
          ) {
            return prev;
          }
          return {
            ...prev,
            ...currentAgentData,
          };
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFrame, isAgentModalOpen, selectedAgent?.key]);

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div
      className="flex flex-col size-full text-[var(--text-primary)]"
      style={{ background: "var(--bg-page)", paddingLeft: "var(--sidebar-offset, 250px)", transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)", overflow: "hidden" }}
    >
      {/* ── Header ── */}
      <div
        className="relative z-30 flex items-center justify-between px-6 py-4 border-b backdrop-blur-md bg-[rgba(255,255,255,0.65)]"
        style={{ borderColor: "rgba(var(--neon-blue-rgb), 0.15)", boxShadow: "0 4px 30px rgba(0,0,0,0.2)" }}
      >
        <div className="flex items-center gap-4">
          <div className={cn("flex items-center justify-center w-12 h-12 rounded-xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-md hover:scale-105 transition-transform duration-200 ease-out shadow-[0_0_15px_rgba(var(--neon-cyan-rgb),0.15)] select-none", isPlaying && "animate-pulse")}>
            <Ghost size={26} aria-hidden="true" className="text-[var(--text-primary)]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)] leading-none mb-1">
              Ghost Engine
            </h1>
            <p className="text-[var(--text-tertiary)] text-xs">
              Replay trades and validate strategy outcomes
            </p>
          </div>
        </div>

        {/* Filter controls + Playback Controls */}
        <div className="flex items-center gap-2 flex-wrap flex-1 justify-end ml-4 min-w-0">
          {/* If replayData is loaded, render playback controls FIRST! */}
          {replayData && (
            <>
              {/* Playback Control Deck */}
              <div className="inline-flex items-center gap-1.5 p-1 bg-[rgba(240,247,255,0.7)] border border-blue-200/80 rounded-xl shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.8)]">
                {/* Rewind */}
                <button
                  onClick={handlePrev}
                  disabled={isPlaying || currentIndex <= 0}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 disabled:hover:bg-transparent"
                >
                  <Rewind size={12} />
                  <span>Rewind</span>
                </button>

                {/* Play / Pause */}
                <button
                  onClick={isPlaying ? pausePlayback : startPlayback}
                  disabled={currentIndex >= totalCandles}
                  className={cn(
                    "flex items-center gap-1 px-3 py-1 rounded-lg font-bold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer shadow-sm border",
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
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 disabled:opacity-30 cursor-pointer text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 disabled:hover:bg-transparent"
                >
                  <SkipForward size={12} />
                  <span>Next</span>
                </button>

                {/* Stop */}
                <button
                  onClick={handleStop}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-xs transition-all duration-150 active:scale-95 cursor-pointer text-red-400 hover:text-red-300 hover:bg-red-500/10"
                >
                  <Square size={12} />
                  <span>Stop</span>
                </button>
              </div>

              {/* Speed */}
              <div className="flex items-center gap-1.5 ml-1">
                <span className="text-xs text-[var(--text-secondary,#94a3b8)]">Speed:</span>
                <div className="inline-flex p-0.5 bg-[rgba(240,247,255,0.75)] border border-blue-200/70 rounded-lg overflow-hidden">
                  {(["1x", "2x", "3x", "5x", "10x"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSpeed(s)}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-mono transition-all duration-200 active:scale-95 cursor-pointer",
                        speed === s
                          ? "bg-[rgba(34,211,238,0.25)] text-[#22d3ee] border border-cyan-500/30"
                          : "text-slate-400 hover:text-white"
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="flex items-center gap-2 w-32 ml-1">
                <div className="flex-1 h-1.5 rounded-full bg-[rgba(100,116,139,0.15)] overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all duration-300",
                      isPlaying && "animate-pulse shadow-[0_0_8px_rgba(34,211,238,0.4)]"
                    )}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className="text-xs font-mono text-[var(--text-secondary,#94a3b8)] min-w-[28px] text-right">
                  {progress}%
                </span>
              </div>

              {/* Vertical separator */}
              <div className="w-[1px] h-6 bg-[#BFDBFE]/70 self-center" />
            </>
          )}

          <div className="flex items-center gap-2">
            {/* Timeframe selector (tiru 100% dari page trades) */}
            <div className="flex items-center gap-2 mr-2">
              <InstrumentSelector align="right" compact />
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary,#94a3b8)]">Timeframe</span>
              <div className="inline-flex items-center gap-1 p-0.5 bg-sky-100/40 border border-sky-200/80 rounded-xl shadow-sm">
                {["M15", "H1", "H4"].map((tf) => (
                  <button
                    key={tf}
                    disabled={isLoading}
                    onClick={() => handleTimeframeChange(tf)}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-bold transition-all duration-200 active:scale-95 cursor-pointer disabled:opacity-40",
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

            <Calendar size={16} className="text-[var(--neon-blue,#38bdf8)] animate-pulse" />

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
              className="w-32"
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
              className="w-32"
            />

            {/* Custom Switch Toggle "Run Orchestrator" */}
            <div className="flex items-center gap-2 mr-2">
              <button
                type="button"
                onClick={() => setOrchestratorEnabled(!orchestratorEnabled)}
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out outline-none focus:outline-none",
                  orchestratorEnabled ? "bg-cyan-500" : "bg-slate-700"
                )}
                style={{
                  boxShadow: orchestratorEnabled ? "0 0 10px rgba(6,182,212,0.4)" : "none",
                }}
              >
                <span
                  className={cn(
                    "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out",
                    orchestratorEnabled ? "translate-x-4" : "translate-x-0"
                  )}
                />
              </button>
              <span
                onClick={() => setOrchestratorEnabled(!orchestratorEnabled)}
                className="text-xs font-semibold text-[var(--text-secondary,#94a3b8)] cursor-pointer select-none hover:text-white transition-colors"
              >
                Run Orchestrator
              </span>
            </div>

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

      {/* ── Scrollable Body ── */}
      <div className="flex-1 overflow-y-auto elegant-scrollbar px-6 py-4 flex flex-col gap-6">
        {/* ── Stats Bar ── */}
        {replayData && (
          <div
            className="flex items-center justify-between gap-4 px-5 py-2.5 border border-blue-200/80 rounded-xl bg-white/70 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
          >
            <div className="flex items-center gap-4 flex-wrap">
              {/* Date Range */}
              <div className="flex flex-col">
                <span className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">Rentang Tanggal</span>
                <span className="text-xs font-semibold text-slate-600">
                  {replayData.meta.date_from} → {replayData.meta.date_to}
                </span>
              </div>

              <div className="w-px h-4 bg-[#BFDBFE]/70 self-center" />

              {/* Candles */}
              <div className="flex flex-col">
                <span className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">Lilin (Candles)</span>
                <span className="text-xs font-semibold text-slate-600 font-mono">
                  <span className="text-cyan-400">{currentIndex}</span>/{totalCandles}
                </span>
              </div>

              <div className="w-px h-4 bg-[#BFDBFE]/70 self-center" />

              {/* PnL */}
              <div className="flex flex-col">
                <span className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">Total P&L</span>
                <span className={cn(
                  "inline-flex items-center px-1.5 py-0.5 rounded text-xs font-bold font-mono border",
                  runningProfit > 0
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    : runningProfit < 0
                      ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                      : "bg-[#BFDBFE]/60 text-slate-400 border-blue-200/70"
                )}>
                  {runningProfit >= 0 ? "+" : ""}{runningProfit.toFixed(2)}
                </span>
              </div>

              <div className="w-px h-4 bg-[#BFDBFE]/70 self-center" />

              {/* Balance */}
              <div className="flex flex-col">
                <span className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">Saldo (Balance)</span>
                <span className={cn(
                  "text-xs font-bold font-mono",
                  (INITIAL_BALANCE + runningProfit) >= INITIAL_BALANCE ? "text-emerald-400" : "text-rose-400"
                )}>
                  ${(INITIAL_BALANCE + runningProfit).toFixed(2)}
                </span>
              </div>

              <div className="w-px h-4 bg-[#BFDBFE]/70 self-center" />

              {/* Trades */}
              <div className="flex flex-col">
                <span className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold mb-0.5">Transaksi (Trades)</span>
                <span className="text-xs font-semibold text-slate-800 font-mono">
                  {tradeStats.total} <span className="text-slate-500 text-[10px] ml-1">({tradeStats.wins}W / {tradeStats.losses}L)</span>
                </span>
              </div>
            </div>

            {/* Current Playhead Time */}
            {currentCandle && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/8 border border-purple-500/20 shadow-[0_0_10px_rgba(168,85,247,0.1)] text-xs font-semibold text-purple-300 font-mono">
                <Clock3 size={12} aria-hidden="true" />
                <span>{new Date(currentCandle.time * 1000).toISOString().slice(0, 16).replace("T", " ")}</span>
              </div>
            )}
          </div>
        )}

        {/* ── Orchestrator Simulation ── */}
        {simLoading && (
          <p className="text-sm text-[var(--text-secondary)] mt-2 flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Running Orchestrator Simulation…</p>
        )}
        {simError && (
          <div className="mt-2 px-3 py-2 rounded-lg bg-red-900/30 border border-red-500/30 text-red-400 text-sm flex items-start gap-1.5">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" aria-hidden="true" /> {simError}
          </div>
        )}
        {simMetrics && simMetrics.total_signals > 0 && (
          <div className="mt-3 p-3 rounded-lg bg-[rgba(59,130,246,0.08)] border border-[rgba(59,130,246,0.25)]">
            <p className="text-sm font-semibold text-[var(--neon-blue)] mb-2 flex items-center gap-1.5"><Brain size={14} aria-hidden="true" /> Orchestrator Simulation</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-[var(--text-secondary)]">
              <span>Total signals: <strong className="text-[var(--text-primary)]">{simMetrics.total_signals}</strong></span>
              <span>Win rate: <strong className="text-[var(--text-primary)]">{(simMetrics.win_rate * 100).toFixed(1)}%</strong></span>
              <span>BUY / SELL: <strong className="text-[var(--text-primary)]">{simMetrics.buy} / {simMetrics.sell}</strong></span>
              <span>Wins / Losses: <strong className="text-[var(--text-primary)]">{simMetrics.wins} / {simMetrics.losses}</strong></span>
              <span>Avg confidence: <strong className="text-[var(--text-primary)]">{(simMetrics.avg_confidence * 100).toFixed(1)}%</strong></span>
              <span>Agreement w/ backtest: <strong className="text-[var(--text-primary)]">{(simMetrics.agreement_rate * 100).toFixed(1)}%</strong></span>
            </div>
          </div>
        )}
        {simMetrics && simMetrics.total_signals === 0 && (
          <p className="text-sm text-[var(--text-secondary)] mt-2 flex items-center gap-1.5"><Brain size={14} aria-hidden="true" /> Orchestrator Simulation: No signals.</p>
        )}

        {/* ── Error ── */}
        {loadError && (
          <div className="px-4 py-3 rounded bg-red-900/30 border border-red-500/30 text-red-400 text-sm">
            {loadError}
          </div>
        )}

        {/* ── Empty state ── */}
        {!replayData && !loadError && (
          <div
            className="flex items-center justify-center flex-col gap-3 text-[var(--text-secondary,#94a3b8)] flex-shrink-0"
            style={{ height: "700px" }}
          >
            <Clapperboard size={44} strokeWidth={1.5} aria-hidden="true" className="opacity-70" />
            <p className="text-sm">Pilih rentang tanggal dan klik <strong>Load</strong> untuk memulai replay.</p>
          </div>
        )}

        {/* ── Chart ── */}
        <div className="relative px-4 pt-3 pb-0 flex-shrink-0" style={{ height: "700px", display: replayData ? "block" : "none" }}>
          {/* Floating Tooltip/Legend */}
          {hoveredInfo && (
            <div className="absolute top-6 left-8 z-10 bg-white/95 border border-blue-200/80 rounded px-3 py-1.5 text-[10px] font-mono flex items-center gap-3 text-slate-600 backdrop-blur-md pointer-events-none shadow-xl">
              {hoveredInfo.time && (
                <span className="text-slate-400 mr-1">{hoveredInfo.time}</span>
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

          <div
            ref={chartContainerRef}
            className="w-full h-full rounded-lg overflow-hidden"
            style={{ background: "rgba(224,237,255,0.6)" }}
          />
        </div>

        {/* ── Agent Consensus ── */}
        <AgentConsensusPanel
          activeFrame={activeFrame}
          isFrameLoading={isFrameLoading}
          onSelectAgent={handleSelectAgent}
        />

        {/* ── Strategy Params Panel ── */}
        {replayData && (
          <SimulationStrategyPanel
            isStrategyPanelOpen={isStrategyPanelOpen}
            onToggleStrategyPanel={toggleStrategyPanel}
            allowChochEntry={allowChochEntry}
            onToggleChochEntry={toggleChochEntry}
            allowBosCycle1={allowBosCycle1}
            onToggleBosCycle1={toggleBosCycle1}
            allowBosCycle2={allowBosCycle2}
            onToggleBosCycle2={toggleBosCycle2}
            allowBosCycle3Plus={allowBosCycle3Plus}
            onToggleBosCycle3Plus={toggleBosCycle3Plus}
            force24hClose={force24hClose}
            onToggleForce24hClose={toggleForce24hClose}
            vetoMode={vetoMode}
            onChangeVetoMode={handleChangeVetoMode}
          />
        )}

        {/* ── Active Positions Panel ── */}
        {replayData && (
          <ActivePositionsPanel activePositions={activePositions} />
        )}

        {/* ── Monthly Summary Section ── */}
        <MonthlySummaryPanel
          monthlyPNL={monthlyPNL}
          monthlySummaryYearFilter={monthlySummaryYearFilter}
          onChangeYearFilter={setMonthlySummaryYearFilter}
          monthlySummaryPerformanceFilter={monthlySummaryPerformanceFilter}
          onChangePerformanceFilter={setMonthlySummaryPerformanceFilter}
          isYearDropdownOpen={isYearDropdownOpen}
          onToggleYearDropdown={toggleYearDropdown}
          onCloseYearDropdown={closeYearDropdown}
          onMonthRowClick={handleMonthRowClick}
        />
      </div>

      {/* Progress popup for Loading Replay Data */}
      <SimulationLoadingOverlay
        visible={loadProgress.visible}
        percent={loadProgress.percent}
        step={loadProgress.step}
      />

      {/* ── Transaction Detail Pop-up Modal ── */}
      <MonthlyTradesModal
        isOpen={isModalOpen}
        modalTitle={modalTitle}
        isLoadingTrades={isLoadingTrades}
        selectedMonthTrades={selectedMonthTrades}
        onClose={closeMonthlyModal}
      />

      {/* ── Agent Detail Pop-up Modal ── */}
      <AgentDetailModal
        isOpen={isAgentModalOpen}
        selectedAgent={selectedAgent}
        activeFrame={activeFrame}
        selectedPattern={selectedPattern}
        patternCandles={patternCandles}
        patternStructures={patternStructures}
        patternCandlesLoading={patternCandlesLoading}
        patternSort={patternSort}
        onClose={closeAgentModal}
        onSelectPattern={setSelectedPattern}
        onTogglePatternSort={togglePatternSort}
      />
    </div>
  );
}
