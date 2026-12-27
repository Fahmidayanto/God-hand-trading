import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Search, ArrowLeft, TrendingUp, TrendingDown, ExternalLink, ChevronRight, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  SessionZonesPrimitive,
  type SessionZoneBox,
} from "@/components/valuecell/charts/session-zones-primitive";
import { useMt5Symbol } from "./useMt5Symbol";

const RUST_API_URL = "http://127.0.0.1:8090/api/v1";

interface CaseTradeItem {
  ticket: number;
  direction: "BUY" | "SELL";
  entry_time: number;
  exit_time: number | null;
  entry_price: number;
  exit_price: number | null;
  sl: number | null;
  tp: number | null;
  net_profit: number;
  session: string | null;
  choch_time: number;
  choch_price: number;
  choch_anchor_time: number;
  bos_time: number;
  bos_price: number;
  bos_anchor_time: number;
  bars_choch_to_bos: number;
  pre_move_usd: number;
  mfe_usd: number;
  mfe_ratio_pct: number;
}

interface CasesResponse {
  symbol: string;
  year: number;
  total_bos1: number;
  count: number;
  wins: number;
  losses: number;
  total_net_profit: number;
  cases: CaseTradeItem[];
}

interface CaseCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
}

interface OverlayLineLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  bg: string;
}

interface PositionBoxRect {
  left: number;
  width: number;
  entryY: number;
  tpY: number | null;
  slY: number | null;
  isBuy: boolean;
  netProfit: number;
}

function fmtTime(ts: number): string {
  return new Date(ts * 1000).toISOString().slice(0, 16).replace("T", " ");
}

function buildSessionZonesFromCandles(candles: CaseCandle[]): SessionZoneBox[] {
  if (candles.length === 0) return [];
  const zones: SessionZoneBox[] = [];
  const sessionOfHour = (h: number): string => {
    if (h >= 0 && h < 7) return "Sydney_Tokyo_Overlap";
    if (h >= 7 && h < 8) return "Asia";
    if (h >= 8 && h < 9) return "Tokyo_London_Overlap";
    if (h >= 9 && h < 13) return "London";
    if (h >= 13 && h < 17) return "London_NewYork_Overlap";
    if (h >= 17 && h < 21) return "NewYork";
    return "Sydney";
  };

  let curSession = sessionOfHour(new Date(candles[0].time * 1000).getUTCHours());
  let start = candles[0].time;
  for (let i = 1; i < candles.length; i++) {
    const t = candles[i].time;
    const sess = sessionOfHour(new Date(t * 1000).getUTCHours());
    if (sess !== curSession) {
      zones.push({ start, end: t, session: curSession, open: false });
      curSession = sess;
      start = t;
    }
  }
  zones.push({
    start,
    end: candles[candles.length - 1].time + 900,
    session: curSession,
    open: false,
  });
  return zones;
}

