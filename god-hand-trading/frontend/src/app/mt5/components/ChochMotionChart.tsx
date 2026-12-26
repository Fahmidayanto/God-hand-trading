import { useMemo, useState } from "react";
import type { ChochCandle, ChochEvents, ChochPhase, ChochPriorEvent } from "../data/chochLabData";

interface ChochMotionChartProps {
  candles: ChochCandle[];
  events: ChochEvents;
  priorEvents?: ChochPriorEvent[];
  totalBars: number;
  trendBadge: "BULLISH" | "BEARISH";
  activePhase: number;
  phases: ChochPhase[];
  onOpenDate?: (dateStr: string) => void;
}

const CHART_W = 1040;
const CHART_H = 340;
const PAD_L = 56;
const PAD_R = 24;
const PAD_T = 36;
const PAD_B = 46;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

const EVENT_LABELS: Record<keyof ChochEvents, string> = {
  preChoch: "preChoch",
  choch: "CHoCH",
  postChoch: "postChoCH",
  pullback: "pullback",
  bos: "BoS",
  expansion: "expansion",
};

export function ChochMotionChart({
  candles,
  events,
  priorEvents = [],
  totalBars,
  trendBadge,
  activePhase,
  phases,
  onOpenDate,
}: ChochMotionChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const bullish = trendBadge === "BULLISH";
  const trendColor = bullish ? "#059669" : "#dc2626";
  const preColor = "#2563eb";

  const { minPrice, maxPrice } = useMemo(() => {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const c of candles) {
      if (c.low < min) min = c.low;
      if (c.high > max) max = c.high;
    }
    const pad = (max - min) * 0.12 || 1;
    return { minPrice: min - pad, maxPrice: max + pad };
  }, [candles]);

  const slotW = PLOT_W / totalBars;
  const bodyW = Math.max(3, Math.min(10, slotW * 0.58));
  const xOf = (idx: number) => PAD_L + idx * slotW + slotW / 2;
  const yOf = (price: number) =>
    PAD_T + ((maxPrice - price) / (maxPrice - minPrice)) * PLOT_H;

  const focusPhase = phases.find((p) => p.step === activePhase);

  const preCandle = candles[events.preChoch];
  const chochCandle = candles[events.choch];
  const postCandle = candles[events.postChoch];
  const pullbackCandle = candles[events.pullback];
  const bosCandle = candles[events.bos];
  const expansionCandle = candles[events.expansion];

  const prePrice = bullish ? preCandle.low : preCandle.high;
  const chochPrice = chochCandle.close;
  const postPrice = bullish ? postCandle.high : postCandle.low;
  const bosPrice = bosCandle.close;
  const pullbackPrice = bullish ? pullbackCandle.low : pullbackCandle.high;
  const expansionPrice = bullish ? expansionCandle.high : expansionCandle.low;

  const preLabel = bullish ? "preChochLL_M15" : "preChochHH_M15";
  const chochLabel = bullish ? "CHoCH Bullish" : "CHoCH Bearish";
  const bosLabel = bullish ? "BoS Bullish" : "BoS Bearish";
  const expansionLabel = `${bullish ? "HH" : "LL"} ${expansionPrice.toFixed(2)}`;

  const hovered = hoveredIdx !== null ? candles[hoveredIdx] : null;
  const hoveredEventKey =
    hoveredIdx === null
      ? null
      : (Object.keys(events) as (keyof ChochEvents)[]).find((k) => events[k] === hoveredIdx) ?? null;

  const tickStep = Math.max(10, Math.ceil(totalBars / 10));

  return (
    <div className="w-full overflow-x-auto">
      <div className="min-w-[820px]">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`Chart CHoCH ${trendBadge} ${totalBars} bar`}
        >
          {/* Focus phase region */}
          {focusPhase ? (
            <rect
              x={PAD_L + focusPhase.focusStart * slotW}
              y={PAD_T}
              width={(focusPhase.focusEnd - focusPhase.focusStart + 1) * slotW}
              height={PLOT_H}
              fill="rgba(59, 130, 246, 0.07)"
              stroke="rgba(59, 130, 246, 0.35)"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
          ) : null}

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

          <text x={PAD_L + 4} y={14} fontSize="10.5" fontWeight="700" fill="#1d4ed8" className="font-mono">
            {`3 event sebelum → preChoch → CHoCH → BoS  |  XAUUSD M15 real 2026`}
          </text>

          {/* Prior events before CHoCH (skip the level that becomes CHoCH itself) */}
          {priorEvents
            .filter((pe) => !(bullish ? pe.label === "HH" && pe.isHigh : pe.label === "LL" && !pe.isHigh))
            .map((pe, idx) => {
              const px = xOf(pe.index);
              const py = yOf(pe.price);
              const dy = pe.isHigh ? -8 : 13;
              const color = pe.label.startsWith("BoS") ? "#dc2626" : "#475569";
              const xEnd = Math.min(CHART_W - PAD_R, xOf(events.preChoch));
              return (
                <g key={`prior-${pe.index}-${idx}`}>
                  <line
                    x1={px}
                    y1={py}
                    x2={xEnd}
                    y2={py}
                    stroke={color}
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                    opacity="0.7"
                  />
                  <circle cx={px} cy={py} r={3.5} fill={color} />
                  <text
                    x={px + 4}
                    y={py + dy}
                    textAnchor="start"
                    fontSize="8.5"
                    fontWeight="700"
                    fill={color}
                    className="font-mono"
                  >
                    {`${pe.label} ${pe.price.toFixed(2)}`}
                  </text>
                </g>
              );
            })}

          {/* preChoch level */}
          <line
            x1={xOf(events.preChoch) - 5 * slotW}
            y1={yOf(prePrice)}
            x2={xOf(events.choch)}
            y2={yOf(prePrice)}
            stroke={preColor}
            strokeWidth="1.4"
            strokeDasharray="5 4"
            opacity="0.85"
          />
          <circle cx={xOf(events.preChoch)} cy={yOf(prePrice)} r={3.5} fill={preColor} />
          <text
            x={xOf(events.preChoch) - 6}
            y={bullish ? yOf(prePrice) + 14 : yOf(prePrice) - 8}
            textAnchor="end"
            fontSize="9.5"
            fontWeight="700"
            fill={preColor}
            className="font-mono"
          >
            {preLabel} {prePrice.toFixed(2)}
          </text>

          {/* CHoCH horizontal breakout line starting directly from the broken HH/LL bar top/bottom (EA OBJ_TREND) */}
          {(() => {
            const brokenPrior = priorEvents.find((pe) =>
              bullish ? pe.label === "HH" && pe.isHigh : pe.label === "LL" && !pe.isHigh,
            );
            const brokenIdx = brokenPrior ? brokenPrior.index : Math.max(0, events.preChoch - 12);
            const brokenCandle = candles[brokenIdx];
            const linePrice = brokenPrior
              ? brokenPrior.price
              : bullish
                ? brokenCandle.high
                : brokenCandle.low;
            const startX = xOf(brokenIdx);
            const endX = xOf(events.choch);
            const lineY = yOf(linePrice);
            return (
              <g>
                <line
                  x1={startX}
                  y1={lineY}
                  x2={endX}
                  y2={lineY}
                  stroke={trendColor}
                  strokeWidth="1.9"
                  strokeDasharray="6 4"
                />
                <circle cx={startX} cy={lineY} r={3.5} fill={trendColor} />
                <circle cx={endX} cy={yOf(chochPrice)} r={4} fill={trendColor} />
                <line
                  x1={xOf(events.preChoch)}
                  y1={yOf(prePrice)}
                  x2={endX}
                  y2={yOf(chochPrice)}
                  stroke={trendColor}
                  strokeWidth="1.4"
                  strokeDasharray="3 3"
                  opacity="0.65"
                />
                <text
                  x={(startX + endX) / 2}
                  y={bullish ? lineY - 8 : lineY + 14}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill={trendColor}
                  className="font-mono"
                >
                  {`${chochLabel} ${linePrice.toFixed(2)}`}
                </text>
              </g>
            );
          })()}

          {/* postCHoCH anchor dot only (clean like LH/HL Asimetris) */}
          <circle cx={xOf(events.postChoch)} cy={yOf(postPrice)} r={3} fill={trendColor} />

          {/* BoS segment */}
          <line
            x1={xOf(events.postChoch)}
            y1={yOf(postPrice)}
            x2={xOf(events.bos)}
            y2={yOf(bosPrice)}
            stroke={trendColor}
            strokeWidth="2"
          />
          <circle cx={xOf(events.bos)} cy={yOf(bosPrice)} r={4} fill={trendColor} />
          <text
            x={(xOf(events.postChoch) + xOf(events.bos)) / 2}
            y={bullish ? Math.min(yOf(postPrice), yOf(bosPrice)) - 7 : Math.max(yOf(postPrice), yOf(bosPrice)) + 14}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill={trendColor}
            className="font-mono"
          >
            {`${bosLabel} ${bosPrice.toFixed(2)}`}
          </text>

          {/* pullback marker */}
          <circle cx={xOf(events.pullback)} cy={yOf(pullbackPrice)} r={2.5} fill="#64748b" />
          <text
            x={xOf(events.pullback) + 5}
            y={bullish ? yOf(pullbackPrice) + 14 : yOf(pullbackPrice) - 7}
            fontSize="8.5"
            fontWeight="600"
            fill="#64748b"
            className="font-mono"
          >
            pullback
          </text>

          {/* expansion marker */}
          <circle cx={xOf(events.expansion)} cy={yOf(expansionPrice)} r={3.5} fill={trendColor} />
          <text
            x={xOf(events.expansion)}
            y={bullish ? yOf(expansionPrice) - 8 : yOf(expansionPrice) + 15}
            textAnchor="end"
            fontSize="9.5"
            fontWeight="700"
            fill={trendColor}
            className="font-mono"
          >
            {expansionLabel}
          </text>

          {/* Candles */}
          {candles.map((c) => {
            const x = xOf(c.index);
            const isBull = c.close >= c.open;
            const isPrior = priorEvents.some(
              (pe) =>
                pe.index === c.index &&
                !(bullish ? pe.label === "HH" && pe.isHigh : pe.label === "LL" && !pe.isHigh),
            );
            const isEvent = events.choch === c.index || events.bos === c.index;
            const candleColor = isEvent
              ? trendColor
              : isPrior
                ? "#334155"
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
                  strokeWidth={isEvent || isPrior ? 2 : 1.1}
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

          {/* X-axis ticks */}
          {candles
            .filter((c) => c.index % tickStep === 0)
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
            {`Total: ${totalBars} candle M15 (${candles[0]?.time} .. ${candles[totalBars - 1]?.time})`}
          </text>
        </svg>
      </div>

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
              Event: <strong>{hoveredEventKey ? EVENT_LABELS[hoveredEventKey] : "-"}</strong>
            </span>
          </>
        ) : (
          <span className="text-slate-500">Hover candle untuk melihat OHLC dan event pada bar tersebut.</span>
        )}
      </div>

      {/* Clickable event timestamps -> /mt5/trades?date=YYYY-MM-DD */}
      {onOpenDate ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
          <span className="text-slate-500">Lompat ke Trades:</span>
          {[
            ...priorEvents.map((pe, idx) => ({
              key: `prior-${idx}`,
              label: `-${priorEvents.length - idx} ${pe.label}`,
              time: pe.time,
            })),
            { key: "pre", label: preLabel.replace("_M15", ""), time: preCandle.time },
            { key: "choch", label: chochLabel, time: chochCandle.time },
            { key: "bos", label: bosLabel, time: bosCandle.time },
            { key: "exp", label: bullish ? "HH" : "LL", time: expansionCandle.time },
          ].map((item) => {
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
