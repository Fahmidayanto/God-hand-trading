import { useMemo, useState } from "react";
import {
  getModePivots,
  isPivotValidated,
  type PivotCandle,
  type PivotMarker,
  type PivotModeMeta,
} from "../data/pivotLabData";

interface PivotMotionChartProps {
  candles: PivotCandle[];
  mode: PivotModeMeta;
  scanStep: number; // 0..scanIndices.length (0 = idle/all visible)
  scanIndices: number[];
  activePhase?: number;
}

const CHART_W = 1040;
const CHART_H = 340;
const PAD_L = 56;
const PAD_R = 24;
const PAD_T = 36;
const PAD_B = 46;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

export function PivotMotionChart({
  candles,
  mode,
  scanStep,
  scanIndices,
  activePhase,
}: PivotMotionChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const pivots = useMemo(() => getModePivots(mode, candles), [mode, candles]);
  const primaryPivot = pivots[0];
  const flowEvents = mode.flowEvents;
  const flowPhase = mode.flowPhases ? (activePhase ?? 4) : 0;
  const currentFocusPhase = mode.flowPhases?.find((p) => p.step === flowPhase);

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

  const totalBars = candles.length;
  const slotW = PLOT_W / totalBars;
  const bodyW = Math.max(4, Math.min(11, slotW * 0.58));

  const xOf = (idx: number) => PAD_L + idx * slotW + slotW / 2;
  const yOf = (price: number) =>
    PAD_T + ((maxPrice - price) / (maxPrice - minPrice)) * PLOT_H;

  const activeScanBarIdx =
    scanStep > 0 && scanStep <= scanIndices.length
      ? scanIndices[scanStep - 1]
      : null;

  const extremeBreakerIdx = useMemo(() => {
    if (!mode.isAsymmetric || !primaryPivot) return null;
    let best: number | null = null;
    let bestVal = primaryPivot.isHigh ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
    for (const c of candles) {
      if (c.index >= primaryPivot.leftStart) continue;
      const breaks = primaryPivot.isHigh ? c.high > primaryPivot.price : c.low < primaryPivot.price;
      if (!breaks) continue;
      const v = primaryPivot.isHigh ? c.high : c.low;
      if (best === null || (primaryPivot.isHigh ? v > bestVal : v < bestVal)) {
        best = c.index;
        bestVal = v;
      }
    }
    return best;
  }, [candles, mode.isAsymmetric, primaryPivot]);

  const checkedSet = useMemo(() => {
    const s = new Set<number>();
    const count = Math.min(scanStep, scanIndices.length);
    for (let k = 0; k < count; k++) s.add(scanIndices[k]);
    return s;
  }, [scanStep, scanIndices]);

  const hoveredCandle = hoveredIdx !== null ? candles[hoveredIdx] : null;
  const inspectCandle = hoveredCandle ?? (activeScanBarIdx !== null ? candles[activeScanBarIdx] : null);

  const nearestPivot = (c: PivotCandle): PivotMarker => {
    let best = pivots[0];
    for (const p of pivots) {
      if (Math.abs(c.index - p.index) < Math.abs(c.index - best.index)) best = p;
    }
    return best;
  };

  const compareResult = (c: PivotCandle) => {
    const p = nearestPivot(c);
    if (!p) return "LOLOS";
    if (c.index === p.index) return "PIVOT";
    if (p.isHigh) return c.high <= p.price ? "LOLOS" : "LEBIH TINGGI";
    return c.low >= p.price ? "LOLOS" : "LEBIH RENDAH";
  };

  const inspectPivot = inspectCandle ? nearestPivot(inspectCandle) : primaryPivot;
  const leftStartIdx = primaryPivot ? primaryPivot.leftStart : 0;

  return (
    <div className="w-full overflow-x-auto">
      <div className="min-w-[820px]">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={`Chart candlestick ${mode.label} dengan ${totalBars} bar`}
        >
          {/* Pivot windows background */}
          {pivots.map((p) => {
            const ignoredWidth = mode.isAsymmetric ? p.leftStart * slotW : 0;
            return (
              <g key={`win-${p.type}`}>
                {mode.isAsymmetric ? (
                  <rect
                    x={PAD_L}
                    y={PAD_T}
                    width={ignoredWidth}
                    height={PLOT_H}
                    fill="rgba(148, 163, 184, 0.14)"
                  />
                ) : null}
                <rect
                  x={PAD_L + p.leftStart * slotW}
                  y={PAD_T}
                  width={(p.leftEnd - p.leftStart + 1) * slotW}
                  height={PLOT_H}
                  fill="rgba(37, 99, 235, 0.06)"
                />
                <rect
                  x={PAD_L + p.rightStart * slotW}
                  y={PAD_T}
                  width={(p.rightEnd - p.rightStart + 1) * slotW}
                  height={PLOT_H}
                  fill="rgba(5, 150, 105, 0.06)"
                />
              </g>
            );
          })}

          {/* Active flow phase focus region */}
          {currentFocusPhase ? (
            <rect
              x={PAD_L + currentFocusPhase.focusStart * slotW}
              y={PAD_T}
              width={(currentFocusPhase.focusEnd - currentFocusPhase.focusStart + 1) * slotW}
              height={PLOT_H}
              fill="rgba(59, 130, 246, 0.07)"
              stroke="rgba(59, 130, 246, 0.35)"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
          ) : null}

          {/* Asymmetric anchor boundary (always visible in full chain) */}
          {mode.isAsymmetric &&
          mode.anchorIndex !== null &&
          primaryPivot ? (
            <line
              x1={xOf(mode.anchorIndex)}
              y1={PAD_T - 4}
              x2={xOf(mode.anchorIndex)}
              y2={PAD_T + PLOT_H}
              stroke="#d97706"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
          ) : null}

          {/* Horizontal price grid */}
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

          {/* Row 1: window top badges */}
          {pivots.length > 1 ? (
            <text
              x={PAD_L + (PLOT_W / 2)}
              y={12}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              fill="#1d4ed8"
              className="font-mono"
            >
              {pivots.map((p) => `${p.label}: 25 BAR KIRI + 25 BAR KANAN`).join("   |   ")}
            </text>
          ) : (
            <>
              <text
                x={PAD_L + ((leftStartIdx + (primaryPivot?.index ?? 25)) / 2) * slotW}
                y={12}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill={mode.isAsymmetric ? "#b45309" : "#1d4ed8"}
                className="font-mono"
              >
                {mode.isAsymmetric
                  ? `KIRI: ${(primaryPivot?.index ?? 25) - leftStartIdx} BAR (ASIMETRIS)`
                  : "KIRI: 25 BAR (j = i-25..i-1)"}
              </text>
              <text
                x={PAD_L + ((primaryPivot?.index ?? 25) + 13.5) * slotW}
                y={12}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="#047857"
                className="font-mono"
              >
                KANAN: 25 BAR (j = i+1..i+25)
              </text>
            </>
          )}

          {/* Row 2: anchor label pill (no overlap with Row 1) */}
          {mode.isAsymmetric &&
          mode.anchorIndex !== null ? (() => {
            const ax = xOf(mode.anchorIndex);
            const label = mode.anchorLabel;
            const width = label.length * 6 + 12;
            return (
              <g>
                <rect
                  x={ax - width / 2}
                  y={17}
                  width={width}
                  height={14}
                  rx={4}
                  fill="rgba(255,255,255,0.95)"
                  stroke="#d97706"
                  strokeWidth="1"
                />
                <text
                  x={ax}
                  y={28}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#b45309"
                  className="font-mono"
                >
                  {label}
                </text>
              </g>
            );
          })() : null}

          {/* Flow markers: full chain CHoCH & BoS segments always visible */}
          {mode.flowPhases && flowEvents ? (() => {
            const bullish = mode.trendBadge === "BULLISH";
            const trendColor = bullish ? "#059669" : "#dc2626";
            const oldCandle = candles[flowEvents.oldPivotIdx];
            const chochCandle = candles[flowEvents.chochBarIndex];
            const postCandle = candles[flowEvents.postChochPivotIdx];
            const bosCandle = candles[flowEvents.bosBarIndex];
            const anchorCandle = candles[flowEvents.anchorIndex];
            const chochLabel = bullish ? "CHoCH Bullish" : "CHoCH Bearish";
            const bosLabel = bullish ? "BoS Bullish" : "BoS Bearish";

            const chochX1 = xOf(flowEvents.oldPivotIdx);
            const chochY1 = yOf(bullish ? oldCandle.high : oldCandle.low);
            const chochX2 = xOf(flowEvents.chochBarIndex);
            const chochY2 = yOf(chochCandle.close);

            const bosX1 = xOf(flowEvents.postChochPivotIdx);
            const bosY1 = yOf(bullish ? postCandle.high : postCandle.low);
            const bosX2 = xOf(flowEvents.bosBarIndex);
            const bosY2 = yOf(bosCandle.close);

            const hhllColor = bullish ? "#1d4ed8" : "#047857";
            const hhllRefs = [
              {
                key: "anchor",
                idx: flowEvents.anchorIndex,
                price: bullish ? anchorCandle.high : anchorCandle.low,
                label: bullish ? "BoS Bullish" : "BoS Bearish",
                endIdx: totalBars - 1,
              },
            ];

            const confirmX1 = xOf(flowEvents.postChochPivotIdx);
            const confirmX2 = xOf(Math.min(totalBars - 1, flowEvents.postChochPivotIdx + 25));
            const bracketY = PAD_T - 2;
            return (
              <g>
                {/* Reference HH / LL horizontal level lines */}
                {hhllRefs.map((ref) => {
                  const rx1 = xOf(ref.idx);
                  const rx2 = xOf(ref.endIdx);
                  const ry = yOf(ref.price);
                  const pillW = ref.label.length * 5.6 + 10;
                  const above = bullish;
                  return (
                    <g key={`hhll-ref-${ref.key}`}>
                      <line
                        x1={rx1}
                        y1={ry}
                        x2={rx2}
                        y2={ry}
                        stroke={hhllColor}
                        strokeWidth="1.2"
                        strokeDasharray="3 3"
                        opacity="0.72"
                      />
                      <circle cx={rx1} cy={ry} r={3} fill={hhllColor} />
                      <rect
                        x={rx1 + 4}
                        y={above ? ry - 15 : ry + 4}
                        width={pillW}
                        height={12}
                        rx={3}
                        fill="rgba(255,255,255,0.9)"
                        stroke={hhllColor}
                        strokeWidth="0.8"
                      />
                      <text
                        x={rx1 + 9}
                        y={above ? ry - 6 : ry + 13}
                        fontSize="8"
                        fontWeight="700"
                        fill={hhllColor}
                        className="font-mono"
                      >
                        {ref.label}
                      </text>
                    </g>
                  );
                })}
                <line
                  x1={chochX1}
                  y1={chochY1}
                  x2={chochX2}
                  y2={chochY2}
                  stroke={trendColor}
                  strokeWidth="1.8"
                  strokeDasharray="5 4"
                />
                <circle cx={chochX1} cy={chochY1} r={2.5} fill={trendColor} />
                <circle cx={chochX2} cy={chochY2} r={3.5} fill={trendColor} />
                <text
                  x={(chochX1 + chochX2) / 2}
                  y={Math.min(chochY1, chochY2) - 6}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill={trendColor}
                  className="font-mono"
                >
                  {chochLabel}
                </text>
                {/* BoS segment always visible so CHoCH -> BoS -> Anchor -> LH/HL reads as one chain */}
                <>
                    <line
                      x1={bosX1}
                      y1={bosY1}
                      x2={bosX2}
                      y2={bosY2}
                      stroke={trendColor}
                      strokeWidth={flowPhase === 2 ? "2.4" : "1.8"}
                    />
                    <circle cx={bosX1} cy={bosY1} r={2.5} fill={trendColor} />
                    <circle cx={bosX2} cy={bosY2} r={3.5} fill={trendColor} />
                    <text
                      x={(bosX1 + bosX2) / 2}
                      y={Math.max(bosY1, bosY2) + 13}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill={trendColor}
                      className="font-mono"
                    >
                      {bosLabel}
                    </text>
                    {/* 25-bar confirmation width marker */}
                    <line
                      x1={confirmX1}
                      y1={bracketY}
                      x2={confirmX2}
                      y2={bracketY}
                      stroke="#475569"
                      strokeWidth="1"
                    />
                    <line x1={confirmX1} y1={bracketY - 4} x2={confirmX1} y2={bracketY + 4} stroke="#475569" strokeWidth="1" />
                    <line x1={confirmX2} y1={bracketY - 4} x2={confirmX2} y2={bracketY + 4} stroke="#475569" strokeWidth="1" />
                    <text
                      x={(confirmX1 + confirmX2) / 2}
                      y={PAD_T - 7}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#475569"
                      className="font-mono"
                    >
                      25 bar konfirmasi
                    </text>
                  </>
              </g>
            );
          })() : null}

          {/* Pivot reference horizontal lines + labels */}
          {pivots.map((p) => {
            const validated = isPivotValidated(p, checkedSet);
            const showLine = scanStep === 0 || validated;
            if (!showLine) return null;
            const y = yOf(p.price);
            const xStart = xOf(p.index);
            const labelText = p.acceptedLabel ? `${p.label}  ${p.acceptedLabel}` : p.label;
            const labelY = p.isHigh ? y - 8 : y + 17;
            const boxY = p.isHigh ? y - 20 : y + 5;
            const boxW = labelText.length * 6.2 + 14;
            return (
              <g key={`pivot-line-${p.type}`}>
                <line
                  x1={xStart}
                  y1={y}
                  x2={CHART_W - PAD_R}
                  y2={y}
                  stroke={p.color}
                  strokeWidth="1.8"
                  strokeDasharray={p.isHigh ? "7 4" : "4 3"}
                />
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={xStart}
                  y2={y}
                  stroke={p.color}
                  strokeWidth="1"
                  opacity="0.4"
                />
                <rect
                  x={xStart + 4}
                  y={boxY}
                  width={boxW}
                  height={15}
                  rx={4}
                  fill="rgba(255,255,255,0.92)"
                  stroke={p.color}
                  strokeWidth="1"
                />
                <text
                  x={xStart + 11}
                  y={labelY}
                  fontSize="9.5"
                  fontWeight="700"
                  fill={p.color}
                  className="font-mono"
                >
                  {labelText}
                </text>
              </g>
            );
          })}

          {/* Active scanning column highlight */}
          {activeScanBarIdx !== null ? (
            <rect
              x={PAD_L + activeScanBarIdx * slotW}
              y={PAD_T}
              width={slotW}
              height={PLOT_H}
              fill="rgba(59, 130, 246, 0.22)"
              style={{
                transition: "transform 160ms cubic-bezier(0.23, 1, 0.32, 1), opacity 160ms ease",
              }}
            />
          ) : null}

          {/* Pivot bar highlight columns */}
          {pivots.map((p) => (
            <rect
              key={`pivot-col-${p.type}`}
              x={PAD_L + p.index * slotW}
              y={PAD_T}
              width={slotW}
              height={PLOT_H}
              fill={p.isHigh ? "rgba(37, 99, 235, 0.14)" : "rgba(5, 150, 105, 0.14)"}
            />
          ))}

          {/* Candles */}
          {candles.map((c) => {
            const x = xOf(c.index);
            const isBull = c.close >= c.open;
            const pivotAt = pivots.find((p) => p.index === c.index);
            const isPivot = Boolean(pivotAt);
            const isIgnored = Boolean(mode.isAsymmetric && primaryPivot && c.index < primaryPivot.leftStart);
            const isChecked = checkedSet.has(c.index);
            const isActive = c.index === activeScanBarIdx;
            const isBreaker = isIgnored && c.index === extremeBreakerIdx;

            const color = pivotAt
              ? pivotAt.color
              : isBreaker
                ? "#dc2626"
                : isBull
                  ? "#10b981"
                  : "#ef4444";

            const opacity = isPivot
              ? 1
              : isActive
                ? 1
                : isIgnored
                  ? isBreaker
                    ? 0.95
                    : mode.flowPhases
                      ? 0.55
                      : 0.32
                  : scanStep === 0 || isChecked
                    ? 0.92
                    : 0.35;

            const yHigh = yOf(c.high);
            const yLow = yOf(c.low);
            const yTop = yOf(Math.max(c.open, c.close));
            const yBot = yOf(Math.min(c.open, c.close));
            const rectH = Math.max(2, yBot - yTop);

            return (
              <g
                key={c.index}
                opacity={opacity}
                style={{
                  transition: "opacity 180ms cubic-bezier(0.23, 1, 0.32, 1)",
                  cursor: "pointer",
                }}
                onMouseEnter={() => setHoveredIdx(c.index)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <line
                  x1={x}
                  y1={yHigh}
                  x2={x}
                  y2={yLow}
                  stroke={color}
                  strokeWidth={isPivot || isActive ? 2 : 1.25}
                />
                <rect
                  x={x - bodyW / 2}
                  y={yTop}
                  width={bodyW}
                  height={rectH}
                  rx={1.5}
                  fill={color}
                />
                {pivotAt ? (
                  <circle
                    cx={x}
                    cy={pivotAt.isHigh ? yHigh - 8 : yLow + 8}
                    r={4}
                    fill={color}
                  />
                ) : null}
                {isBreaker ? (
                  <text
                    x={x}
                    y={primaryPivot?.isHigh ? yHigh - 6 : yLow + 13}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#b91c1c"
                    className="font-mono"
                  >
                    !
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* X-axis ticks */}
          {candles
            .filter((c) => c.offset === 0 || c.offset % (totalBars > 80 ? 10 : 5) === 0)
            .map((c) => (
              <text
                key={`tick-${c.index}`}
                x={xOf(c.index)}
                y={CHART_H - 22}
                textAnchor="middle"
                fontSize={c.offset === 0 ? "11" : "9.5"}
                fontWeight={c.offset === 0 ? "700" : "500"}
                fill={c.offset === 0 ? "#0f172a" : "#64748b"}
                className="font-mono"
              >
                {`${c.index}`}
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
            Total: {totalBars} candle M15 (indeks 0..{totalBars - 1})
          </text>
        </svg>
      </div>

      {/* Live readout bar */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/90 px-3 py-2 font-mono text-[11px] text-slate-700">
        {inspectCandle ? (
          <>
            <span>
              Bar <strong>#{inspectCandle.index}</strong>
              {" "}| H: <strong>{inspectCandle.high.toFixed(2)}</strong> | L: <strong>{inspectCandle.low.toFixed(2)}</strong>
            </span>
            <span>
              vs Pivot {inspectPivot?.label ?? "-"} {inspectPivot?.isHigh ? "High" : "Low"} (
              {(inspectPivot?.price ?? 0).toFixed(2)}):{" "}
              <strong
                className={
                  compareResult(inspectCandle) === "LOLOS"
                    ? "text-emerald-700"
                    : compareResult(inspectCandle) === "PIVOT"
                      ? "text-blue-700"
                      : "text-red-700"
                }
              >
                {compareResult(inspectCandle)}
              </strong>
            </span>
          </>
        ) : (
          <span className="text-slate-500">
            Hover candle mana saja atau klik Play untuk scan satu per satu.
          </span>
        )}
      </div>
    </div>
  );
}
