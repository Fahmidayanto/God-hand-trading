import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { FilterCandle, FilterEvents, FilterPhase, FilterPriorEvent } from "../data/filterLabData";

export interface SlTpOverlay {
  initialSL: number;
  initialTP: number;
  finalSL: number;
  finalTP: number;
  exitPrice: number;
  exitTime: string;
  closeType: string;
  trailingCount: number;
  tpExpandCount: number;
  lotSize?: number;
}

interface FilterEntryMotionChartProps {
  candles: FilterCandle[];
  events: FilterEvents;
  priorEvents: FilterPriorEvent[];
  emaM15: number[];
  emaH1: number[];
  emaH4: number[];
  gapThreshold: number[];
  entryPrice: number;
  entryStructure: string;
  status: "EXECUTED" | "REJECTED";
  rejectReason: string;
  netProfit?: number | null;
  direction: "BUY" | "SELL";
  resultBadge: "BULLISH" | "BEARISH" | "REJECTED";
  activePhase: 1 | 2 | 3;
  phases: FilterPhase[];
  slTpOverlay?: SlTpOverlay;
  hideGateHeader?: boolean;
  replayAtTop?: boolean;
  simpleExplanation?: string[];
  onPlayIdxChange?: (idx: number) => void;
  onOpenDate?: (dateStr: string) => void;
}

const CHART_W = 1040;
const CHART_H = 520;
const PAD_L = 56;
const PAD_R = 24;
const PAD_T = 38;
const PAD_B = 48;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

const EVENT_LABELS: Record<keyof FilterEvents, string> = {
  preChoch: "preChoch",
  choch: "CHoCH",
  postChoch: "anchor",
  pullback: "pullback",
  bos: "BoS #1",
  expansion: "HH/LL #1",
  pullback2: "pullback #2",
  bos2: "BoS #2",
  expansion2: "expansion",
  entry: "entry",
};

const EMA_M15_COLOR = "#0284c7";
const EMA_H1_COLOR = "#7c3aed";
const EMA_H4_COLOR = "#d97706";
const H4_BAND_FILL = "rgba(217, 119, 6, 0.10)";
const PRE_CHOCH_COLOR = "#2563eb";
const BULL_COLOR = "#059669";
const BEAR_COLOR = "#dc2626";

function structLineColor(label: string): string {
  if (label === "LL" || label === "HH" || label.startsWith("preChoch")) return PRE_CHOCH_COLOR;
  return label.includes("Bullish") ? BULL_COLOR : BEAR_COLOR;
}

function LegendSwatch({
  color,
  dash,
  width = 1.6,
  dot = false,
  band = false,
}: {
  color: string;
  dash?: string;
  width?: number;
  dot?: boolean;
  band?: boolean;
}) {
  return (
    <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0" aria-hidden="true">
      {band ? <rect x="0" y="2.5" width="30" height="7" fill={H4_BAND_FILL} /> : null}
      <line x1="1" y1="6" x2="29" y2="6" stroke={color} strokeWidth={width} strokeDasharray={dash} />
      {dot ? <circle cx="5" cy="6" r="2.4" fill={color} /> : null}
    </svg>
  );
}

function LegendDot({ color }: { color: string }) {
  return (
    <svg width="30" height="12" viewBox="0 0 30 12" className="shrink-0" aria-hidden="true">
      <circle cx="6" cy="6" r="4" fill={color} stroke="#ffffff" strokeWidth="1.2" />
    </svg>
  );
}