function CaseChartModal({
  item,
  symbol,
  onClose,
}: {
  item: CaseTradeItem;
  symbol: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [candles, setCandles] = useState<CaseCandle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [labels, setLabels] = useState<OverlayLineLabel[]>([]);
  const [posBox, setPosBox] = useState<PositionBoxRect | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      symbol,
      anchor_time: String(item.choch_anchor_time),
      bos_time: String(item.bos_time),
      bars_left: "80",
      bars_right: "80",
    });
    fetch(`${RUST_API_URL}/cases/chart?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setCandles(data.candles ?? []);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Gagal memuat candle MinIO");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [item, symbol]);

  useEffect(() => {
    if (!containerRef.current || candles.length === 0) return;
    const el = containerRef.current;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { color: "#ffffff" },
        textColor: "#334155",
      },
      grid: {
        vertLines: { color: "rgba(148, 163, 184, 0.14)" },
        horzLines: { color: "rgba(148, 163, 184, 0.14)" },
      },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        borderColor: "rgba(148, 163, 184, 0.35)",
      },
      rightPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.35)",
      },
      crosshair: { mode: 0 },
    });
    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#06b6d4",
      downColor: "#f43f5e",
      borderUpColor: "#06b6d4",
      borderDownColor: "#f43f5e",
      wickUpColor: "#06b6d4",
      wickDownColor: "#f43f5e",
    });
    candleSeriesRef.current = candleSeries;
    const sortedUniqueCandles = Array.from(
      new Map(candles.map((c) => [c.time, c])).values(),
    ).sort((a, b) => a.time - b.time);

    candleSeries.setData(
      sortedUniqueCandles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    // Session zones primitive (reuse dari Trades / Replay)
    const sessionPrimitive = new SessionZonesPrimitive();
    (candleSeries as any).attachPrimitive(sessionPrimitive);
    sessionPrimitive.setCandleTimes(sortedUniqueCandles.map((c) => c.time));
    sessionPrimitive.setBoxes(buildSessionZonesFromCandles(sortedUniqueCandles));

    // 3 garis EMA persis seperti Replay
    const ema20Series = chart.addSeries(LineSeries, {
      color: "#22d3ee",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const ema50Series = chart.addSeries(LineSeries, {
      color: "#fb923c",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const ema200Series = chart.addSeries(LineSeries, {
      color: "#facc15",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    ema20Series.setData(
      sortedUniqueCandles
        .filter((c) => c.ema20 !== null)
        .map((c) => ({ time: c.time as UTCTimestamp, value: c.ema20 as number })),
    );
    ema50Series.setData(
      sortedUniqueCandles
        .filter((c) => c.ema50 !== null)
        .map((c) => ({ time: c.time as UTCTimestamp, value: c.ema50 as number })),
    );
    ema200Series.setData(
      sortedUniqueCandles
        .filter((c) => c.ema200 !== null)
        .map((c) => ({ time: c.time as UTCTimestamp, value: c.ema200 as number })),
    );

    // Garis horizontal CHoCH (dari swing acuan -> break CHoCH)
    const isBuy = item.direction === "BUY";
    const chochStart = Math.min(item.choch_anchor_time, item.choch_time);
    if (item.choch_price > 0) {
      const chochColor = isBuy ? "#0f766e" : "#be123c";
      const chochSeries = chart.addSeries(LineSeries, {
        color: chochColor,
        lineWidth: 2,
        lineStyle: LineStyle.Dotted,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      chochSeries.setData(
        chochStart < item.choch_time
          ? [
              { time: chochStart as UTCTimestamp, value: item.choch_price },
              { time: item.choch_time as UTCTimestamp, value: item.choch_price },
            ]
          : [{ time: item.choch_time as UTCTimestamp, value: item.choch_price }],
      );
    }

    // Garis horizontal BoS (dari swing baru -> break BoS)
    // Fallback jika bos_price == 0 (NeonDB bulan aktif): ambil low/high candle di bos_anchor_time
    const bosStart = Math.min(item.bos_anchor_time, item.bos_time);
    const bosAnchorCandle = sortedUniqueCandles.find((c) => c.time >= bosStart);
    const resolvedBosPrice =
      item.bos_price > 0
        ? item.bos_price
        : bosAnchorCandle
          ? (isBuy ? bosAnchorCandle.high : bosAnchorCandle.low)
          : 0;

    if (resolvedBosPrice > 0) {
      const bosColor = isBuy ? "#059669" : "#e11d48";
      const bosSeries = chart.addSeries(LineSeries, {
        color: bosColor,
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      bosSeries.setData(
        bosStart < item.bos_time
          ? [
              { time: bosStart as UTCTimestamp, value: resolvedBosPrice },
              { time: item.bos_time as UTCTimestamp, value: resolvedBosPrice },
            ]
          : [{ time: item.bos_time as UTCTimestamp, value: resolvedBosPrice }],
      );
    }

    chart.timeScale().fitContent();

    const updateOverlays = () => {
      const ts = chart.timeScale();
      const nextLabels: OverlayLineLabel[] = [];

      if (item.choch_price > 0) {
        const cx1 = ts.timeToCoordinate(chochStart as UTCTimestamp);
        const cx2 = ts.timeToCoordinate(item.choch_time as UTCTimestamp);
        const cy = candleSeries.priceToCoordinate(item.choch_price);
        if (cx1 !== null && cx2 !== null && cy !== null) {
          nextLabels.push({
            id: "choch",
            text: `CHOCH ${item.choch_price.toFixed(2)}`,
            x: (cx1 + cx2) / 2,
            y: cy,
            bg: "#0f172a",
          });
        }
      }

      if (resolvedBosPrice > 0) {
        const bx1 = ts.timeToCoordinate(bosStart as UTCTimestamp);
        const bx2 = ts.timeToCoordinate(item.bos_time as UTCTimestamp);
        const by = candleSeries.priceToCoordinate(resolvedBosPrice);
        if (bx1 !== null && bx2 !== null && by !== null) {
          nextLabels.push({
            id: "bos",
            text: `BOS ${resolvedBosPrice.toFixed(2)}`,
            x: (bx1 + bx2) / 2,
            y: by,
            bg: isBuy ? "#065f46" : "#881337",
          });
        }
      }
      setLabels(nextLabels);

      const snapToCandle = (t: number): number => {
        const floor = candles.filter((c) => c.time <= t);
        if (floor.length > 0) return floor[floor.length - 1].time;
        return candles[0].time;
      };

      const entrySnap = snapToCandle(item.entry_time);
      const rawEndTs = item.exit_time ?? candles[candles.length - 1].time;
      const exitSnap = snapToCandle(rawEndTs);
      const ex = ts.timeToCoordinate(entrySnap as UTCTimestamp);
      const xx = ts.timeToCoordinate(exitSnap as UTCTimestamp);
      const ey = candleSeries.priceToCoordinate(item.entry_price);
      const tpY = item.tp !== null ? candleSeries.priceToCoordinate(item.tp) : null;
      const slY = item.sl !== null ? candleSeries.priceToCoordinate(item.sl) : null;
      if (ex !== null && xx !== null && ey !== null) {
        setPosBox({
          left: Math.min(ex, xx),
          width: Math.max(Math.abs(xx - ex), 18),
          entryY: ey,
          tpY,
          slY,
          isBuy,
          netProfit: item.net_profit,
        });
      } else {
        setPosBox(null);
      }
    };

    requestAnimationFrame(updateOverlays);
    chart.timeScale().subscribeVisibleLogicalRangeChange(updateOverlays);
    chart.timeScale().subscribeVisibleTimeRangeChange(updateOverlays);

    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth, height: el.clientHeight });
      updateOverlays();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
    };
  }, [candles, item]);

  const pnlPositive = item.net_profit >= 0;
  const entryDateStr = new Date(item.entry_time * 1000).toISOString().slice(0, 10);
  const tradesHref = symbol === "XAUUSD"
    ? `/mt5/trades?date=${entryDateStr}&ts=${item.entry_time}`
    : `/mt5/trades?symbol=${encodeURIComponent(symbol)}&date=${entryDateStr}&ts=${item.entry_time}`;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-900/60 backdrop-blur-sm p-3 sm:p-5">
      <div className="flex flex-col flex-1 min-h-0 rounded-2xl border border-sky-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/90">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onClose}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft size={14} /> Kembali
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <span>Ticket #{item.ticket}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    item.direction === "BUY"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {item.direction}
                </span>
                <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-700 text-[11px] font-semibold">
                  {symbol} M15
                </span>
                <span
                  className={`text-xs font-mono font-bold ${
                    pnlPositive ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  Net: {pnlPositive ? "+" : ""}
                  {item.net_profit.toFixed(2)} USD
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono truncate">
                CHoCH: {fmtTime(item.choch_time)} ({item.choch_price.toFixed(2)}) | BoS: {fmtTime(item.bos_time)} ({item.bos_price.toFixed(2)}) | {item.bars_choch_to_bos} bar | Pre: {item.pre_move_usd.toFixed(2)} USD | MFE: {item.mfe_usd.toFixed(2)} USD ({item.mfe_ratio_pct}%)
              </div>
            </div>
          </div>
          <button
            onClick={() => navigate(tradesHref)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-mono font-semibold flex-shrink-0 cursor-pointer transition-colors"
            title={`Buka ${entryDateStr} di menu Trades`}
          >
            {entryDateStr} <ExternalLink size={12} />
          </button>
        </div>

        <div className="relative flex-1 min-h-0 bg-white">
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/80 text-sm text-slate-600">
              Memuat candle M15 dari MinIO...
            </div>
          )}
          {error && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/90 text-sm text-rose-600">
              Error: {error}
            </div>
          )}
          <div ref={containerRef} className="w-full h-full" />

          {/* Overlay posisi Entry / TP / SL */}
          {posBox && !loading && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
              {posBox.tpY !== null && (
                <div
                  style={{
                    position: "absolute",
                    left: posBox.left,
                    width: posBox.width,
                    top: Math.min(posBox.entryY, posBox.tpY),
                    height: Math.max(Math.abs(posBox.tpY - posBox.entryY), 2),
                    background: "rgba(16, 185, 129, 0.22)",
                    border: "1px solid rgba(16, 185, 129, 0.65)",
                  }}
                />
              )}
              {posBox.slY !== null && (
                <div
                  style={{
                    position: "absolute",
                    left: posBox.left,
                    width: posBox.width,
                    top: Math.min(posBox.entryY, posBox.slY),
                    height: Math.max(Math.abs(posBox.slY - posBox.entryY), 2),
                    background: "rgba(244, 63, 94, 0.20)",
                    border: "1px solid rgba(244, 63, 94, 0.65)",
                  }}
                />
              )}
              {posBox.tpY !== null && item.tp !== null && (
                <span
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-white shadow"
                  style={{
                    position: "absolute",
                    left: posBox.left + posBox.width + 4,
                    top: posBox.tpY - 8,
                    background: "#059669",
                  }}
                >
                  TP {item.tp.toFixed(2)}
                </span>
              )}
              {posBox.slY !== null && item.sl !== null && (
                <span
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-white shadow"
                  style={{
                    position: "absolute",
                    left: posBox.left + posBox.width + 4,
                    top: posBox.slY - 8,
                    background: "#e11d48",
                  }}
                >
                  SL {item.sl.toFixed(2)}
                </span>
              )}
              <div
                style={{
                  position: "absolute",
                  left: posBox.left,
                  width: posBox.width,
                  top: posBox.entryY - 1,
                  height: 2,
                  background: "#6366f1",
                }}
              />
              <span
                className="px-2 py-0.5 rounded text-[10px] font-mono font-bold text-white shadow"
                style={{
                  position: "absolute",
                  left: Math.max(posBox.left - 4, 8),
                  top: posBox.entryY - 10,
                  transform: "translateX(-100%)",
                  background: posBox.netProfit >= 0 ? "#059669" : "#e11d48",
                }}
              >
                {posBox.netProfit >= 0 ? "+" : ""}
                {posBox.netProfit.toFixed(2)}
              </span>
            </div>
          )}

          {/* Label CHOCH & BOS */}
          {!loading &&
            labels.map((lb) => (
              <span
                key={lb.id}
                className="pointer-events-none z-10 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white shadow"
                style={{
                  position: "absolute",
                  left: lb.x,
                  top: lb.y - 18,
                  transform: "translateX(-50%)",
                  background: lb.bg,
                }}
              >
                {lb.text}
              </span>
            ))}
        </div>
      </div>
    </div>
  );
}

