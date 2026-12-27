import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { useSearchParams } from "react-router";
import { BarChart3, TrendingUp } from "lucide-react";
import {
  createChart,
  type IChartApi,
  type ISeriesApi,
  CandlestickSeries,
  LineSeries,
} from "lightweight-charts";
import Particles from "@tsparticles/react";
import { useMarketStructureLines, useSessionZones, useBacktestTrades, type BacktestTrade } from "@/api/mt5_agents";
import {
  SessionZonesPrimitive,
  type SessionZoneBox,
} from "@/components/valuecell/charts/session-zones-primitive";
import {
  TradesOverlayPrimitive,
  type TradeOverlayEntry,
} from "@/components/valuecell/charts/trades-overlay-primitive";
import {
  StructureLinesPrimitive,
  type StructureLineItem,
} from "@/components/valuecell/charts/structure-lines-primitive";
import MT5Footer from "./components/MT5Footer";

const RUST_API_URL = "http://127.0.0.1:8090/api/v1";

async function fetchRustFirst(path: string, fallbackBase: string): Promise<Response> {
  try {
    const res = await fetch(`${RUST_API_URL}${path}`);
    if (res.ok) return res;
  } catch {
    // Fallback to FastAPI when rust-replay-server (:8090) is not running.
  }
  return fetch(`${fallbackBase}${path}`);
}
import ChartToolbar from "./components/ChartToolbar";
import InstrumentSelector from "./components/InstrumentSelector";
import { useMt5Symbol } from "./useMt5Symbol";
import type {
  CandleCacheEntry,
  ChartCandle,
  ChartTimezoneState,
  DrawLineProgressState,
  LoadProgressState,
  MonthlyPnlItem,
  MonthlyTradeDetail,
  Trade,
  TradesStats,
} from "./trades/types";
import {
  AVAILABLE_MONTHS,
  buildStructureOverlayLines,
  computeStructureHash,
  computeTradesPeriodStats,
  filterTradesList,
  formatChartTime,
  getCandlesPerDay,
  getWindowStartDate,
  parseTradeEntryTimestamp,
  processCandles,
} from "./trades/tradesHelpers";
import { TradesStatsGrid } from "./trades/components/TradesStatsGrid";
import { TradesProgressModals } from "./trades/components/TradesProgressModals";
import { TradesBottomPanel } from "./trades/components/TradesBottomPanel";
import { MonthlyTradesModal } from "./trades/components/MonthlyTradesModal";

const EMPTY_CHART_YEARS: string[] = [];
const EMPTY_TRADES: Trade[] = [];
const EMPTY_MONTHLY_PNL: MonthlyPnlItem[] = [];
const EMPTY_MONTH_TRADES: MonthlyTradeDetail[] = [];

const PARTICLES_OPTIONS: ComponentProps<typeof Particles>["options"] = {
  background: { color: { value: "transparent" } },
  fpsLimit: 60,
  particles: {
    number: { value: 80, density: { enable: true } },
    color: { value: "#3b82f6" },
    shape: { type: "circle" },
    opacity: { value: 0.3 },
    size: { value: { min: 1, max: 3 } },
    links: {
      enable: true,
      distance: 150,
      color: "#3b82f6",
      opacity: 0.2,
      width: 1,
    },
    move: {
      enable: true,
      speed: 1,
      direction: "none",
      outModes: { default: "out" },
    },
  },
  interactivity: {
    events: {
      onHover: { enable: true, mode: "grab" },
      onClick: { enable: true, mode: "push" },
    },
    modes: {
      grab: { distance: 140, links: { opacity: 0.5 } },
      push: { quantity: 4 },
    },
  },
};