export function FilterEntryMotionChart({
  candles,
  events,
  priorEvents,
  emaM15,
  emaH1,
  emaH4,
  gapThreshold,
  entryPrice,
  entryStructure,
  status,
  rejectReason,
  netProfit,
  direction,
  resultBadge,
  activePhase,
  phases,
  slTpOverlay,
  hideGateHeader = false,
  replayAtTop = false,
  simpleExplanation,
  onPlayIdxChange,
  onOpenDate,
}: FilterEntryMotionChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const totalBars = candles.length;
  const maxIdx = Math.max(0, totalBars - 1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [playIdx, setPlayIdx] = useState<number>(maxIdx);

  // Reset replay to full view whenever the dataset/slide changes.
  const datasetKey = `${candles[0]?.time ?? ""}_${totalBars}_${entryPrice}`;
  useEffect(() => {
    setPlaying(false);
    setPlayIdx(maxIdx);
  }, [datasetKey, maxIdx]);

  useEffect(() => {
    onPlayIdxChange?.(playIdx);
  }, [playIdx, onPlayIdxChange]);

  useEffect(() => {
    if (!playing) return;
    const ms = Math.round(140 / speed);
    const id = window.setInterval(() => {
      setPlayIdx((prev) => {
        if (prev >= maxIdx) {
          setPlaying(false);
          return maxIdx;
        }
        return prev + 1;
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, speed, maxIdx]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (playIdx >= maxIdx) setPlayIdx(0);
    setPlaying(true);
  };
  const buy = direction === "BUY";
  const trendColor = buy ? BULL_COLOR : BEAR_COLOR;
  const statusColor = status === "EXECUTED" ? BULL_COLOR : BEAR_COLOR;

  const entryIdx = events.entry;
  // Pre-compute origin bar index for every in-window CHoCH/BoS break so the chart
  // zooms cleanly from the broken HH/LL (or preChoch) right through execution.
  const breakOrigins = useMemo(() => {
    const map = new Map<number, { originIdx: number; isBreak: boolean; isBreakBull: boolean }>();
    for (let idx = 0; idx < priorEvents.length; idx++) {
      const pe = priorEvents[idx];
      const isBos = pe.label.startsWith("BoS");
      const isChoch = pe.label.startsWith("CHoCH");
      const isBreak = isBos || isChoch;
      const isBreakBull = isBreak && pe.label.includes("Bullish");
      let originIdx = pe.index;
      let originFound = false;
      if (isBreak && pe.index > 0) {
        let bestDiff = Number.POSITIVE_INFINITY;
        for (let k = 0; k < pe.index; k++) {
          const cVal = isBreakBull ? candles[k].high : candles[k].low;
          const diff = Math.abs(cVal - pe.price);
          if (diff < bestDiff) {
            bestDiff = diff;
            originIdx = k;
          }
        }
        // Only lock onto a true swing bar matching the broken level (avoid fake neighbor bars).
        originFound = bestDiff <= 0.5;
        if (!originFound) originIdx = pe.index;
      }
      map.set(idx, { originIdx, isBreak, isBreakBull });
    }
    return map;
  }, [priorEvents, candles]);

  const viewStart = 0;
  const viewEnd = Math.max(0, totalBars - 1);

  const visibleCandles = useMemo(
    () => candles.slice(viewStart, viewEnd + 1),
    [candles, viewStart, viewEnd],
  );
  const visibleCount = Math.max(1, visibleCandles.length);

  const { minPrice, maxPrice } = useMemo(() => {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    const consider = (v: number) => {
      if (v < min) min = v;
      if (v > max) max = v;
    };
    for (const c of visibleCandles) {
      consider(c.low);
      consider(c.high);
    }
    // EMA + band H4 pada rentang visible ikut dihitung supaya garis tidak terpotong.
    for (let i = viewStart; i <= viewEnd; i++) {
      consider(emaM15[i]);
      consider(emaH1[i]);
      consider(emaH4[i] - gapThreshold[i]);
      consider(emaH4[i] + gapThreshold[i]);
    }
    consider(entryPrice);
    if (slTpOverlay) {
      consider(slTpOverlay.initialSL);
      consider(slTpOverlay.initialTP);
      consider(slTpOverlay.finalSL);
      consider(slTpOverlay.finalTP);
      consider(slTpOverlay.exitPrice);
    }
    const pad = (max - min) * 0.06 || 1;
    return { minPrice: min - pad, maxPrice: max + pad };
  }, [visibleCandles, viewStart, viewEnd, emaM15, emaH1, emaH4, gapThreshold, entryPrice, slTpOverlay]);

  const slotW = PLOT_W / visibleCount;
  const bodyW = Math.max(2.2, Math.min(18, slotW * 0.62));
  const xOf = (idx: number) => PAD_L + (idx - viewStart) * slotW + slotW / 2;
  const yOf = (price: number) => PAD_T + ((maxPrice - price) / (maxPrice - minPrice)) * PLOT_H;

  const focusPhase = phases.find((p) => p.step === activePhase);
  const entryX = xOf(entryIdx);
  const entryY = yOf(entryPrice);

  const emaEnd = Math.min(viewEnd, playIdx);
  const emaPath = (arr: number[]) => {
    if (emaEnd < viewStart) return "";
    const parts: string[] = [];
    for (let i = viewStart; i <= emaEnd; i++) {
      parts.push(`${i === viewStart ? "M" : "L"}${xOf(i).toFixed(2)},${yOf(arr[i]).toFixed(2)}`);
    }
    return parts.join(" ");
  };

  // Pita H4: emaH4 ± gapThreshold pada rentang visible sampai playIdx.
  const bandTopPts: string[] = [];
  const bandBottomPts: string[] = [];
  for (let i = viewStart; i <= emaEnd; i++) {
    bandTopPts.push(
      `${i === viewStart ? "M" : "L"}${xOf(i).toFixed(2)},${yOf(emaH4[i] + gapThreshold[i]).toFixed(2)}`,
    );
  }
  for (let i = emaEnd; i >= viewStart; i--) {
    bandBottomPts.push(`L${xOf(i).toFixed(2)},${yOf(emaH4[i] - gapThreshold[i]).toFixed(2)}`);
  }
  const h4BandPath = emaEnd >= viewStart ? `${bandTopPts.join(" ")} ${bandBottomPts.join(" ")} Z` : "";

  const structIndexes = new Set<number>(priorEvents.map((pe) => pe.index));
  if (events.preChoch >= 0) structIndexes.add(events.preChoch);
  if (events.choch > 0) structIndexes.add(events.choch);
  if (events.bos > 0) structIndexes.add(events.bos);

  const hovered = hoveredIdx !== null ? candles[hoveredIdx] : null;
  const hoveredEventKey =
    hoveredIdx === null
      ? null
      : (Object.keys(events) as (keyof FilterEvents)[]).find((k) => events[k] === hoveredIdx) ?? null;
  const hoveredOffset = hoveredIdx !== null ? hoveredIdx - entryIdx : 0;
  const tickStep = Math.max(4, Math.ceil(visibleCount / 10));

  // Label entry: digeser agar tidak menumpuk label struktur (kanan bila ada ruang).
  const labelFitsRight = entryX < CHART_W - PAD_R - 195;
  const entryLabelX = labelFitsRight ? entryX + 9 : entryX - 9;
  const entryAnchor = labelFitsRight ? "start" : "end";
  const labelAboveDot = entryY > PAD_T + PLOT_H * 0.55;
  const entryL1Y = Math.max(PAD_T + 10, labelAboveDot ? entryY - 27 : entryY + 18);
  const entryL2Y = entryL1Y + 11;
  const entryLine1 = `Entry ${entryStructure} ${direction} ${entryPrice.toFixed(2)}`;
  const overlayExitIdx = slTpOverlay ? candles.findIndex((c) => c.time === slTpOverlay.exitTime) : -1;
  const isTradeOpenNow =
    status === "EXECUTED" &&
    slTpOverlay !== undefined &&
    playIdx >= entryIdx &&
    (overlayExitIdx < 0 ? playIdx < maxIdx : playIdx < overlayExitIdx);
  const liveLot = slTpOverlay?.lotSize ?? 0.05;
  const liveClose = candles[playIdx]?.close ?? entryPrice;
  const floatingPnl = (buy ? liveClose - entryPrice : entryPrice - liveClose) * liveLot * 100;
  const displayedPnl = isTradeOpenNow ? floatingPnl : typeof netProfit === "number" ? netProfit : 0;
  const pnlSign = displayedPnl >= 0 ? "+" : "";
  const entryLine2 =
    status === "EXECUTED"
      ? typeof netProfit === "number" || slTpOverlay
        ? isTradeOpenNow
          ? `Floating · ${pnlSign}${displayedPnl.toFixed(2)} USD`
          : `EXECUTED · Net_Profit ${pnlSign}${displayedPnl.toFixed(2)}`
        : "EXECUTED"
      : `REJECTED · ${rejectReason}`;

  const replayControls = (
    <div
      className={`${replayAtTop ? "mb-2" : "mt-2"} flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 font-mono text-[11px] text-slate-700`}
    >
      <button
        type="button"
        onClick={togglePlay}
        className="flex cursor-pointer items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 font-bold text-blue-700 hover:bg-blue-100"
      >
        {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
        {playing ? "Pause" : playIdx >= maxIdx ? "Replay" : "Play"}
      </button>
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          setPlayIdx(0);
        }}
        className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100"
        title="Kembali ke bar awal"
      >
        <RotateCcw size={12} aria-hidden="true" />
        Reset
      </button>
      <button
        type="button"
        onClick={() => {
          setPlaying(false);
          setPlayIdx(maxIdx);
        }}
        className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-600 hover:bg-slate-100"
      >
        Full
      </button>
      <input
        type="range"
        min={0}
        max={maxIdx}
        value={playIdx}
        onChange={(e) => {
          setPlaying(false);
          setPlayIdx(Number(e.target.value));
        }}
        className="min-w-[140px] flex-1 accent-blue-600"
        aria-label="Posisi bar replay"
      />
      <span className="whitespace-nowrap text-[10.5px] text-slate-600">
        Bar <strong>{playIdx + 1}</strong>/{totalBars} ({candles[playIdx]?.time ?? "-"})
      </span>
      <div className="flex items-center gap-0.5 rounded border border-slate-200 bg-slate-50 p-0.5">
        {([1, 2, 4] as const).map((s) => (
          <button
            type="button"
            key={s}
            onClick={() => setSpeed(s)}
            className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-bold ${
              speed === s ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-200"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
      {status === "EXECUTED" && slTpOverlay && playIdx >= entryIdx ? (
        <span
          className={`min-w-[132px] rounded border px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums ${
            displayedPnl >= 0
              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
              : "border-red-300 bg-red-50 text-red-700"
          }`}
        >
          {isTradeOpenNow ? "Floating" : "Net"} {pnlSign}
          {displayedPnl.toFixed(2)} USD
        </span>
      ) : null}
    </div>
  );

  return (
    <div className="w-full overflow-x-auto">
      {replayAtTop ? replayControls : null}
      <div className="min-w-[820px]">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`Chart Filter Entry ${direction} ${resultBadge} ${totalBars} bar`}
        >
          {/* Price grid */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const p = maxPrice - t * (maxPrice - minPrice);
            const y = PAD_T + t * PLOT_H;
            return (
              <g key={t}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={CHART_W - PAD_R}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.22)"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                  className="font-mono"
                >
                  {p.toFixed(1)}
                </text>
              </g>
            );
          })}

          {hideGateHeader ? null : (
            <text x={PAD_L + 4} y={14} fontSize="10.5" fontWeight="700" fill="#1d4ed8" className="font-mono">
              {`Gate 0 → Gate 1 → Gate 2 → Gate 3 → ${status}  |  XAUUSD M15 real 2026`}
            </text>
          )}

          {/* Focus phase region */}
          {focusPhase ? (() => {
            const fs = Math.max(viewStart, focusPhase.focusStart);
            const fe = Math.min(viewEnd, focusPhase.focusEnd);
            if (fe < fs) return null;
            return (
              <rect
                x={PAD_L + (fs - viewStart) * slotW}
                y={PAD_T}
                width={(fe - fs + 1) * slotW}
                height={PLOT_H}
                fill="rgba(59, 130, 246, 0.07)"
                stroke="rgba(59, 130, 246, 0.35)"
                strokeWidth="1"
                strokeDasharray="4 3"
              />
            );
          })() : null}

          {/* H4 EMA band: emaH4 ± gapThreshold */}
          <path d={h4BandPath} fill={H4_BAND_FILL} />

          {/* EMA200 M15 (solid tipis) */}
          <path d={emaPath(emaM15)} fill="none" stroke={EMA_M15_COLOR} strokeWidth="1.4" />
          {/* EMA200 H1 (long-dash) */}
          <path d={emaPath(emaH1)} fill="none" stroke={EMA_H1_COLOR} strokeWidth="1.6" strokeDasharray="9 5" />
          {/* EMA200 H4 (tebal, pusat pita) */}
          <path d={emaPath(emaH4)} fill="none" stroke={EMA_H4_COLOR} strokeWidth="2.4" />

          {/* Inline label tepat di atas masing-masing garis EMA (ujung kanan) */}
          {[
            { label: "EMA200 M15", val: emaM15[viewEnd], color: EMA_M15_COLOR, dy: -8 },
            { label: "EMA200 H1", val: emaH1[viewEnd], color: EMA_H1_COLOR, dy: -8 },
            { label: "EMA200 H4 + gap", val: emaH4[viewEnd] + gapThreshold[viewEnd], color: EMA_H4_COLOR, dy: -6 },
          ].map((item) => {
            const ly = Math.max(PAD_T + 12, Math.min(PAD_T + PLOT_H - 6, yOf(item.val) + item.dy));
            const lw = item.label.length * 5.6 + 10;
            const rx = CHART_W - PAD_R - 6;
            return (
              <g key={item.label}>
                <rect x={rx - lw} y={ly - 9.5} width={lw} height={13} rx={2.5} fill="rgba(255,255,255,0.92)" />
                <text
                  x={rx - 5}
                  y={ly}
                  textAnchor="end"
                  fontSize="8.5"
                  fontWeight="700"
                  fill={item.color}
                  className="font-mono"
                >
                  {item.label}
                </text>
              </g>
            );
          })}

          {/* Garis struktur priorEvents: preChoch putus-putus, CHoCH solid + titik, BoS tebal */}
          {priorEvents.map((pe, idx) => {
            const px = xOf(pe.index);
            const rawPy = yOf(pe.price);
            const outOfTop = pe.price > maxPrice;
            const outOfBottom = pe.price < minPrice;
            const isPivot = pe.label === "LL" || pe.label === "HH";
            const isPre = pe.label.startsWith("preChoch") || isPivot;
            const isBos = pe.label.startsWith("BoS");
            const isChoch = pe.label.startsWith("CHoCH");
            const originInfo = breakOrigins.get(idx);
            const isBreak = originInfo?.isBreak ?? (isBos || isChoch);
            const color = structLineColor(pe.label);
            const shortName = isChoch
              ? "CHoCH"
              : isBos
                ? pe.label.replace(/\s*(Bullish|Bearish)/g, "")
                : pe.label;
            const priceText = pe.price.toFixed(2);
            const twoLine = isBreak;
            const labelText = twoLine ? shortName : `${shortName} ${priceText}`;
            const pillW = twoLine
              ? Math.max(shortName.length, priceText.length) * 5.6 + 10
              : labelText.length * 5.4 + 10;

            if (outOfTop || outOfBottom) {
              const edgeY = outOfTop ? PAD_T + 12 : PAD_T + PLOT_H - 12;
              const arrow = outOfTop ? "↑ " : "↓ ";
              const edgeText = `${arrow}${labelText} (di luar window)`;
              const edgeW = edgeText.length * 5.4 + 12;
              return (
                <g key={`prior-edge-${pe.index}-${idx}`}>
                  <rect
                    x={PAD_L + 6}
                    y={edgeY - 9}
                    width={edgeW}
                    height={15}
                    rx={3}
                    fill="rgba(255,255,255,0.94)"
                    stroke={color}
                    strokeWidth="0.9"
                    strokeDasharray="3 2"
                  />
                  <text
                    x={PAD_L + 12}
                    y={edgeY + 2}
                    textAnchor="start"
                    fontSize="8.5"
                    fontWeight="700"
                    fill={color}
                    className="font-mono"
                  >
                    {edgeText}
                  </text>
                </g>
              );
            }

            const py = Math.max(PAD_T + 2, Math.min(PAD_T + PLOT_H - 2, rawPy));
            const isBreakBull = originInfo?.isBreakBull ?? (isBreak && pe.label.includes("Bullish"));
            const originIdx = originInfo?.originIdx ?? pe.index;
            const rawOriginX = xOf(originIdx);
            const clampedOriginX = Math.max(PAD_L + 4, rawOriginX);
            const clampedPx = Math.max(PAD_L + 4, px);
            const hasOrigin = isBreak && originIdx !== pe.index && originIdx >= viewStart;
            const revealAnchor = hasOrigin ? originIdx : pe.index;
            if (playIdx < revealAnchor) return null;
            const lineStartX = hasOrigin ? clampedOriginX : clampedPx;
            const rawLineEndX = isBreak
              ? clampedPx
              : isPivot
                ? Math.min(CHART_W - PAD_R, clampedPx + Math.max(48, slotW * 14))
                : CHART_W - PAD_R;
            const lineEndX = Math.min(rawLineEndX, xOf(playIdx));
            const breakReached = playIdx >= pe.index;
            const midX = (lineStartX + lineEndX) / 2;
            const relIdx = pe.index - viewStart;
            const nearRight = relIdx > visibleCount * 0.72;
            const nearLeft = relIdx < visibleCount * 0.1;
            const tx = hasOrigin ? midX : nearRight ? clampedPx - 6 : nearLeft ? clampedPx + 6 : clampedPx;
            const anchor = hasOrigin ? "middle" : nearRight ? "end" : nearLeft ? "start" : "middle";
            const placeBelow =
              (isPre && pe.label.includes("LL")) || (isBreak && !isBreakBull);
            const ty = placeBelow ? py + 15 : py - 9;
            const pillX = anchor === "end" ? tx - pillW + 4 : anchor === "start" ? tx - 4 : tx - pillW / 2;
            return (
              <g key={`prior-${pe.index}-${idx}`}>
                <line
                  x1={lineStartX}
                  y1={py}
                  x2={lineEndX}
                  y2={py}
                  stroke={color}
                  strokeWidth={isPre ? 1.4 : isBos ? 2.1 : 1.7}
                  strokeDasharray={isPre ? "5 4" : isBos ? "10 3 2 3" : undefined}
                  opacity={isPre ? 0.85 : 0.95}
                />
                {hasOrigin ? (
                  <circle cx={clampedOriginX} cy={py} r={3} fill="#ffffff" stroke={color} strokeWidth="1.5" />
                ) : null}
                {pe.index >= viewStart && breakReached ? (
                  <circle cx={clampedPx} cy={py} r={isPre ? 3 : isBos ? 4 : 3.5} fill={color} />
                ) : null}
                {breakReached ? (
                  twoLine ? (
                    <>
                      <rect
                        x={pillX}
                        y={placeBelow ? ty - 9 : ty - 20}
                        width={pillW}
                        height={23}
                        rx={2.5}
                        fill="rgba(255,255,255,0.94)"
                      />
                      <text
                        x={tx}
                        y={placeBelow ? ty : ty - 10.5}
                        textAnchor={anchor}
                        fontSize="8.5"
                        fontWeight="700"
                        fill={color}
                        className="font-mono"
                      >
                        {shortName}
                      </text>
                      <text
                        x={tx}
                        y={placeBelow ? ty + 10 : ty - 0.5}
                        textAnchor={anchor}
                        fontSize="8"
                        fontWeight="600"
                        fill={color}
                        className="font-mono"
                      >
                        {priceText}
                      </text>
                    </>
                  ) : (
                    <>
                      <rect
                        x={pillX}
                        y={ty - 9.5}
                        width={pillW}
                        height={13}
                        rx={2.5}
                        fill="rgba(255,255,255,0.92)"
                      />
                      <text
                        x={tx}
                        y={ty}
                        textAnchor={anchor}
                        fontSize="8.5"
                        fontWeight="700"
                        fill={color}
                        className="font-mono"
                      >
                        {labelText}
                      </text>
                    </>
                  )
                ) : null}
              </g>
            );
          })}

          {/* Garis vertikal bar evaluasi entry */}
          {playIdx >= entryIdx ? (
            <line
              x1={entryX}
              y1={PAD_T}
              x2={entryX}
              y2={PAD_T + PLOT_H}
              stroke="rgba(15, 23, 42, 0.28)"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
          ) : null}

          {/* Candles (muncul bertahap sampai playIdx) */}
          {visibleCandles
            .filter((c) => c.index <= playIdx)
            .map((c) => {
            const x = xOf(c.index);
            const isBull = c.close >= c.open;
            const isEntry = c.index === entryIdx;
            const isStruct = !isEntry && structIndexes.has(c.index);
            const candleColor = isEntry
              ? statusColor
              : isStruct
                ? trendColor
                : isBull
                  ? "#10b981"
                  : "#ef4444";
            const yHigh = yOf(c.high);
            const yLow = yOf(c.low);
            const yTop = yOf(Math.max(c.open, c.close));
            const yBot = yOf(Math.min(c.open, c.close));
            const rectH = Math.max(1.5, yBot - yTop);
            return (
              <g
                key={c.index}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoveredIdx(c.index)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <line
                  x1={x}
                  y1={yHigh}
                  x2={x}
                  y2={yLow}
                  stroke={candleColor}
                  strokeWidth={isEntry || isStruct ? 2 : 1.1}
                />
                <rect
                  x={x - bodyW / 2}
                  y={yTop}
                  width={bodyW}
                  height={rectH}
                  rx={1.5}
                  fill={candleColor}
                />
              </g>
            );
          })}

          {/* SL/TP overlay (ilustrasi interpolasi saat mid-trade, final real saat exit) */}
          {slTpOverlay && playIdx >= entryIdx ? (() => {
            const exitIdx = candles.findIndex((c) => c.time === slTpOverlay.exitTime);
            const hasExitBar = exitIdx >= 0;
            const targetEndIdx = hasExitBar ? exitIdx : viewEnd;
            const currentEndIdx = Math.min(targetEndIdx, playIdx);
            const projectedEndIdx = Math.min(viewEnd, Math.max(currentEndIdx, entryIdx + 15));
            const endX = xOf(projectedEndIdx);
            const exitReached = hasExitBar && playIdx >= exitIdx;
            const progress =
              targetEndIdx > entryIdx
                ? Math.max(0, Math.min(1, (currentEndIdx - entryIdx) / (targetEndIdx - entryIdx)))
                : 1;
            const curSL = slTpOverlay.initialSL + (slTpOverlay.finalSL - slTpOverlay.initialSL) * progress;
            const curTP = slTpOverlay.initialTP + (slTpOverlay.finalTP - slTpOverlay.initialTP) * progress;
            const tpTopY = Math.min(entryY, yOf(curTP));
            const tpH = Math.abs(yOf(curTP) - entryY);
            const slTopY = Math.min(entryY, yOf(curSL));
            const slH = Math.abs(yOf(curSL) - entryY);
            const zoneW = Math.max(0, endX - entryX);
            // XAUUSD _Point = 0.01 -> 1.00 price move = 100 pts.
            const tpPts = Math.round((buy ? curTP - entryPrice : entryPrice - curTP) * 100);
            const slPts = Math.round((buy ? curSL - entryPrice : entryPrice - curSL) * 100);
            const tpPtsText = `${tpPts >= 0 ? "+" : ""}${tpPts} pts`;
            const slPtsText = `${slPts >= 0 ? "+" : ""}${slPts} pts`;
            const tpMoved = Math.abs(curTP - slTpOverlay.initialTP) >= 0.05;
            const slMoved = Math.abs(curSL - slTpOverlay.initialSL) >= 0.05;
            const levels = [
              { label: "Initial TP", price: slTpOverlay.initialTP, color: BULL_COLOR, dash: "4 3", width: 1.4, below: false },
              ...(tpMoved || exitReached
                ? [{ label: exitReached ? "Final TP" : "TP", price: curTP, color: BULL_COLOR, dash: undefined, width: 2.0, below: false }]
                : []),
              { label: "Initial SL", price: slTpOverlay.initialSL, color: BEAR_COLOR, dash: "4 3", width: 1.4, below: true },
              ...(slMoved || exitReached
                ? [{ label: exitReached ? "Final SL" : "SL", price: curSL, color: BEAR_COLOR, dash: undefined, width: 2.0, below: true }]
                : []),
            ];
            return (
              <g>
                {/* Shadow hijau (TP zone) dan shadow merah (SL zone) + jarak poin live */}
                {zoneW > 0 ? (
                  <>
                    <rect x={entryX} y={tpTopY} width={zoneW} height={tpH} fill="rgba(16, 185, 129, 0.11)" />
                    <rect x={entryX} y={slTopY} width={zoneW} height={slH} fill="rgba(239, 68, 68, 0.11)" />
                    {zoneW >= 34 && tpH >= 16 ? (
                      <text
                        x={entryX + zoneW - 5}
                        y={buy ? tpTopY + 12 : tpTopY + tpH - 5}
                        textAnchor="end"
                        fontSize="7.8"
                        fontWeight="700"
                        fill={BULL_COLOR}
                        opacity="0.88"
                        className="font-mono"
                      >
                        {tpPtsText}
                      </text>
                    ) : null}
                    {zoneW >= 34 && slH >= 16 ? (
                      <text
                        x={entryX + zoneW - 5}
                        y={buy ? slTopY + slH - 5 : slTopY + 12}
                        textAnchor="end"
                        fontSize="7.8"
                        fontWeight="700"
                        fill={BEAR_COLOR}
                        opacity="0.88"
                        className="font-mono"
                      >
                        {slPtsText}
                      </text>
                    ) : null}
                  </>
                ) : null}
                {levels.map((lv, lvIdx) => {
                  const ly = yOf(lv.price);
                  const nameW = lv.label.length * 5.2 + 8;
                  const priceStr = lv.price.toFixed(2);
                  const priceW = priceStr.length * 5.3 + 8;
                  // Anti-overlap: if trailing line sits within 14px of Initial line, nudge trailing label outward.
                  const initialRef = levels.find((other) => other.color === lv.color && other.dash);
                  const tooClose =
                    !lv.dash && initialRef ? Math.abs(yOf(initialRef.price) - ly) < 16 : false;
                  const extraOffset = tooClose ? 11 : 0;
                  const nameY = lv.below ? ly + 12 + extraOffset : ly - 5 - extraOffset;
                  const nameX = Math.max(PAD_L + 4, Math.min(CHART_W - PAD_R - nameW - 4, entryX + 2));
                  const tipRightFits = endX + 4 + priceW <= CHART_W - PAD_R;
                  const valX = tipRightFits ? endX + 4 : endX - priceW - 4;
                  const valY = tooClose ? (lv.below ? ly + 6 : ly - 6) : ly;
                  return (
                    <g key={`${lv.label}-${lvIdx}`}>
                      <line
                        x1={entryX}
                        y1={ly}
                        x2={endX}
                        y2={ly}
                        stroke={lv.color}
                        strokeWidth={lv.width}
                        strokeDasharray={lv.dash}
                        opacity={lv.dash ? 0.85 : 0.98}
                      />
                      {/* Nama Initial TP/SL di atas/bawah garis */}
                      <rect x={nameX} y={nameY - 8.5} width={nameW} height={11.5} rx={2} fill="rgba(255,255,255,0.92)" />
                      <text
                        x={nameX + 4}
                        y={nameY}
                        textAnchor="start"
                        fontSize="8"
                        fontWeight="700"
                        fill={lv.color}
                        className="font-mono"
                      >
                        {lv.label}
                      </text>
                      {/* Nilai harga tepat di ujung kanan garis */}
                      <rect x={valX} y={valY - 6} width={priceW} height={12} rx={2} fill="rgba(255,255,255,0.94)" />
                      <text
                        x={valX + 4}
                        y={valY + 3}
                        textAnchor="start"
                        fontSize="8.2"
                        fontWeight="700"
                        fill={lv.color}
                        className="font-mono"
                      >
                        {priceStr}
                      </text>
                    </g>
                  );
                })}
                {exitReached ? (() => {
                  const ex = xOf(exitIdx);
                  const ey = yOf(slTpOverlay.exitPrice);
                  const eText = `Exit ${slTpOverlay.closeType} ${slTpOverlay.exitPrice.toFixed(2)}`;
                  const ew = eText.length * 5.4 + 10;
                  const exBox = Math.max(PAD_L + 4, Math.min(CHART_W - PAD_R - ew - 4, ex - ew - 6));
                  const eyBox = Math.max(PAD_T + 14, ey - 6);
                  return (
                    <g>
                      <line x1={ex} y1={PAD_T} x2={ex} y2={PAD_T + PLOT_H} stroke="rgba(15,23,42,0.3)" strokeWidth="1" strokeDasharray="3 3" />
                      <circle cx={ex} cy={ey} r="5" fill="#0f172a" stroke="#ffffff" strokeWidth="1.5" />
                      <rect x={exBox} y={eyBox - 9.5} width={ew} height={14} rx={3} fill="rgba(255,255,255,0.95)" stroke="#0f172a" strokeWidth="0.9" />
                      <text x={exBox + 5} y={eyBox} fontSize="8.5" fontWeight="700" fill="#0f172a" className="font-mono">
                        {eText}
                      </text>
                    </g>
                  );
                })() : null}
              </g>
            );
          })() : null}

          {playIdx >= entryIdx ? (() => {
            const boxW = Math.max(entryLine1.length * 5.6, entryLine2.length * 5.2) + 16;
            const boxH = 28;
            // Place callout cleanly OUTSIDE the SL/TP shadow box with a leader arrow to the dot.
            const clearTopY = slTpOverlay
              ? Math.min(yOf(slTpOverlay.initialTP), yOf(slTpOverlay.finalTP), entryY) - 56
              : entryY - 58;
            const clearBotY = slTpOverlay
              ? Math.max(yOf(slTpOverlay.initialSL), yOf(slTpOverlay.finalSL), entryY) + 34
              : entryY + 34;
            const placeAbove = clearTopY >= PAD_T + 8;
            const boxY = placeAbove
              ? Math.max(PAD_T + 8, clearTopY)
              : Math.min(PAD_T + PLOT_H - boxH - 8, clearBotY);
            const preferLeft = entryX > PAD_L + PLOT_W * 0.45;
            const rawBoxX = preferLeft ? entryX - boxW - 22 : entryX + 22;
            const boxX = Math.max(PAD_L + 6, Math.min(CHART_W - PAD_R - boxW - 6, rawBoxX));
            const anchorEdgeX = boxX + boxW / 2 < entryX ? boxX + boxW : boxX;
            const anchorEdgeY = boxY + boxH / 2;
            const elbowX = entryX;
            const elbowY = anchorEdgeY;
            const arrowTipY = placeAbove ? entryY - 7 : entryY + 7;
            const arrowPts = placeAbove
              ? `${entryX - 3.5},${arrowTipY - 5} ${entryX + 3.5},${arrowTipY - 5} ${entryX},${arrowTipY}`
              : `${entryX - 3.5},${arrowTipY + 5} ${entryX + 3.5},${arrowTipY + 5} ${entryX},${arrowTipY}`;
            return (
              <g>
                {/* Leader line + panah mengarah tepat ke dot Entry */}
                <polyline
                  points={`${anchorEdgeX},${anchorEdgeY} ${elbowX},${elbowY} ${entryX},${arrowTipY}`}
                  fill="none"
                  stroke={statusColor}
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                  opacity="0.9"
                />
                <polygon points={arrowPts} fill={statusColor} />
                <circle cx={entryX} cy={entryY} r="5.5" fill={statusColor} stroke="#ffffff" strokeWidth="1.6" />
                <rect
                  x={boxX}
                  y={boxY}
                  width={boxW}
                  height={boxH}
                  rx={5}
                  fill="rgba(255,255,255,0.96)"
                  stroke={statusColor}
                  strokeWidth="1"
                />
                <text
                  x={boxX + 8}
                  y={boxY + 12}
                  textAnchor="start"
                  fontSize="9"
                  fontWeight="700"
                  fill={statusColor}
                  className="font-mono"
                >
                  {entryLine1}
                </text>
                <text
                  x={boxX + 8}
                  y={boxY + 23}
                  textAnchor="start"
                  fontSize="8"
                  fontWeight="600"
                  fill="#475569"
                  className="font-mono"
                >
                  {entryLine2}
                </text>
              </g>
            );
          })() : null}

          {/* X-axis ticks */}
          {visibleCandles
            .filter((_, i) => i % tickStep === 0)
            .map((c) => (
              <text
                key={`tick-${c.index}`}
                x={xOf(c.index)}
                y={CHART_H - 22}
                textAnchor="middle"
                fontSize="8.5"
                fill="#64748b"
                className="font-mono"
              >
                {c.time.slice(5)}
              </text>
            ))}

          <text
            x={CHART_W / 2}
            y={CHART_H - 6}
            textAnchor="middle"
            fontSize="10"
            fill="#64748b"
            className="font-mono"
          >
            {`Zoom: ${visibleCount} bar M15 (${visibleCandles[0]?.time} .. ${visibleCandles[visibleCount - 1]?.time}) | Total dataset: ${totalBars} bar`}
          </text>
        </svg>
      </div>

      {replayAtTop ? null : replayControls}

      {/* Readout */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/90 px-3 py-2 font-mono text-[11px] text-slate-700">
        {hovered ? (
          <>
            <span>
              <strong>{hovered.time}</strong> | O: <strong>{hovered.open.toFixed(2)}</strong> H:{" "}
              <strong>{hovered.high.toFixed(2)}</strong> L: <strong>{hovered.low.toFixed(2)}</strong> C:{" "}
              <strong>{hovered.close.toFixed(2)}</strong>
            </span>
            <span>
              EMA200 M15: <strong>{emaM15[hovered.index].toFixed(2)}</strong> | EMA200 H1:{" "}
              <strong>{emaH1[hovered.index].toFixed(2)}</strong> | EMA200 H4:{" "}
              <strong>{emaH4[hovered.index].toFixed(2)}</strong> | Gap H4:{" "}
              <strong>{gapThreshold[hovered.index].toFixed(2)}</strong>
            </span>
            <span>
              Offset Entry:{" "}
              <strong>{hoveredOffset === 0 ? "0 (entry)" : hoveredOffset > 0 ? `+${hoveredOffset}` : hoveredOffset}</strong>{" "}
              | Event: <strong>{hoveredEventKey ? EVENT_LABELS[hoveredEventKey] : "-"}</strong>
              {hovered.index === entryIdx ? (
                <strong style={{ color: statusColor }}>
                  {` | Entry: ${status}${rejectReason ? ` — ${rejectReason}` : ""}`}
                </strong>
              ) : null}
            </span>
          </>
        ) : (
          <span className="text-slate-500">
            Hover candle untuk melihat OHLC, EMA200 M15/H1/H4, gap H4, dan status entry.
          </span>
        )}
      </div>

      {/* Penjelasan bahasa bayi (pengganti legend) atau legend standar */}
      {simpleExplanation && simpleExplanation.length > 0 ? (
        <div className="mt-2 rounded-lg border border-blue-200/70 bg-blue-50/45 px-3 py-2.5 text-[11.5px] text-slate-700 leading-relaxed">
          <div className="mb-1 font-bold text-[10.5px] text-blue-800 uppercase tracking-wider">
            Cara Baca Sederhana (Data Real Trade Ini)
          </div>
          <ol className="list-decimal space-y-0.5 pl-4">
            {simpleExplanation.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[10px] text-slate-600">
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={PRE_CHOCH_COLOR} dash="5 4" width={1.4} />
            LL / HH
          </span>
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={BULL_COLOR} dot />
            CHoCH Bullish
          </span>
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={BEAR_COLOR} dot />
            CHoCH Bearish
          </span>
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={BULL_COLOR} dash="10 3 2 3" width={2.1} dot />
            BoS Bullish #1/#2
          </span>
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={BEAR_COLOR} dash="10 3 2 3" width={2.1} dot />
            BoS Bearish #1/#2
          </span>
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={EMA_M15_COLOR} width={1.4} />
            EMA200 M15
          </span>
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={EMA_H1_COLOR} dash="9 5" width={1.6} />
            EMA200 H1
          </span>
          <span className="flex items-center gap-1.5">
            <LegendSwatch color={EMA_H4_COLOR} width={2.4} band />
            EMA200 H4 + band gapThreshold
          </span>
          <span className="flex items-center gap-1.5">
            <LegendDot color={BULL_COLOR} />
            Titik Evaluasi Entry PASS
          </span>
          <span className="flex items-center gap-1.5">
            <LegendDot color={BEAR_COLOR} />
            Titik Evaluasi Entry REJECTED
          </span>
          {slTpOverlay ? (
            <>
              <span className="flex items-center gap-1.5">
                <LegendSwatch color={BEAR_COLOR} dash="4 3" width={1.4} />
                Initial SL / Solid Final SL
              </span>
              <span className="flex items-center gap-1.5">
                <LegendSwatch color={BULL_COLOR} dash="4 3" width={1.4} />
                Initial TP / Solid Final TP
              </span>
              <span className="flex items-center gap-1.5">
                <LegendDot color="#0f172a" />
                Titik Exit
              </span>
            </>
          ) : null}
        </div>
      )}

      {/* Clickable event timestamps -> /mt5/trades?date=YYYY-MM-DD */}
      {onOpenDate ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
          <span className="text-slate-500">Lompat ke Trades:</span>
          {[
            ...priorEvents.map((pe, idx) => ({
              key: `prior-${idx}`,
              label: pe.label,
              time: candles[pe.index]?.time ?? "",
            })),
            {
              key: "entry",
              label: `Entry ${entryStructure}`,
              time: candles[entryIdx]?.time ?? "",
            },
          ]
            .filter((item) => item.time.length >= 10)
            .map((item) => {
              const dateOnly = item.time.slice(0, 10);
              return (
                <button
                  type="button"
                  key={item.key}
                  onClick={() => onOpenDate(dateOnly)}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
                  title={`Buka Trades di tanggal ${dateOnly}`}
                >
                  {item.label}: <span className="text-blue-700">{item.time}</span>
                </button>
              );
            })}
        </div>
      ) : null}
    </div>
  );
}