function LateBosIllustration() {
  return (
    <svg
      viewBox="0 0 280 120"
      className="w-full h-28 rounded-xl bg-gradient-to-br from-sky-50 via-white to-rose-50 border border-slate-200/80"
      aria-hidden="true"
    >
      {/* Garis CHoCH */}
      <line x1="20" y1="88" x2="90" y2="88" stroke="#0f766e" strokeWidth="1.8" strokeDasharray="4 3" />
      <text x="22" y="82" fontSize="9" fontWeight="700" fill="#0f766e" fontFamily="monospace">CHoCH</text>

      {/* Garis BoS di pucuk */}
      <line x1="150" y1="36" x2="215" y2="36" stroke="#e11d48" strokeWidth="1.8" />
      <text x="152" y="30" fontSize="9" fontWeight="700" fill="#e11d48" fontFamily="monospace">BoS (Telat)</text>

      {/* Jalur harga: naik panjang tanpa berhenti -> entry pucuk -> turun */}
      <polyline
        fill="none"
        stroke="#0284c7"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points="16,102 44,96 72,92 92,84 116,68 140,48 160,36 178,44 196,40 212,31 228,24 248,46 266,76"
      />

      {/* Titik CHoCH */}
      <circle cx="90" cy="88" r="4" fill="#0f766e" />
      {/* Titik Entry telat */}
      <circle cx="212" cy="31" r="4.5" fill="#e11d48" stroke="#ffffff" strokeWidth="1.5" />
      {/* Kotak rugi kecil */}
      <rect x="214" y="31" width="38" height="22" rx="3" fill="rgba(244,63,94,0.18)" stroke="rgba(244,63,94,0.6)" strokeWidth="1" />
      <text x="217" y="45" fontSize="8" fontWeight="700" fill="#be123c" fontFamily="monospace">SL</text>

      {/* Panah jarak panjang */}
      <line x1="94" y1="98" x2="206" y2="98" stroke="#64748b" strokeWidth="1" strokeDasharray="3 2" />
      <text x="116" y="110" fontSize="8.5" fill="#475569" fontFamily="sans-serif">Harga sudah lari jauh</text>
    </svg>
  );
}