export default function TradesPage() {
  const { symbol, spec } = useMt5Symbol();
  const [searchParams, setSearchParams] = useSearchParams();
  const pendingDeepLinkDateRef = useRef<string | null>(null);
  const pendingDeepLinkTsRef = useRef<number | null>(null);
  const jumpToDateRef = useRef<((year: string, month: string, day?: string) => Promise<unknown>) | null>(null);
  const priceDecimals = spec.priceDecimals;
  const priceMinMove = spec.priceMinMove;
  const structurePriceTolerance = spec.structurePriceTolerance;
  const [stats, setStats] = useState<TradesStats>({
    total_trades: 0,
    win_rate: 0,
    total_pnl: 0,
    open_positions: 0,
  });
  const [trades, setTrades] = useState<Trade[]>(EMPTY_TRADES);
  const [activeFilter, setActiveFilter] = useState("all");
  const [showStructure, setShowStructure] = useState(true);
  const [showSessions, setShowSessions] = useState(true);
  const [showEMA200, setShowEMA200] = useState(true);
  const [showTrades, setShowTrades] = useState(false);
  const [activeTimeframe, setActiveTimeframe] = useState("M15"); // Timeframe state
  const [chartCandles, setChartCandles] = useState<ChartCandle[]>([]);
  const latestProgressRef = useRef({ percent: 0, step: '', total: 0 });
  const [loadProgress, setLoadProgress] = useState<LoadProgressState>({ visible: false, percent: 0, step: '', total: 0 });
  const [drawLineProgress, setDrawLineProgress] = useState<DrawLineProgressState>({ visible: false, percent: 0, current: 0, total: 0 });

  // Data loading mode state
  const [dataMode, setDataMode] = useState<'recent' | 'full' | 'loading'>('recent');
  const [chartFromDate, setChartFromDate] = useState(() => {
    const date = new Date();
    const currentYear = date.getFullYear();
    return `${currentYear}-01-01`;
  });
  const [candlesCount, setCandlesCount] = useState(0);

  // Year/Month Jump Navigation state
  const [selectedYear, setSelectedYear] = useState("2026");
  const [selectedMonth, setSelectedMonth] = useState("06");
  const [isJumping, setIsJumping] = useState(false);
  const [availableChartYears, setAvailableChartYears] = useState<string[]>(EMPTY_CHART_YEARS);

  // CHART TIMEZONE DEFAULT = UTC.
  // When the page first opens, UTC is always selected (per requirement).
  // The user can manually switch to 'broker' or 'local'; once switched, that
  // choice is preserved across data refreshes. UTC stays default until then.
  const [chartTimezone, setChartTimezone] = useState<ChartTimezoneState>({
    broker_offset_hours: 3,
    display_mode: 'utc', // Default to UTC on every page open
    candle_times_are_utc: true
  });

  const [activeYear, setActiveYear] = useState<string>("2026");

  // Tab and Pop-up states for Monthly summary
  const [activeBottomTab, setActiveBottomTab] = useState<'recent-trades' | 'monthly-summary'>('recent-trades');
  const [monthlyPNL, setMonthlyPNL] = useState<MonthlyPnlItem[]>(EMPTY_MONTHLY_PNL);
  const availableSummaryYears = useMemo(
    () => Array.from(new Set(monthlyPNL.map((item) => String(item.year)))).sort(),
    [monthlyPNL]
  );
  const [selectedMonthTrades, setSelectedMonthTrades] = useState<MonthlyTradeDetail[]>(EMPTY_MONTH_TRADES);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState("");
  const [isLoadingTrades, setIsLoadingTrades] = useState(false);
  const [monthlySummaryYearFilter, setMonthlySummaryYearFilter] = useState<string>("2026");
  const [monthlySummaryPerformanceFilter, setMonthlySummaryPerformanceFilter] = useState<'all' | 'profit' | 'loss'>('all');

  const handleMonthRowClick = useCallback(async (year: number, monthNum: number, monthLabel: string) => {
    setIsLoadingTrades(true);
    setModalTitle(monthLabel);
    setIsModalOpen(true);
    setSelectedMonthTrades(EMPTY_MONTH_TRADES);

    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
      const response = await fetchRustFirst(`/performance/backtest/monthly-trades?symbol=${encodeURIComponent(symbol)}&year=${year}&month=${monthNum}`, apiUrl);
      if (response.ok) {
        const result = await response.json();
        setSelectedMonthTrades(result.data || EMPTY_MONTH_TRADES);
      }
    } catch (error) {
      console.error("Error loading monthly trades:", error);
    } finally {
      setIsLoadingTrades(false);
    }
  }, [symbol]);

  const loadMonthlyPNL = useCallback(async () => {
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
      const response = await fetchRustFirst(`/performance/monthly-pnl?symbol=${encodeURIComponent(symbol)}`, apiUrl);
      if (response.ok) {
        const res = await response.json();
        const rows = res.data && Array.isArray(res.data) ? res.data : EMPTY_MONTHLY_PNL;
        setMonthlyPNL(rows);
        const years: string[] = Array.from(
          new Set<string>(rows.map((item: any) => String(item.year)))
        ).sort();
        if (years.length > 0) {
          setMonthlySummaryYearFilter((prev) => (years.includes(prev) ? prev : years[years.length - 1]));
        }
      }
    } catch (error) {
      console.error("Error loading monthly P&L:", error);
    }
  }, [symbol]);
  // DISABLED: month dropdown
  // const [availableMonths, setAvailableMonths] = useState<Array<{label: string, value: number}>>([]);
  // const [selectedMonth, setSelectedMonth] = useState<string>("");
  // const monthsInitialized = useRef(false);

  // Track if user has manually changed timezone (don't override if true)
  const userChangedTimezone = useRef(false);

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartDataLoadedRef = useRef(false);
  const isLoadingChartDataRef = useRef(false);
  const chartRef = useRef<IChartApi | null>(null);
  const candlestickSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const ema200SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const structureSeriesRef = useRef<ISeriesApi<"Line">[]>([]); // Line series for structure
  const sessionZonesPrimitiveRef = useRef<SessionZonesPrimitive | null>(null);
  const structurePrimitiveRef = useRef<StructureLinesPrimitive | null>(null);
  const tradesPrimitiveRef = useRef<TradesOverlayPrimitive | null>(null);
  // ponytail: shares overlayGuardRef with structure, no separate guard needed

  // Ref to always get the latest timezone state in formatter
  const chartTimezoneRef = useRef(chartTimezone);

  // ========================
  // CLIENT-SIDE CACHE SYSTEM
  // ========================
  // Cache full candle data in memory for instant navigation
  // Key format: "{timeframe}" (e.g., "M15", "H1")
  // This eliminates the need to fetch from API on every month jump
  const candleCacheRef = useRef<{ [key: string]: CandleCacheEntry }>({});

  // Flag to track if full history has been loaded for current timeframe
  const fullHistoryLoadedRef = useRef<{ [key: string]: boolean }>({});

  // Track if full cached data is currently DISPLAYED on chart (not just cached).
  // Prevents redundant setData + overlay rebuild on year/month jumps within same timeframe.
  const fullDataDisplayedRef = useRef<{ [key: string]: boolean }>({});

  // Debounce timer for scroll label re-render â€” prevents DOM churn at 60fps during pan/zoom
  const scrollLabelDebounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Save center time when switching timeframes to maintain date focus and auto-scale zoom
  const timeframeSwitchCenterTimeRef = useRef<number | null>(null);

  // Update ref whenever chartTimezone changes
  useEffect(() => {
    console.log('ðŸ“ chartTimezone state changed:', {
      oldState: chartTimezoneRef.current,
      newState: chartTimezone
    });
    chartTimezoneRef.current = chartTimezone;
  }, [chartTimezone]);

  // Load market structure lines (2020-01-01 to now, from all CSV files)
  const { data: structureLines } = useMarketStructureLines("2020-01-01", undefined, symbol);

  // Load session zones - sync with chart data mode
  const { data: sessionZonesData } = useSessionZones(chartFromDate, symbol);

  // Load backtest trades for Entry/SL/TP overlay
  const { data: backtestTradesData } = useBacktestTrades(symbol);

  const updateEma200Series = useCallback((candles: ChartCandle[]) => {
    if (!ema200SeriesRef.current) return;

    const ema200Data = candles
      .filter((candle) => candle.ema200 != null)
      .map((candle) => ({
        time: candle.time as number,
        value: candle.ema200 as number,
      }));

    ema200SeriesRef.current.setData(ema200Data as any);
  }, []);

  const updateLoadedCandles = useCallback((candles: ChartCandle[], count = candles.length) => {
    candlestickSeriesRef.current?.setData(candles as any);
    setChartCandles(candles);
    setCandlesCount(count);
    updateEma200Series(candles);
    sessionZonesPrimitiveRef.current?.setCandleTimes(candles.map((candle) => candle.time));
  }, [updateEma200Series]);

  const cacheFullHistory = useCallback((timeframe: string, candles: ChartCandle[]) => {
    candleCacheRef.current[timeframe] = {
      candles,
      loadedAt: Date.now(),
      fromDate: '2020-01-01',
      toDate: new Date(candles[candles.length - 1].time * 1000).toISOString().split('T')[0],
      totalCount: candles.length,
    };
    fullHistoryLoadedRef.current[timeframe] = true;
  }, []);

  const focusChartOnDate = useCallback((centerDate: string, delayMs = 50, candles?: ChartCandle[]) => {
    const centerTimestamp = Date.parse(`${centerDate}T00:00:00Z`) / 1000;

    const doScroll = () => {
      const timeScale = chartRef.current?.timeScale();
      if (!timeScale) return;

      if (candles && candles.length > 0) {
        const idx = candles.findIndex((c: ChartCandle) => c.time >= centerTimestamp);
        if (idx >= 0) {
          timeScale.setVisibleLogicalRange({
            from: idx as any,
            to: Math.min(candles.length - 1, idx + 287) as any,
          });
        }
      }

      renderStructureLabelsOverlay(structureLabelsRef.current);
    };

    if (delayMs === 0) {
      requestAnimationFrame(doScroll);
    } else {
      setTimeout(() => requestAnimationFrame(doScroll), delayMs);
    }
  }, []);

  useEffect(() => {
    console.log('ðŸ“Š Chart initialization effect triggered');
    console.log('chartContainerRef.current:', !!chartContainerRef.current);
    console.log('chartRef.current:', !!chartRef.current);

    if (chartContainerRef.current && !chartRef.current) {
      console.log('✅ Initializing chart...');
      try {
        const chart = createChart(chartContainerRef.current, {
          autoSize: true, // Auto-fit chart to container size via ResizeObserver
          layout: {
            background: { color: "#ffffff" },
            textColor: "#0f172a",
          },
          grid: {
            vertLines: { color: "#f1f5f9" },
            horzLines: { color: "#f1f5f9" },
          },
          crosshair: {
            mode: 0, // Normal crosshair mode (0 = normal, 1 = magnet)
            vertLine: {
              width: 1,
              color: 'rgba(100, 116, 139, 0.45)',
              style: 1,
              labelBackgroundColor: '#2563eb',
            },
            horzLine: {
              width: 1,
              color: 'rgba(100, 116, 139, 0.45)',
              style: 1,
              labelBackgroundColor: '#2563eb',
            },
          },
          rightPriceScale: {
            borderColor: "#cbd5e1",
          },
          timeScale: {
            borderColor: "#cbd5e1",
            timeVisible: true,
            secondsVisible: false,
            barSpacing: 8,
            minBarSpacing: 0.01,
            fixLeftEdge: false,
            fixRightEdge: false,
            lockVisibleTimeRangeOnResize: false,
            rightBarStaysOnScroll: true,
            shiftVisibleRangeOnNewBar: false, // CRITICAL: Disable auto-scroll when data updates
          },
          localization: {
            locale: 'en-US',
            timeFormatter: (time: number) => {
              // Use ref to get latest timezone state (avoids stale closure)
              const currentTimezone = chartTimezoneRef.current;
              return formatChartTime(time, currentTimezone.display_mode, currentTimezone.broker_offset_hours);
            },
          },
        });

        // Log timezone info
        const timezoneOffset = new Date().getTimezoneOffset();
        console.log('📊 Browser timezone offset (minutes):', timezoneOffset);
        console.log('📊 This means browser is:', timezoneOffset > 0 ? `GMT-${timezoneOffset / 60}` : `GMT+${-timezoneOffset / 60}`);

        const candlestickSeries = chart.addSeries(CandlestickSeries, {
          upColor: "#089981",
          downColor: "#f23645",
          borderVisible: true,
          borderColor: "#065f46",
          wickUpColor: "#089981",
          wickDownColor: "#f23645",
        });

        chartRef.current = chart;
        candlestickSeriesRef.current = candlestickSeries;

        // Add EMA 200 line series (initially hidden, data loaded via API)
        const ema200Series = chart.addSeries(LineSeries, {
          color: "#ea580c",
          lineWidth: 2 as any,
          priceLineVisible: false,
          lastValueVisible: false,
          title: "EMA 200",
          visible: showEMA200,
        });
        ema200SeriesRef.current = ema200Series;
        console.log('📈 EMA 200 series created:', {
          visible: showEMA200,
          color: '#ea580c',
          seriesRef: !!ema200SeriesRef.current,
        });

        // Attach the session-zone shadow primitive (drawn beneath candles).
        try {
          const sessionPrimitive = new SessionZonesPrimitive();
          (candlestickSeries as any).attachPrimitive(sessionPrimitive);
          sessionZonesPrimitiveRef.current = sessionPrimitive;
        } catch (e) {
          console.warn("Could not attach session zones primitive:", e);
        }

        // Attach the structure lines primitive.
        try {
          const structPrimitive = new StructureLinesPrimitive();
          (candlestickSeries as any).attachPrimitive(structPrimitive);
          structurePrimitiveRef.current = structPrimitive;
        } catch (e) {
          console.warn("Could not attach structure lines primitive:", e);
        }

        console.log('âœ… Chart initialized successfully');
        console.log('chartRef.current:', !!chartRef.current);
        console.log('candlestickSeriesRef.current:', !!candlestickSeriesRef.current);

        loadChartData(false);
      } catch (error) {
        console.error('âŒ Error creating chart:', error);
      }
    } else {
      console.log('â­ï¸ Skipping chart init: already initialized or container not ready');
      if (chartContainerRef.current) {
        loadChartData(false);
      }
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && chartRef.current && chartContainerRef.current) {
          chartRef.current.applyOptions({
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight,
          });
        }
      });
    });

    if (chartContainerRef.current) observer.observe(chartContainerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    candleCacheRef.current = {};
    fullHistoryLoadedRef.current = {};
    setChartCandles([]);
    setTrades([]);
    setMonthlyPNL([]);
    const pf = { type: "price" as const, precision: priceDecimals, minMove: priceMinMove };
    candlestickSeriesRef.current?.applyOptions({ priceFormat: pf });
    ema200SeriesRef.current?.applyOptions({ priceFormat: pf });
    candlestickSeriesRef.current?.setData([]);
    ema200SeriesRef.current?.setData([]);
    loadMonthlyPNL();
    loadTradeHistory();
    loadChartData();
  }, [symbol, priceDecimals, priceMinMove]);

  useEffect(() => {
    loadTradeHistory();
    if (activeBottomTab === 'monthly-summary') {
      loadMonthlyPNL();
    }
  }, [activeBottomTab, activeTimeframe, symbol]);

  useEffect(() => {
    let cancelled = false;
    setAvailableChartYears([]);

    const loadAvailableChartYears = async () => {
      try {
        const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
        const response = await fetchRustFirst(
          `/trading/replay/months?symbol=${encodeURIComponent(symbol)}`,
          apiUrl
        );
        if (!response.ok || cancelled) return;
        const rows: Array<{ year: number; month: number }> = await response.json();
        if (cancelled || !Array.isArray(rows)) return;

        const years = Array.from(new Set(rows.map((row) => String(row.year)))).sort();
        setAvailableChartYears(years);
        if (years.length > 0) {
          setSelectedYear((prev) => (years.includes(prev) ? prev : years[years.length - 1]));
        }
      } catch (error) {
        if (!cancelled) console.error("Error loading available chart years:", error);
      }
    };

    loadAvailableChartYears();
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  // Dynamic stats calculation based on dropdown filter (Jan - selectedMonth)
  useEffect(() => {
    if (activeTimeframe === "M1") return; // Skip in live mode (M1)
    if (!backtestTradesData || !backtestTradesData.trades) return;

    const { stats: nextStats, mappedTrades } = computeTradesPeriodStats(
      backtestTradesData.trades,
      selectedYear,
      selectedMonth
    );
    setStats(nextStats);
    setTrades(mappedTrades);
  }, [backtestTradesData, selectedYear, selectedMonth, activeTimeframe]);

  useEffect(() => {
    // Auto-refresh chart data every 30 seconds (increased from 5s for performance)
    // ONLY refresh in recent mode AND only if user hasn't jumped to specific date
    // Disable auto-refresh when exploring historical data to prevent unwanted scrolling
    const chartInterval = setInterval(() => {
      if (activeTimeframe === "M1") return; // Skip API polling when M1 TradingView widget is active
      if (chartRef.current && candlestickSeriesRef.current && dataMode === 'recent' && !isJumping) {
        // Only auto-refresh if we're truly in recent mode (last 6 months)
        // Don't refresh if user is exploring historical data via jump
        const recentThreshold = new Date();
        recentThreshold.setMonth(recentThreshold.getMonth() - 6);

        // Check if chartFromDate is within recent range
        const chartDate = new Date(chartFromDate);
        if (chartDate >= recentThreshold) {
          console.log('ðŸ”„ Auto-refresh chart data (recent mode only)');
          loadChartData(false, 'recent');
        }
      }
    }, 30000); // 30 seconds instead of 5 seconds
    return () => clearInterval(chartInterval);
  }, [activeTimeframe, activeYear, dataMode, chartFromDate, isJumping]);

  // DISABLED: months generation from candle data
  // useEffect(() => {
  //   if (chartCandles.length === 0 || monthsInitialized.current) return;
  //   monthsInitialized.current = true;
  //
  //   const times = chartCandles.map(c => c.time);
  //   const minTime = Math.min(...times);
  //   const maxTime = Math.max(...times);
  //
  //   const months: Array<{label: string, value: number}> = [];
  //   const minDate = new Date(minTime * 1000);
  //   const maxDate = new Date(maxTime * 1000);
  //   const cursor = new Date(Date.UTC(minDate.getUTCFullYear(), minDate.getUTCMonth(), 1));
  //   const names = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  //
  //   while (cursor <= maxDate) {
  //     const y = cursor.getUTCFullYear();
  //     const m = cursor.getUTCMonth();
  //     const start = Math.floor(Date.UTC(y, m, 1) / 1000);
  //     months.push({ label: names[m], value: start });
  //     cursor.setUTCMonth(m + 1);
  //   }
  //
  //   setAvailableMonths(months);
  //   setSelectedMonth(prev => prev === "" && months.length > 0 ? String(months[0].value) : prev);
  // }, [chartCandles]);

  const loadChartData = async (forceRefresh = false, loadMode?: 'recent' | 'full', timeframeOverride?: string) => {
    if (isLoadingChartDataRef.current && !forceRefresh) {
      console.log('â­ï¸ loadChartData: skipped (already loading)');
      return;
    }
    const timeframe = timeframeOverride || activeTimeframe;
    isLoadingChartDataRef.current = true;
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

      // Determine mode and from_date
      const mode = loadMode || dataMode;
      const fromDate = mode === 'full' ? '2020-01-01' : chartFromDate;

      const chartPath = timeframe === "M1"
        ? `/trading/chart/data?symbol=${encodeURIComponent(symbol)}&timeframe=M1&count=6000`
        : `/trading/chart/backtest-data?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&from_date=${fromDate}&mode=${mode}`;
      console.log('ðŸ”„ Fetching chart data:', { mode, fromDate, path: chartPath });

      const response = await fetchRustFirst(chartPath, apiUrl);

      console.log('Chart API response status:', response.status, response.ok);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('ðŸ“‰ [API ERROR]:', response.status, errorText);
      }

      if (response.ok) {
        const data = await response.json();
        console.log('âœ… Chart API data received:', {
          mode: data.mode,
          from_date: data.from_date,
          candles: data.candles?.length,
          candlesCount: data.candles_count,
        });

        if (data.candles && candlestickSeriesRef.current) {
          const processedCandles = processCandles(data.candles);

          console.log('âœ… Processed candles:', processedCandles.length);

          const timeScale = chartRef.current?.timeScale();
          const currentVisibleRange = timeScale?.getVisibleRange();

          updateLoadedCandles(processedCandles, data.candles_count || processedCandles.length);
          if (mode === 'full' && processedCandles.length > 0) {
            cacheFullHistory(timeframe, processedCandles);
          }

          if (!isJumping && processedCandles.length > 0) {
            const lastCandle = processedCandles[processedCandles.length - 1];
            const lastCandleDate = new Date(lastCandle.time * 1000);
            const latestYear = String(lastCandleDate.getUTCFullYear());
            const latestMonth = String(lastCandleDate.getUTCMonth() + 1).padStart(2, '0');
            setSelectedYear(latestYear);
            setSelectedMonth(latestMonth);
          }

          // Restore viewport position or align timeline after switching timeframes
          if (timeScale && processedCandles.length > 0) {
            if (timeframeSwitchCenterTimeRef.current != null) {
              const targetTime = timeframeSwitchCenterTimeRef.current;
              timeframeSwitchCenterTimeRef.current = null; // Clear Ref

              // Find the index of the closest candle to the previous center time
              let closestIndex = 0;
              let minDiff = Infinity;
              for (let i = 0; i < processedCandles.length; i++) {
                const diff = Math.abs(processedCandles[i].time - targetTime);
                if (diff < minDiff) {
                  minDiff = diff;
                  closestIndex = i;
                }
              }

              // Calculate how many candles are in 5 days for the active timeframe
              const candlesPerDay = getCandlesPerDay(activeTimeframe);

              const totalCandles = candlesPerDay * 5;
              const halfCount = Math.max(15, Math.floor(totalCandles / 2)); // Minimum 15 candles

              const fromIndex = Math.max(0, closestIndex - halfCount);
              const toIndex = Math.min(processedCandles.length - 1, closestIndex + halfCount);

              setTimeout(() => {
                timeScale.setVisibleRange({
                  from: processedCandles[fromIndex].time as any,
                  to: processedCandles[toIndex].time as any,
                });
                // Reset right price scale option to auto-scale vertically
                chartRef.current?.priceScale('right').applyOptions({
                  autoScale: true,
                });
              }, 0);
            } else if (chartDataLoadedRef.current && currentVisibleRange && !forceRefresh) {
              setTimeout(() => {
                timeScale.setVisibleRange(currentVisibleRange);
              }, 0);
            } else if (!chartDataLoadedRef.current && processedCandles.length > 0) {
              // First load zoom: show the most recent 250 candles
              const count = Math.min(250, processedCandles.length);
              const fromIndex = processedCandles.length - count;
              setTimeout(() => {
                timeScale.setVisibleRange({
                  from: processedCandles[fromIndex].time as any,
                  to: processedCandles[processedCandles.length - 1].time as any,
                });
                chartRef.current?.priceScale('right').applyOptions({
                  autoScale: true,
                });
              }, 0);
              chartDataLoadedRef.current = true; // Mark as loaded to prevent subsequent zoom resets
            }
          }

          // Update mode state if loading was triggered
          if (loadMode) {
            setDataMode(loadMode);
          }

          // Store timezone info from API.
          // IMPORTANT: `display_mode` defaults to 'utc' and is NOT overridden by the
          // backend config on first load â€” UTC must be the default when the page opens.
          // We only pull `broker_offset_hours` (needed when user switches to broker mode).
          // If the user has manually picked a mode, we keep their choice entirely.
          if (data.timezone) {
            if (userChangedTimezone.current) {
              // Keep user's manually chosen mode, just refresh broker offset
              setChartTimezone(prev => ({
                ...prev,
                broker_offset_hours: data.timezone.broker_offset_hours ?? prev.broker_offset_hours,
              }));
              console.log('ðŸš« Skipping display_mode override (user manually changed it); refreshed broker offset only');
            } else {
              // Default path: force UTC as the display mode, only adopt broker offset from API
              setChartTimezone(prev => ({
                ...prev,
                broker_offset_hours: data.timezone.broker_offset_hours ?? prev.broker_offset_hours,
                display_mode: 'utc',
              }));
              console.log('ðŸŒ Defaulting chart display_mode to UTC (broker offset from API:', data.timezone.broker_offset_hours, ')');
            }
          }
          console.log(`âœ… Chart data loaded successfully (${data.mode} mode)`);

          // Trigger structure overlay with fresh candle data
          if (showStructure && structureLines) {
            console.log('ðŸ”„ Triggering structure overlay');
            await overlayMarketStructure(processedCandles, forceRefresh);
          }

          return; // Exit if API data loaded successfully
        }
      }
    } catch (error) {
      console.error("API error:", error);
      console.warn("âš ï¸ Unable to load chart data");
      setDataMode('recent'); // Reset to recent on error
    } finally {
      isLoadingChartDataRef.current = false;
    }
  };

  // Load full history function with caching
  const loadFullHistory = useCallback(async () => {
    latestProgressRef.current = { percent: 0, step: 'Counting rows...', total: 0 };
    setLoadProgress({ visible: true, percent: 0, step: 'Counting rows...', total: 0 });

    const cacheKey = activeTimeframe;
    const cachedData = candleCacheRef.current[cacheKey];
    if (cachedData && fullHistoryLoadedRef.current[cacheKey]) {
      const ts = chartRef.current?.timeScale();
      const prevRange = ts?.getVisibleRange();
      const prevBarSpacing = ts?.options()?.barSpacing;
      setChartFromDate(cachedData.fromDate);
      updateLoadedCandles(cachedData.candles, cachedData.totalCount);
      setDataMode('full');
      if (showStructure && structureLines) {
        overlayMarketStructure(cachedData.candles, true);
      }
      if (prevRange && ts) {
        setTimeout(() => {
          ts.setVisibleRange(prevRange);
          if (prevBarSpacing != null) ts.applyOptions({ barSpacing: prevBarSpacing });
        }, 0);
      }
      fullDataDisplayedRef.current[cacheKey] = true;
      setLoadProgress({ visible: false, percent: 100, step: '', total: 0 });
      return;
    }

    setDataMode('loading');
    setChartFromDate('2020-01-01');

    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
      const chartPath = `/trading/chart/backtest-data-stream?symbol=${encodeURIComponent(symbol)}&timeframe=${activeTimeframe}&from_date=2020-01-01&mode=full`;

      const response = await fetchRustFirst(chartPath, apiUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completeData: any = null;

      let hasComplete = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (!line.trim()) continue;
          const msg = JSON.parse(line);

          if (msg.type === 'progress') {
            latestProgressRef.current = {
              percent: msg.percent,
              step: msg.step,
              total: msg.total_estimated ?? 0,
            };
          } else if (msg.type === 'complete') {
            completeData = msg.data;
            latestProgressRef.current = {
              percent: 100,
              step: 'Rendering...',
              total: msg.data.candles?.length || 0,
            };
            hasComplete = true;
            break;
          } else if (msg.type === 'error') {
            console.error('Backend error:', msg.message);
            setDataMode('recent');
            setLoadProgress({ visible: false, percent: 0, step: '', total: 0 });
            return;
          }

          if (i % 20 === 19) {
            await new Promise(r => setTimeout(r, 0));
          }
        }
        if (hasComplete) break;
      }

      if (!completeData) throw new Error('No complete event received');
      const { candles } = completeData;

      if (candles && candles.length > 0) {
        const processedCandles = processCandles(candles);
        cacheFullHistory(cacheKey, processedCandles);
        const ts = chartRef.current?.timeScale();
        const prevRange = ts?.getVisibleRange();
        const prevBarSpacing = ts?.options()?.barSpacing;
        if (candlestickSeriesRef.current) updateLoadedCandles(processedCandles);
        if (prevRange && ts) {
          setTimeout(() => {
            ts.setVisibleRange(prevRange);
            if (prevBarSpacing != null) ts.applyOptions({ barSpacing: prevBarSpacing });
          }, 0);
        }
        setDataMode('full');

        // Close download popup first
        latestProgressRef.current = { percent: 100, step: '', total: 0 };
        setLoadProgress({ visible: false, percent: 100, step: '', total: 0 });

        // Yield control to let Popup 1 close fully
        await new Promise((resolve) => setTimeout(resolve, 50));

        if (showStructure && structureLines) {
          await overlayMarketStructure(processedCandles, true);
        }
        fullDataDisplayedRef.current[cacheKey] = true;
      }
    } catch (error) {
      console.error('Stream error:', error);
      setDataMode('recent');
    } finally {
      setLoadProgress({ visible: false, percent: 100, step: '', total: 0 });
    }
  }, [activeTimeframe, symbol, showStructure, structureLines, updateLoadedCandles, cacheFullHistory]);

  // Jump to specific year/month/day function (refactored to use cache)
  const jumpToDate = useCallback(async (year: string, month: string, day: string = "01") => {
    const centerDate = `${year}-${month}-${day}`;
    console.log('ðŸŽ¯ jumpToDate ENTER', { year, month, day, centerDate, cacheKey: activeTimeframe });

    setIsJumping(true);

    const cacheKey = activeTimeframe;
    const cachedData = candleCacheRef.current[cacheKey];
    console.log('ðŸŽ¯ cache check', { hasCache: !!cachedData, fullLoaded: fullHistoryLoadedRef.current[cacheKey] });

    // Check if we have cached full history for this timeframe
    if (cachedData && fullHistoryLoadedRef.current[cacheKey]) {
      console.log('ðŸŽ¯ CACHED PATH', { branch: fullDataDisplayedRef.current[cacheKey] ? 'else' : 'if' });
      console.log('ðŸ’¾ Cache info:', {
        totalCandles: cachedData.totalCount,
        dateRange: `${cachedData.fromDate} to ${cachedData.toDate}`,
      });

      try {
        if (candlestickSeriesRef.current && chartRef.current && cachedData.candles.length > 0) {
          if (!fullDataDisplayedRef.current[cacheKey]) {
            // First time displaying this cached data for this timeframe
            console.log('ðŸ“Š Displaying cached data for', cacheKey, ':', {
              totalCandles: cachedData.totalCount,
              dateRange: `${cachedData.fromDate} to ${cachedData.toDate}`,
            });
            updateLoadedCandles(cachedData.candles);
            setChartFromDate(cachedData.fromDate);
            setDataMode('full');
            fullDataDisplayedRef.current[cacheKey] = true;
            // Scroll first, overlay draws in next frame â€” prevents 1.5s freeze before scroll
            focusChartOnDate(centerDate, 50, cachedData.candles);
            if (showStructure && structureLines) {
              await overlayMarketStructure(cachedData.candles, true);
            }
          } else {
            // Data & overlay already on chart â€” instant scroll
            updateLoadedCandles(cachedData.candles);
            focusChartOnDate(centerDate, 0, cachedData.candles);
          }
          console.log('ðŸŽ¯ jumpToDate COMPLETE (cached)');
        }
      } catch (error) {
        console.error('âŒ Error using cache:', error);
      } finally {
        setIsJumping(false);
      }
      return cachedData.candles;
    }

    // No cache available - fetch from API (fallback to original behavior)
    console.log('âš ï¸ No cache available, fetching from API...');
    setDataMode('loading');

    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
      const chartPath = `/trading/chart/backtest-data?symbol=${encodeURIComponent(symbol)}&timeframe=${activeTimeframe}&center_date=${centerDate}`;

      console.log('ðŸ”„ Fetching windowed data:', chartPath);
      const response = await fetchRustFirst(chartPath, apiUrl);

      if (response.ok) {
        const data = await response.json();
        console.log('âœ… Windowed data received:', {
          mode: data.mode,
          center_date: data.center_date,
          candles: data.candles?.length,
        });

        if (data.candles && candlestickSeriesRef.current && chartRef.current) {
          // Process candles
          const processedCandles = processCandles(data.candles);

          updateLoadedCandles(processedCandles, data.candles_count || processedCandles.length);

          // Update session zones to match window
          setChartFromDate(getWindowStartDate(centerDate));

          // Don't set to 'recent' - keep as 'full' to prevent auto-refresh
          // Window mode should not trigger auto-refresh
          setDataMode('full');

          // Scroll chart to center date
          focusChartOnDate(centerDate, 50, processedCandles);

          // Defer overlay to next frame so scroll renders first without freeze
          if (showStructure && structureLines) {
            await overlayMarketStructure(processedCandles, true);
          }
          console.log(`âœ… Jumped to ${centerDate} successfully`);
          return processedCandles;
        }
      }
    } catch (error) {
      console.error('âŒ Jump to date error:', error);
      setDataMode('recent');
    } finally {
      setIsJumping(false);
    }
    return undefined;
  }, [activeTimeframe, symbol, showStructure, structureLines, updateLoadedCandles, focusChartOnDate]);

  // Keep latest jumpToDate in ref so deep-link retry never gets cancelled on re-render
  jumpToDateRef.current = jumpToDate;

  // Handle deep-link from Vibranium Guide / Case Finder: /mt5/trades?date=YYYY-MM-DD(&ts=UNIX_SEC)
  useEffect(() => {
    const dateParam = searchParams.get("date");
    if (!dateParam || !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) return;
    const tsParam = searchParams.get("ts");
    const parsedTs = tsParam && /^\d+$/.test(tsParam) ? Number(tsParam) : null;
    pendingDeepLinkDateRef.current = dateParam;
    pendingDeepLinkTsRef.current = parsedTs && Number.isFinite(parsedTs) ? parsedTs : null;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("date");
    nextParams.delete("ts");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  // Execute pending deep-link jump once chart & series are mounted
  useEffect(() => {
    const dateStr = pendingDeepLinkDateRef.current;
    if (!dateStr) return;
    const [y, m] = dateStr.split("-");
    setSelectedYear(y);
    setSelectedMonth(m);

    let attempts = 0;
    const maxAttempts = 25;
    const interval = window.setInterval(() => {
      attempts += 1;
      const target = pendingDeepLinkDateRef.current;
      if (!target) {
        window.clearInterval(interval);
        return;
      }
      if (chartRef.current && candlestickSeriesRef.current && jumpToDateRef.current) {
        const targetTs = pendingDeepLinkTsRef.current;
        pendingDeepLinkDateRef.current = null;
        pendingDeepLinkTsRef.current = null;
        window.clearInterval(interval);
        const [py, pm, pd] = target.split("-");
        void (async () => {
          const loadedCandles = await jumpToDateRef.current?.(py, pm, pd);
          if (targetTs && loadedCandles && loadedCandles.length > 0 && chartRef.current) {
            const idx = loadedCandles.findIndex((c) => c.time >= targetTs);
            if (idx >= 0) {
              requestAnimationFrame(() => {
                chartRef.current?.timeScale().setVisibleLogicalRange({
                  from: (idx - 110) as any,
                  to: (idx + 110) as any,
                });
                chartRef.current?.priceScale("right").applyOptions({ autoScale: true });
              });
            }
          }
        })();
        return;
      }
      if (attempts >= maxAttempts) {
        pendingDeepLinkDateRef.current = null;
        pendingDeepLinkTsRef.current = null;
        window.clearInterval(interval);
      }
    }, 150);

    return () => window.clearInterval(interval);
  }, [searchParams]);

  // Handle year change - jump to January of selected year
  // Handle timeframe change - keep visible center date and reset zoom/auto-scale
  const handleTimeframeChange = (newTimeframe: string) => {
    if (chartRef.current) {
      const timeScale = chartRef.current.timeScale();
      const visibleRange = timeScale.getVisibleRange();
      if (visibleRange) {
        const centerTime = ((visibleRange.from as number) + (visibleRange.to as number)) / 2;
        timeframeSwitchCenterTimeRef.current = centerTime;
        console.log("â±ï¸ Saved center time for timeframe switch:", new Date(centerTime * 1000).toISOString());
      }
    }
    setActiveTimeframe(newTimeframe);
  };

  const handleYearChange = useCallback((newYear: string) => {
    setSelectedYear(newYear);
    setSelectedMonth("01"); // Reset to January when year changes
    jumpToDate(newYear, "01");
  }, [jumpToDate]);

  // Handle month change - jump to selected month of current year
  const handleMonthChange = useCallback((newMonth: string) => {
    setSelectedMonth(newMonth);
    jumpToDate(selectedYear, newMonth);
  }, [jumpToDate, selectedYear]);

  const handleTradeClick = useCallback(async (trade: MonthlyTradeDetail) => {
    setIsModalOpen(false);

    const { year, month, timestamp: tradeTimestamp } = parseTradeEntryTimestamp(trade.entry_time);

    const loadedCandles = await jumpToDate(year, month);

    const timeScale = chartRef.current?.timeScale();
    if (!timeScale) return;

    const cacheKey = activeTimeframe;
    const cachedData = candleCacheRef.current[cacheKey];
    const candlesToSearch = loadedCandles || (cachedData && fullHistoryLoadedRef.current[cacheKey]
      ? cachedData.candles
      : chartCandles);

    if (candlesToSearch && candlesToSearch.length > 0) {
      const idx = candlesToSearch.findIndex((c) => c.time >= tradeTimestamp);
      if (idx >= 0) {
        requestAnimationFrame(() => {
          timeScale.setVisibleLogicalRange({
            from: (idx - 50) as any,
            to: (idx + 100) as any,
          });
          chartRef.current?.priceScale('right').applyOptions({
            autoScale: true,
          });
        });
      }
    }
  }, [jumpToDate, activeTimeframe, chartCandles]);

  // Handle timezone change - extracted so it can be reused by the toolbar
  const handleTimezoneChange = useCallback((newMode: "utc" | "broker" | "local") => {
    console.log("ðŸ”„ TIMEZONE CHANGE TRIGGERED");
    console.log("  Previous mode:", chartTimezoneRef.current.display_mode);
    console.log("  New mode:", newMode);
    console.log("  Previous state:", chartTimezoneRef.current);

    // Mark that user manually changed timezone
    userChangedTimezone.current = true;
    console.log("  ðŸ”’ User changed timezone flag set to TRUE");

    const newTimezone = { ...chartTimezoneRef.current, display_mode: newMode };
    console.log("  New state to set:", newTimezone);

    setChartTimezone(newTimezone);
    console.log("  âœ… setChartTimezone called");

    // Update chart localization in real-time
    if (chartRef.current) {
      console.log("  ðŸ“Š Chart ref exists, updating options...");

      chartRef.current.applyOptions({
        localization: {
          locale: "en-US",
          timeFormatter: (time: number) => {
            return formatChartTime(time, newMode, newTimezone.broker_offset_hours);
          },
        },
      });
      console.log("  âœ… applyOptions called with new formatter");

      const timeScale = chartRef.current.timeScale();
      const visibleRange = timeScale.getVisibleRange();
      console.log("  Current visible range:", visibleRange);

      if (visibleRange) {
        const tempRange = {
          from: (visibleRange.from as number) - 0.0001,
          to: (visibleRange.to as number) + 0.0001,
        };
        console.log("  Setting temp range:", tempRange);
        timeScale.setVisibleRange(tempRange as any);

        setTimeout(() => {
          if (chartRef.current) {
            console.log("  Restoring original range:", visibleRange);
            chartRef.current.timeScale().setVisibleRange(visibleRange);
            console.log("  âœ… Force redraw complete");
          }
        }, 10);
      } else {
        console.warn("  âš ï¸ No visible range available");
      }
    } else {
      console.warn("  âš ï¸ Chart ref not available");
    }

    console.log("ðŸ”„ TIMEZONE CHANGE HANDLER COMPLETE\n");
  }, []);

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    if (!chartRef.current) return;
    const ts = chartRef.current.timeScale();
    const current = ts.options().barSpacing ?? 8;
    ts.applyOptions({ barSpacing: Math.min(current * 1.2, 30) });
  }, []);

  const handleZoomOut = useCallback(() => {
    if (!chartRef.current) return;
    const ts = chartRef.current.timeScale();
    const current = ts.options().barSpacing ?? 8;
    ts.applyOptions({ barSpacing: Math.max(current / 1.2, 0.01) });
  }, []);

  const handleResetZoom = useCallback(() => {
    if (!chartRef.current) return;
    chartRef.current.priceScale('right').applyOptions({ autoScale: true });
    chartRef.current.timeScale().applyOptions({ barSpacing: 8 });
  }, []);

  // Guard to prevent concurrent executions
  const overlayGuardRef = useRef(false);

  // Track structure lines version to skip redundant redraws on 30s refetch
  const structureLinesVersionRef = useRef('');

  // Store the latest labels so they can be re-rendered when the user pans/zooms
  const structureLabelsRef = useRef<Array<{
    time: number;
    price: number;
    color: string;
    text: string;
    isResistance: boolean;
  }>>([]);

  // Render structure labels as HTML overlay on the chart container.
  // lightweight-charts v5 has no setMarkers, so we position <span> elements
  // using series.priceToCoordinate() and series.timeToCoordinate().
  const renderStructureLabelsOverlay = (
    labels: Array<{
      time: number;
      price: number;
      color: string;
      text: string;
      isResistance: boolean;
    }>,
  ) => {
    structureLabelsRef.current = labels;
    const overlayEl = document.getElementById('structure-labels-overlay');
    if (!overlayEl || !chartRef.current || !candlestickSeriesRef.current) return;

    overlayEl.innerHTML = '';
    const series = candlestickSeriesRef.current;

    for (const lbl of labels) {
      // timeToCoordinate is on the timeScale, not on the series
      const x = chartRef.current.timeScale().timeToCoordinate(lbl.time as any);
      const y = series.priceToCoordinate(lbl.price);
      if (x === null || y === null) continue;

      const span = document.createElement('span');
      span.textContent = lbl.text;
      span.style.position = 'absolute';
      // Translate to center horizontally and offset vertically from the line
      span.style.transform = 'translateX(-50%)';
      // Resistance labels above the line, support labels below
      span.style.top = lbl.isResistance
        ? `${Math.max(2, (y as number) - 18)}px`
        : `${(y as number) + 4}px`;
      span.style.left = `${x as number}px`;
      span.style.color = lbl.color;
      span.style.fontSize = '10px';
      span.style.fontWeight = '600';
      span.style.fontFamily = 'monospace';
      span.style.background = 'rgba(17, 24, 39, 0.85)';
      span.style.padding = '1px 5px';
      span.style.borderRadius = '3px';
      span.style.border = `1px solid ${lbl.color}`;
      span.style.whiteSpace = 'nowrap';
      span.style.pointerEvents = 'none';
      overlayEl.appendChild(span);
    }
  };

  const renderTradesLabels = (trades: BacktestTrade[]) => {
    const overlayEl = document.getElementById('trades-labels-overlay');
    if (!overlayEl || !chartRef.current || !candlestickSeriesRef.current) return;
    overlayEl.innerHTML = '';
    const series = candlestickSeriesRef.current;
    const lastCandle = chartCandles.length > 0 ? chartCandles[chartCandles.length - 1]?.time : null;

    for (const trade of trades) {
      const endTs = trade.exit_time_ts ?? lastCandle;
      if (!endTs) continue;
      const midTime = Math.floor((trade.entry_time_ts + endTs) / 2) as any;
      const labels = [
        { price: trade.entry_price, color: '#3b82f6', text: `Entry ${trade.entry_price}` },
      ];
      if (trade.sl !== null) labels.push({ price: trade.sl, color: '#ef4444', text: `SL ${trade.sl}` });
      if (trade.tp !== null) labels.push({ price: trade.tp, color: '#22c55e', text: `TP ${trade.tp}` });

      for (const lbl of labels) {
        const x = chartRef.current.timeScale().timeToCoordinate(midTime);
        const y = series.priceToCoordinate(lbl.price);
        if (x === null || y === null) continue;
        const span = document.createElement('span');
        span.textContent = lbl.text;
        span.style.position = 'absolute';
        span.style.transform = 'translateX(-50%)';
        span.style.top = `${(y as number) - 10}px`;
        span.style.left = `${x as number}px`;
        span.style.color = lbl.color;
        span.style.fontSize = '10px';
        span.style.fontWeight = '600';
        span.style.fontFamily = 'monospace';
        span.style.background = 'rgba(17, 24, 39, 0.85)';
        span.style.padding = '1px 5px';
        span.style.borderRadius = '3px';
        span.style.border = `1px solid ${lbl.color}`;
        span.style.whiteSpace = 'nowrap';
        span.style.pointerEvents = 'none';
        overlayEl.appendChild(span);
      }
    }
  };

  const overlayTradeEntries = () => {
    if (tradesPrimitiveRef.current && candlestickSeriesRef.current) {
      try { candlestickSeriesRef.current.detachPrimitive(tradesPrimitiveRef.current); } catch (e) { }
    }
    tradesPrimitiveRef.current = null;
    const tradesEl = document.getElementById('trades-labels-overlay');
    if (tradesEl) tradesEl.innerHTML = '';

    if (!showTrades || !backtestTradesData || !chartRef.current || !candlestickSeriesRef.current) {
      return;
    }

    const trades = backtestTradesData.trades ?? [];
    if (trades.length === 0) {
      return;
    }

    console.log('ðŸ’¼ Trades overlay activated. Loaded trades:', trades.length);
    const lastCandle = chartCandles.length > 0 ? chartCandles[chartCandles.length - 1]?.time : null;

    // ponytail: all lines drawn via canvas primitive, no series needed
    const primitive = tradesPrimitiveRef.current ?? new TradesOverlayPrimitive();
    candlestickSeriesRef.current.attachPrimitive(primitive);
    const entries: TradeOverlayEntry[] = trades.map(t => ({
      type: t.type, entry_price: t.entry_price, sl: t.sl, tp: t.tp,
      profit: t.profit, entry_time_ts: t.entry_time_ts, exit_time_ts: t.exit_time_ts,
    }));
    primitive.setTrades(entries);
    primitive.setLastCandleTime(lastCandle as number | null);
    primitive.setTimeframe(activeTimeframe); // Pass active timeframe
    tradesPrimitiveRef.current = primitive;
    renderTradesLabels(trades);
  };

  const overlayMarketStructure = async (candles?: Array<{ time: number, open: number, high: number, low: number, close: number }>, forceRefresh = false) => {
    if (!chartRef.current || !showStructure || !structureLines) return;

    // Prevent concurrent executions
    if (overlayGuardRef.current) {
      console.log('â¸ï¸ overlayMarketStructure already running, skipping');
      return;
    }
    overlayGuardRef.current = true;

    // Use provided candles or fall back to state (for effect-triggered calls)
    const candlesToUse = candles ?? chartCandles;

    // Clear primitive lines
    structurePrimitiveRef.current?.setLines([]);

    const linesToDraw: StructureLineItem[] = buildStructureOverlayLines({
      candlesToUse,
      structureLines,
      activeTimeframe,
      chartFromDate,
      priceDecimals,
      structurePriceTolerance,
    });

    const totalLines = linesToDraw.length;

    // Show drawing progress popup
    setDrawLineProgress({ visible: true, percent: 0, current: 0, total: totalLines });

    // Draw in chunks of 50 lines to keep progress animation smooth (primitive update is instant)
    const chunkSize = Math.max(10, Math.ceil(totalLines / 20));
    for (let startIdx = 0; startIdx < totalLines; startIdx += chunkSize) {
      const endIdx = Math.min(startIdx + chunkSize, totalLines);
      const percent = Math.round((endIdx / totalLines) * 100);
      
      // Update progress state
      setDrawLineProgress({ visible: true, percent, current: endIdx, total: totalLines });

      // Yield control (10ms)
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Set lines to primitive at the end
    structurePrimitiveRef.current?.setLines(linesToDraw);

    // Hide progress popup
    setDrawLineProgress({ visible: false, percent: 100, current: totalLines, total: totalLines });

    console.log('\nâœ… ===== OVERLAY COMPLETE =====');
    console.log('Total structure lines parsed:', totalLines);
    
    overlayGuardRef.current = false;
  };

  // Apply structure overlay when data changes or toggle state changes
  // Note: activeTimeframe changes are handled by loadChartData -> overlayMarketStructure(forceRefresh)
  useEffect(() => {
    // Handle toggle OFF state
    if (!showStructure) {
      structurePrimitiveRef.current?.setLines([]);
      structurePrimitiveRef.current?.setVisible(false);
      structureLinesVersionRef.current = '';

      const overlayEl = document.getElementById('structure-labels-overlay');
      if (overlayEl) {
        overlayEl.innerHTML = '';
      }
      return;
    }

    // Only draw when structure data actually changed (hash comparison prevents
    // redundant redraws from 30s refetch cycles with identical data)
    if (showStructure && structureLines && chartRef.current && candlestickSeriesRef.current && chartCandles.length > 0) {
      structurePrimitiveRef.current?.setVisible(true);
      const hash = computeStructureHash(activeTimeframe, chartCandles, structureLines);
      if (hash !== structureLinesVersionRef.current) {
        structureLinesVersionRef.current = hash;
        overlayMarketStructure(chartCandles);
      }
    }
  }, [showStructure, structureLines, chartCandles, activeTimeframe]);

  // Update session-zone shadows when data or toggle changes
  useEffect(() => {
    const primitive = sessionZonesPrimitiveRef.current;
    if (!primitive) {
      console.warn('⚠️  Session zones primitive not initialized');
      return;
    }

    const isIntraday = activeTimeframe === "M15" || activeTimeframe === "H1";
    primitive.setVisible(showSessions && isIntraday);

    const zones = sessionZonesData?.zones ?? [];
    const boxes: SessionZoneBox[] = zones
      .filter((z) => z.end_time > z.start_time)
      .map((z) => ({
        start: z.start_time,
        end: z.end_time,
        session: z.session,
        open: z.status === "OPEN",
      }));

    primitive.setBoxes(boxes);
    console.log('✅ Session zones updated successfully');
  }, [sessionZonesData, showSessions, activeTimeframe]);

  // Toggle EMA 200 visibility
  useEffect(() => {
    console.log('📉 [EMA DEBUG] showEMA200 toggled:', showEMA200);
    if (ema200SeriesRef.current) {
      ema200SeriesRef.current.applyOptions({ visible: showEMA200 });
      console.log('ðŸ“‰ [EMA DEBUG] EMA 200 visibility set to:', showEMA200);
    } else {
      console.warn('ðŸ“‰ [EMA DEBUG] âš ï¸ Cannot toggle EMA 200 â€” series ref is NULL');
    }
  }, [showEMA200]);

  // On first chart data load â€” mark as loaded (zoom range is handled by loadChartData)
  useEffect(() => {
    console.log('ðŸ“ ChartCandles effect: trigger', {
      chartRef: !!chartRef.current,
      len: chartCandles.length,
      loaded: chartDataLoadedRef.current,
      first: chartCandles[0]?.time,
      last: chartCandles[chartCandles.length - 1]?.time,
    });
    if (!chartRef.current || chartCandles.length === 0 || chartDataLoadedRef.current) return;
    chartDataLoadedRef.current = true;
    // Disabled to prevent squashing/zooming out all history on refresh. The latest 250 candles zoom is managed by loadChartData.
    // const ts = chartRef.current.timeScale();
    // const first = chartCandles[0].time;
    // const last = chartCandles[chartCandles.length - 1].time;
    // const pad = (last - first) * 0.02;
    // ts.setVisibleRange({ from: (first - pad) as any, to: (last + pad) as any });
  }, [chartCandles]);

  // Toggle trade entries overlay
  useEffect(() => {
    overlayTradeEntries();
  }, [showTrades, backtestTradesData]);

  // Sync progress ref â†’ state at 60fps during loading (avoids React batching swallows)
  useEffect(() => {
    if (!loadProgress.visible) return;
    let rafId: number;
    let currentPercent = 0;

    const sync = () => {
      setLoadProgress(prev => {
        // Guard: don't update if modal already closed
        if (!prev.visible) return prev;

        const l = latestProgressRef.current;

        let target = l.percent;
        // If backend hasn't reported progress yet, creep from 0% up to 18% slowly
        if (target <= 0) {
          currentPercent = Math.min(18, currentPercent + 0.12);
        } else {
          currentPercent = currentPercent + (target - currentPercent) * 0.15;
        }

        const displayVal = Math.min(100, Math.round(currentPercent));
        const displayStep = l.step || prev.step || 'Counting rows...';
        const displayTotal = l.total || prev.total || 0;

        // Auto-close once interpolated value hits 100 and backend confirms done
        if (displayVal >= 100 && target >= 100) {
          return { visible: false, percent: 100, step: '', total: displayTotal };
        }

        return displayVal !== prev.percent || displayStep !== prev.step || displayTotal !== prev.total
          ? { visible: true, percent: displayVal, step: displayStep, total: displayTotal }
          : prev;
      });
      rafId = requestAnimationFrame(sync);
    };
    rafId = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(rafId);
  }, [loadProgress.visible]);

  const loadTradeHistory = async () => {
    if (activeTimeframe !== "M1") return; // Skip in backtest mode
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';


      const response = await fetchRustFirst(
        `/trading/trades/history?days=30&symbol=${encodeURIComponent(symbol)}`,
        apiUrl
      );



      if (response.ok) {
        const data = await response.json();


        if (data.trades) {
          setTrades(data.trades);
          setStats({
            total_trades: data.total_trades ?? 0,
            win_rate: data.win_rate ?? 0,
            total_pnl: data.total_pnl ?? 0,
            open_positions: data.open_positions ?? 0,
          });

          return;
        }
      }
    } catch (error) {
      console.error("Error loading trades:", error);
      console.warn('âš ï¸ Unable to load trades data from MT5');
    }
  };

  const filterTrades = useCallback((filter: string) => {
    setActiveFilter(filter);
  }, []);

  const changeTimeframe = useCallback((tf: string) => {
    console.log('ðŸ”„ Changing timeframe to:', tf);

    if (chartRef.current) {
      const timeScale = chartRef.current.timeScale();
      const visibleRange = timeScale.getVisibleRange();
      if (visibleRange) {
        const centerTime = ((visibleRange.from as number) + (visibleRange.to as number)) / 2;
        timeframeSwitchCenterTimeRef.current = centerTime;
        console.log("â±ï¸ Saved center time for timeframe switch:", new Date(centerTime * 1000).toISOString());
      }
    }

    // Check if we need to clear cache
    const previousTimeframe = activeTimeframe;
    const hasCachedData = !!(candleCacheRef.current[tf] && fullHistoryLoadedRef.current[tf]);
    if (previousTimeframe !== tf) {
      // Timeframe changed - check if new timeframe has cached data
      if (hasCachedData) {
        console.log(`âœ… Timeframe ${tf} has cached data - will use cache`);
        setDataMode('full'); // Mark as full since we have cached data
      } else {
        console.log(`âš ï¸ Timeframe ${tf} has no cache - need to load data`);
        setDataMode('recent'); // Reset to recent mode for new timeframe
        // Note: Don't clear cache for old timeframe - keep it for when user switches back
      }
    }

    setActiveTimeframe(tf);

    // Reload with current mode (will use cache if available)
    if (chartRef.current && candlestickSeriesRef.current) {
      // If we have cache for this timeframe, use it instead of API call
      const cacheKey = tf;
      if (hasCachedData) {
        console.log('âš¡ Using cached data for timeframe change');
        const cachedData = candleCacheRef.current[cacheKey];

        // Display cached data immediately
        updateLoadedCandles(cachedData.candles, cachedData.totalCount);
        setChartFromDate(cachedData.fromDate);
        if (showStructure && structureLines) {
          overlayMarketStructure(cachedData.candles, true);
        }
        fullDataDisplayedRef.current[cacheKey] = true;
      } else {
        // No cache - fetch from API
        loadChartData(true, 'recent', tf);
      }
    }
  }, [activeTimeframe, showStructure, structureLines, updateLoadedCandles]);

  const handleToggleStructure = useCallback(() => setShowStructure((prev) => !prev), []);
  const handleToggleSessions = useCallback(() => setShowSessions((prev) => !prev), []);
  const handleToggleEMA200 = useCallback(() => setShowEMA200((prev) => !prev), []);
  const handleToggleTrades = useCallback(() => setShowTrades((prev) => !prev), []);
  const handleRefreshChart = useCallback(() => {
    loadChartData(true, dataMode as "recent" | "full");
  }, [dataMode]);
  const handleLoadAllHistory = useCallback(() => {
    loadChartData(true, "full");
  }, []);
  const handleCloseModal = useCallback(() => setIsModalOpen(false), []);

  // DISABLED: year dropdown handler
  // const changeYear = (year: string) => {
  //   setActiveYear(year);
  //   monthsInitialized.current = false;
  //   if (chartRef.current && candlestickSeriesRef.current) {
  //     loadChartData(true, year);
  //   }
  // };

  // DISABLED: month scroll handler
  // const jumpToMonth = (unixStart: number) => {
  //   if (!chartRef.current) return;
  //   const ts = chartRef.current.timeScale();
  //   const vr = ts.getVisibleRange();
  //   if (!vr) return;
  //   const w = (vr.to as number) - (vr.from as number);
  //   ts.setVisibleRange({ from: unixStart as any, to: (unixStart + w) as any });
  // };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!chartContainerRef.current?.offsetParent) return;
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA") return;
      if (!chartRef.current) return;
      const ts = chartRef.current.timeScale();
      if (e.key === "ArrowLeft" && !e.shiftKey) {
        e.preventDefault();
        const lr = ts.getVisibleLogicalRange();
        if (!lr) return;
        const w = lr.to - lr.from;
        ts.setVisibleLogicalRange({ from: lr.from - w, to: lr.to - w });
      } else if (e.key === "ArrowRight" && !e.shiftKey) {
        e.preventDefault();
        const lr = ts.getVisibleLogicalRange();
        if (!lr) return;
        const w = lr.to - lr.from;
        ts.setVisibleLogicalRange({ from: lr.from + w, to: lr.to + w });
      } else if (e.key === "ArrowLeft" && e.shiftKey) {
        e.preventDefault();
        const vr = ts.getVisibleRange();
        if (!vr) return;
        const from = vr.from as number;
        const w = (vr.to as number) - from;
        const d = new Date(from * 1000);
        d.setUTCMonth(d.getUTCMonth() - 1);
        const newFrom = Math.floor(d.getTime() / 1000);
        ts.setVisibleRange({ from: newFrom as any, to: (newFrom + w) as any });
      } else if (e.key === "ArrowRight" && e.shiftKey) {
        e.preventDefault();
        const vr = ts.getVisibleRange();
        if (!vr) return;
        const from = vr.from as number;
        const w = (vr.to as number) - from;
        const d = new Date(from * 1000);
        d.setUTCMonth(d.getUTCMonth() + 1);
        const newFrom = Math.floor(d.getTime() / 1000);
        ts.setVisibleRange({ from: newFrom as any, to: (newFrom + w) as any });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const filteredTrades = useMemo(
    () => filterTradesList(trades, activeFilter),
    [trades, activeFilter]
  );

  const selectedMonthLabel = useMemo(
    () => AVAILABLE_MONTHS.find((m) => m.value === selectedMonth)?.label ?? selectedMonth,
    [selectedMonth]
  );
  const totalTradesBadge = activeTimeframe === "M1" ? "LIVE M1" : `${selectedYear} BACKTEST`;
  const totalTradesSubtitle = activeTimeframe === "M1" ? "Last 30 days history" : `Jan - ${selectedMonthLabel} ${selectedYear}`;
  const winRateSubtitleSuffix = activeTimeframe === "M1" ? "Live session" : "Cumulative period";
  const totalPnlSubtitle = `Jan - ${selectedMonthLabel} ${selectedYear}`;

  const instrumentSlot = useMemo(() => <InstrumentSelector align="left" />, []);
  const chartTitle = useMemo(
    () => (
      <span className="text-xl font-semibold inline-flex items-center gap-2">
        <TrendingUp size={18} aria-hidden="true" /> {symbol} {activeTimeframe} Chart
      </span>
    ),
    [symbol, activeTimeframe]
  );

  return (
    <div
      style={{
        background: "var(--bg-deepspace)",
        minHeight: "100vh",
        width: "100%",
        position: "relative",
        overflowX: "auto",
        overflowY: "auto"
      }}
    >
      <Particles
        id="tsparticles-trades"
        options={PARTICLES_OPTIONS}
        className="fixed inset-0 pointer-events-none"
        style={{ zIndex: 0 }}
      />

      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          zIndex: 1,
          background:
            "radial-gradient(circle at 20% 50%, rgba(59, 130, 246, 0.15) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(139, 92, 246, 0.15) 0%, transparent 50%), radial-gradient(circle at 50% 80%, rgba(16, 185, 129, 0.1) 0%, transparent 50%), var(--bg-deepspace)",
        }}
      />

      {/* Main Content Container */}
      <div
        className="relative z-10"
        style={{
          width: "100%",
          paddingLeft: "var(--sidebar-offset, 250px)",
          transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
          minHeight: "calc(100vh - 0px)" // Full height minus any top offset
        }}
      >
        <div className="w-full px-4 sm:px-6 md:px-8 xl:px-12 max-w-[1920px] mx-auto py-6 md:py-8">

          {/* Page Header */}
          <div className="flex items-center gap-4 mb-8">
            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-md hover:scale-105 transition-transform duration-200 ease-out shadow-[0_0_15px_rgba(var(--neon-blue-rgb),0.15)] select-none">
              <BarChart3 size={26} aria-hidden="true" className="text-[var(--text-primary)]" />
            </div>
            <div>
              <h1 className="text-[36px] font-bold text-[var(--text-primary)] leading-none mb-1">
                Activity
              </h1>
              <p className="text-[var(--text-tertiary)] text-base">
                View your trades, analyze performance, and track live positions
              </p>
            </div>
          </div>

          {/* Stats Grid - Theme 09 Sapphire Platinum Sovereign Cards */}
          <TradesStatsGrid
            stats={stats}
            totalTradesBadge={totalTradesBadge}
            totalTradesSubtitle={totalTradesSubtitle}
            winRateSubtitleSuffix={winRateSubtitleSuffix}
            totalPnlSubtitle={totalPnlSubtitle}
          />

          {/* Chart Section */}
          <div className="glass-card mb-8">
            <div className="mb-5">
              <ChartToolbar
                instrumentSlot={instrumentSlot}
                title={chartTitle}
                activeTimeframe={activeTimeframe}
                onTimeframeChange={changeTimeframe}
                selectedYear={selectedYear}
                onYearChange={handleYearChange}
                selectedMonth={selectedMonth}
                onMonthChange={handleMonthChange}
                availableYears={availableChartYears}
                availableMonths={AVAILABLE_MONTHS}
                chartTimezone={chartTimezone}
                onTimezoneChange={handleTimezoneChange}
                showStructure={showStructure}
                onToggleStructure={handleToggleStructure}
                showSessions={showSessions}
                onToggleSessions={handleToggleSessions}
                showEMA200={showEMA200}
                onToggleEMA200={handleToggleEMA200}
                showTrades={showTrades}
                onToggleTrades={handleToggleTrades}
                structureLines={structureLines}
                sessionZonesData={sessionZonesData}
                backtestTradesData={backtestTradesData}
                isFullHistoryLoaded={!!fullHistoryLoadedRef.current[activeTimeframe]}
                dataMode={dataMode}
                candlesCount={candlesCount}
                onRefresh={handleRefreshChart}
                onLoadFullHistory={loadFullHistory}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onResetZoom={handleResetZoom}
                isJumping={isJumping}
              />
            </div>
            <div
              ref={chartContainerRef}
              id="chart-container"
              className="w-full rounded-xl overflow-hidden relative bg-[#F0F6FF]/40"
              style={{ height: "700px" }}
            >
              <div
                id="structure-labels-overlay"
                className="absolute inset-0 pointer-events-none overflow-hidden"
                style={{ zIndex: 10 }}
              />
              <div
                id="trades-labels-overlay"
                className="absolute inset-0 pointer-events-none overflow-hidden"
                style={{ zIndex: 11 }}
              />
            </div>
          </div>

          <TradesBottomPanel
            activeBottomTab={activeBottomTab}
            onTabChange={setActiveBottomTab}
            filteredTrades={filteredTrades}
            activeFilter={activeFilter}
            onFilterChange={filterTrades}
            onLoadAllHistory={handleLoadAllHistory}
            monthlyPNL={monthlyPNL}
            availableSummaryYears={availableSummaryYears}
            monthlySummaryYearFilter={monthlySummaryYearFilter}
            onMonthlySummaryYearFilterChange={setMonthlySummaryYearFilter}
            monthlySummaryPerformanceFilter={monthlySummaryPerformanceFilter}
            onMonthlySummaryPerformanceFilterChange={setMonthlySummaryPerformanceFilter}
            onMonthRowClick={handleMonthRowClick}
          />
        </div>

        <TradesProgressModals
          loadProgress={loadProgress}
          drawLineProgress={drawLineProgress}
          variant="light"
        />

        <MonthlyTradesModal
          isOpen={isModalOpen}
          modalTitle={modalTitle}
          isLoadingTrades={isLoadingTrades}
          selectedMonthTrades={selectedMonthTrades}
          onClose={handleCloseModal}
          onTradeClick={handleTradeClick}
        />

        {/* Footer - Sticky to bottom */}
        <div>
          <MT5Footer />
        </div>
      </div>
    </div>
  );
}