const ALL_YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026] as const;

export default function CaseFinder() {
  const { symbol } = useMt5Symbol();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCase = searchParams.get("case");
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");
  const [barSort, setBarSort] = useState<"none" | "asc" | "desc">("none");
  const [data, setData] = useState<CasesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CaseTradeItem | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all(
      ALL_YEARS.map((y) =>
        fetch(`${RUST_API_URL}/cases/late-bos-exhaustion?symbol=${encodeURIComponent(symbol)}&year=${y}`).then(
          (res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status} (pastikan Rust server :8090 aktif)`);
            return res.json() as Promise<CasesResponse>;
          },
        ),
      ),
    )
      .then((results) => {
        if (!active) return;
        const mergedCases = results.flatMap((r) => r.cases ?? []);
        const totalBos1 = results.reduce((acc, r) => acc + (r.total_bos1 ?? 0), 0);
        const totalNet = mergedCases.reduce((acc, c) => acc + c.net_profit, 0);
        const wins = mergedCases.filter((c) => c.net_profit > 0).length;
        setData({
          symbol,
          year: 0,
          total_bos1: totalBos1,
          count: mergedCases.length,
          wins,
          losses: mergedCases.length - wins,
          total_net_profit: totalNet,
          cases: mergedCases,
        });
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Gagal memuat kasus dari Rust server :8090");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol]);

  const allCases = useMemo(() => {
    if (!data?.cases) return [];
    return [...data.cases]
      .filter((c) => c.bars_choch_to_bos >= 35)
      .sort((a, b) => a.entry_time - b.entry_time);
  }, [data]);

  const sortedCases = useMemo(() => {
    const base =
      selectedYear === "all"
        ? allCases
        : allCases.filter((c) => new Date(c.entry_time * 1000).getUTCFullYear() === selectedYear);
    if (barSort === "asc") return [...base].sort((a, b) => a.bars_choch_to_bos - b.bars_choch_to_bos);
    if (barSort === "desc") return [...base].sort((a, b) => b.bars_choch_to_bos - a.bars_choch_to_bos);
    return base;
  }, [allCases, selectedYear, barSort]);

  const summary = useMemo(() => {
    const wins = sortedCases.filter((c) => c.net_profit > 0).length;
    const totalNet = sortedCases.reduce((acc, c) => acc + c.net_profit, 0);
    return {
      count: sortedCases.length,
      wins,
      losses: sortedCases.length - wins,
      totalNet,
    };
  }, [sortedCases]);

  const allSummary = useMemo(() => {
    const wins = allCases.filter((c) => c.net_profit > 0).length;
    const totalNet = allCases.reduce((acc, c) => acc + c.net_profit, 0);
    return {
      count: allCases.length,
      wins,
      losses: allCases.length - wins,
      totalNet,
    };
  }, [allCases]);

  return (
    <div
      className="min-h-full p-4 sm:p-6"
      style={{
        background: "var(--bg-page)",
        paddingLeft: "var(--sidebar-offset, 250px)",
        transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {activeCase === "late-bos-exhaustion" ? (
              <button
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete("case");
                  setSearchParams(next);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft size={14} /> Kembali
              </button>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-300/60 flex items-center justify-center text-sky-600">
                <Search size={20} />
              </div>
            )}
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-800">
                {activeCase === "late-bos-exhaustion" ? "Late BoS Exhaustion" : "Case Finder"}
              </h1>
              <p className="text-xs text-slate-500">
                {activeCase === "late-bos-exhaustion"
                  ? `Daftar kasus entry telat — ${symbol} 2020–2026`
                  : `Kumpulan pola entry bermasalah — ${symbol} 2020–2026`}
              </p>
            </div>
          </div>
          {activeCase === "late-bos-exhaustion" && data && (
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                {summary.count} / {data.total_bos1} trade
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">
                {summary.wins}W / {summary.losses}L
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg font-bold ${
                  summary.totalNet >= 0
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                Net {summary.totalNet >= 0 ? "+" : ""}
                {summary.totalNet.toFixed(2)} USD
              </span>
            </div>
          )}
        </div>

        {activeCase !== "late-bos-exhaustion" ? (
          /* Halaman Grid Card */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.set("case", "late-bos-exhaustion");
                setSearchParams(next);
              }}
              className="group text-left rounded-2xl border border-sky-200/80 bg-white/95 hover:border-sky-400 hover:shadow-lg p-4 transition-all cursor-pointer flex flex-col gap-3"
            >
              <LateBosIllustration />
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold text-slate-800 group-hover:text-sky-700 transition-colors">
                  Late BoS Exhaustion
                </h2>
                <ChevronRight size={18} className="text-slate-400 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all flex-shrink-0 mt-0.5" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Entry telat setelah arah harga berbalik. Harga sudah bergerak terlalu jauh sebelum muncul sinyal masuk, sehingga ruang untung tinggal sedikit dan rawan berbalik kena rugi.
              </p>
              <div className="mt-auto pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono">
                <span className="text-slate-600 font-semibold">
                  {loading ? "Memuat..." : error ? "Error" : `${allSummary.count} kasus • ${allSummary.wins}W/${allSummary.losses}L`}
                </span>
                {!loading && !error && (
                  <span className={`font-bold ${allSummary.totalNet >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {allSummary.totalNet >= 0 ? "+" : ""}{allSummary.totalNet.toFixed(2)} USD
                  </span>
                )}
              </div>
            </button>
          </div>
        ) : (
          /* Halaman List Trade */
          <div className="space-y-5">
            {/* Ringkasan Hasil Bedah Lintas-Timeframe */}
            {(() => {
              const openTicket = (tkt: number, yr?: number) => {
                const found = allCases.find(
                  (c) =>
                    c.ticket === tkt &&
                    (yr === undefined || new Date(c.entry_time * 1000).getUTCFullYear() === yr),
                );
                if (!found) return;
                const dateStr = new Date(found.entry_time * 1000).toISOString().slice(0, 10);
                const href =
                  symbol === "XAUUSD"
                    ? `/mt5/trades?date=${dateStr}&ts=${found.entry_time}`
                    : `/mt5/trades?symbol=${encodeURIComponent(symbol)}&date=${dateStr}&ts=${found.entry_time}`;
                navigate(href);
              };
              const Chip = ({
                t,
                yr,
                sub,
                tone = "slate",
              }: {
                t: number;
                yr?: number;
                sub?: string;
                tone?: "rose" | "emerald" | "amber" | "slate";
              }) => {
                const cls =
                  tone === "rose"
                    ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                    : tone === "emerald"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                      : tone === "amber"
                        ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                        : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/80";
                return (
                  <button
                    type="button"
                    onClick={() => openTicket(t, yr)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${cls}`}
                    title={`Buka Ticket #${t}${yr ? ` (${yr})` : ""} di menu Trades`}
                  >
                    <span className="font-bold">#{t}</span>
                    {sub && <span className="opacity-75">{sub}</span>}
                  </button>
                );
              };

              const yearStats = ALL_YEARS.map((y) => {
                const sub = allCases.filter((c) => new Date(c.entry_time * 1000).getUTCFullYear() === y);
                const w = sub.filter((c) => c.net_profit > 0).length;
                const net = sub.reduce((a, c) => a + c.net_profit, 0);
                return { y, count: sub.length, w, l: sub.length - w, net };
              });

              return (
                <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
                  {/* Header */}
                  <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 tracking-tight">
                        Hasil Bedah Lintas-Tahun (2020–2026)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Validasi 7 tahun penuh — klik nomor tiket untuk membuka langsung di menu Trades.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-mono tabular-nums">
                      Bar CHoCH→HH/LL ≥ 35 • MFE &lt; 50%
                    </span>
                  </div>

                  {/* Ringkasan 2 Kelompok (7 Tahun) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-100">
                    <div className="px-5 py-3.5 bg-rose-50/40 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                          Late Exhaustion (2020–2026)
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {allSummary.count} trade • {allSummary.wins} Win / {allSummary.losses} Loss • rugi di {yearStats.filter((y) => y.net < 0).length}/{ALL_YEARS.length} tahun
                        </div>
                      </div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-rose-600">
                        {allSummary.count > 0 ? `${allSummary.totalNet >= 0 ? "+" : ""}${allSummary.totalNet.toFixed(2)}` : "-2436.74"} USD
                      </div>
                    </div>
                    <div className="px-5 py-3.5 bg-emerald-50/40 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                          Healthy BoS (2020–2026)
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">128 trade • 92 Win / 36 Loss (71.9% Win Rate)</div>
                      </div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-600">
                        +16267.12 USD
                      </div>
                    </div>
                  </div>

                  {/* Ringkasan Per Tahun */}
                  <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/60 flex flex-wrap gap-2">
                    {yearStats.map((ys) => (
                      <button
                        key={ys.y}
                        type="button"
                        onClick={() => setSelectedYear(selectedYear === ys.y ? "all" : ys.y)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                          selectedYear === ys.y
                            ? "bg-sky-600 text-white border-sky-600"
                            : "bg-white text-slate-700 border-slate-200 hover:border-sky-300"
                        }`}
                      >
                        <span className="font-bold">{ys.y}</span>
                        <span className={`ml-1.5 ${selectedYear === ys.y ? "text-sky-100" : "text-slate-500"}`}>
                          {ys.count} ({ys.w}W/{ys.l}L)
                        </span>
                        <span
                          className={`ml-1.5 font-bold ${
                            selectedYear === ys.y
                              ? "text-white"
                              : ys.net >= 0
                                ? "text-emerald-600"
                                : "text-rose-600"
                          }`}
                        >
                          {ys.net >= 0 ? "+" : ""}{ys.net.toFixed(0)}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Ringkasan Temuan Konsisten 7 Tahun */}
                  <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-4 bg-white">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-xs text-slate-700">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                        Temuan Konsisten (2020–2026)
                      </div>
                      <p>
                        • <span className="font-semibold">Jarak CHoCH → Entry jauh lebih besar:</span>{" "}
                        <span className="font-mono font-bold text-rose-600">43.16 vs 19.40 USD</span> (2.2x di 2020–2025) &amp;{" "}
                        <span className="font-mono font-bold text-rose-600">134.03 vs 49.10 USD</span> (2.7x di 2026).
                      </p>
                      <p>
                        • <span className="font-semibold">Regangan M15 EMA200 lebih lebar:</span>{" "}
                        <span className="font-mono">+24.34 vs +17.34 USD</span> (2020–2025) &amp;{" "}
                        <span className="font-mono">+85.46 vs +49.02 USD</span> (2026).
                      </p>
                      <p>
                        • <span className="font-semibold">Dominasi arah BUY:</span> 19/26 (73%) di 2020–2025 dan 6/9 (67%) di 2026.
                      </p>
                    </div>

                    <div className="rounded-xl bg-amber-50/50 border border-amber-200/80 p-4 space-y-2.5 text-xs text-slate-700">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                        Koreksi Penting &amp; Kasus 2026
                      </div>
                      <p>
                        • <span className="font-semibold">H1 EMA200 bukan penyebab utama:</span> di 2026 memang 67% melawan H1, tapi di 2020–2025 justru <span className="font-bold">85% sudah searah H1</span>.
                      </p>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[11px] text-slate-600 mr-0.5">Melawan H1 (2026):</span>
                        {[24, 26, 30, 56, 76, 130].map((t) => <Chip key={t} t={t} yr={2026} tone="rose" />)}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[11px] text-slate-600 mr-0.5">Melawan H4 (2026):</span>
                        {[56, 76].map((t) => <Chip key={t} t={t} yr={2026} tone="rose" />)}
                        <span className="text-[11px] text-slate-600 ml-1 mr-0.5">Jam 09:00:</span>
                        {[30, 40, 76].map((t) => <Chip key={t} t={t} yr={2026} tone="amber" />)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Filter Tahun List */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedYear("all")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    selectedYear === "all"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Semua ({allSummary.count})
                </button>
                {[...ALL_YEARS].reverse().map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setSelectedYear(y)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border cursor-pointer transition-colors ${
                      selectedYear === y
                        ? "bg-sky-600 text-white border-sky-600"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-sky-50"
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                Menampilkan {sortedCases.length} kasus
              </span>
            </div>

            <div className="rounded-2xl border border-sky-200/80 bg-white/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Memuat daftar kasus...
                </div>
              ) : error ? (
                <div className="p-8 text-center text-sm text-rose-600">{error}</div>
              ) : sortedCases.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Tidak ada kasus ditemukan untuk {symbol} {selectedYear === "all" ? "2020–2026" : selectedYear}.
                </div>
              ) : (
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Ticket</th>
                      <th className="py-2.5 px-3">Arah</th>
                      <th className="py-2.5 px-3">CHoCH Time</th>
                      <th className="py-2.5 px-3">Entry Time</th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setBarSort((prev) => (prev === "none" ? "desc" : prev === "desc" ? "asc" : "none"))}
                          className="inline-flex items-center gap-1 hover:text-sky-700 cursor-pointer font-semibold transition-colors"
                          title="Urutkan berdasarkan jumlah Bar CHoCH -> HH/LL"
                        >
                          <span>Bar CHoCH-&gt;HH/LL</span>
                          {barSort === "desc" ? (
                            <ArrowDown size={12} className="text-sky-600" />
                          ) : barSort === "asc" ? (
                            <ArrowUp size={12} className="text-sky-600" />
                          ) : (
                            <ArrowUpDown size={12} className="opacity-50" />
                          )}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">CHoCH-&gt;Entry</th>
                      <th className="py-2.5 px-3 text-right">MFE (%)</th>
                      <th className="py-2.5 px-4 text-right">Net_Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedCases.map((c) => {
                      const isBuy = c.direction === "BUY";
                      const win = c.net_profit >= 0;
                      return (
                        <tr
                          key={`${c.ticket}-${c.entry_time}`}
                          onClick={() => setSelected(c)}
                          className="hover:bg-sky-50/70 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4 font-bold text-slate-800">#{c.ticket}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                isBuy ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {isBuy ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                              {c.direction}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{fmtTime(c.choch_time)}</td>
                          <td className="py-2.5 px-3 text-slate-700 font-semibold">{fmtTime(c.entry_time)}</td>
                          <td className="py-2.5 px-3 text-right text-slate-700">{c.bars_choch_to_bos}</td>
                          <td className="py-2.5 px-3 text-right text-slate-700">{c.pre_move_usd.toFixed(2)} USD</td>
                          <td className="py-2.5 px-3 text-right text-slate-600">
                            {c.mfe_usd.toFixed(2)} ({c.mfe_ratio_pct}%)
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-bold ${
                              win ? "text-emerald-600" : "text-rose-600"
                            }`}
                          >
                            {win ? "+" : ""}
                            {c.net_profit.toFixed(2)} USD
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            </div>
          </div>
        )}
      </div>

      {selected && (
        <CaseChartModal
          item={selected}
          symbol={symbol}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
