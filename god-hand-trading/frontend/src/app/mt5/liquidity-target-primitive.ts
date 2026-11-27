import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesType,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import type {
  LiquidityTradeSnapshot,
  LiquidityTargetRung,
  LiveLiquidityCandidate,
} from "./liquidity-target-engine.ts";

export interface LiquidityTargetRenderItem {
  id: string;
  ordinal: number | null;
  price: number;
  startTime: number;
  endTime: number;
  label: string;
  status: string;
  isHit: boolean;
  isLive: boolean;
  opacity: number;
  source: string;
}

function confidenceText(target: LiquidityTargetRung): string {
  return target.entryConfidence === null ? "N/A" : `${target.entryConfidence}%`;
}

function initialTargetItem(target: LiquidityTargetRung, entryTime: number, lastCandleTime: number): LiquidityTargetRenderItem {
  return {
    id: target.id,
    ordinal: target.ordinal,
    price: target.price,
    startTime: entryTime,
    endTime: Math.max(entryTime, lastCandleTime),
    label: `TP${target.ordinal} ${target.label} ${target.price.toFixed(2)} ${confidenceText(target)} n=${target.sampleCount} ${target.status}`,
    status: target.status,
    isHit: target.status === "HIT",
    isLive: false,
    opacity: target.status === "HIT" ? 0.66 : target.status === "PENDING" ? 1 : 0.45,
    source: target.sources[0] ?? "PDH",
  };
}

function liveTargetItem(candidate: LiveLiquidityCandidate, lastCandleTime: number): LiquidityTargetRenderItem {
  return {
    id: `live-${candidate.id}`,
    ordinal: null,
    price: candidate.price,
    startTime: candidate.formedAt,
    endTime: Math.max(candidate.formedAt, lastCandleTime),
    label: `NEW ${candidate.label} ${candidate.price.toFixed(2)} N/A n=0 NEW`,
    status: "NEW",
    isHit: false,
    isLive: true,
    opacity: 0.38,
    source: candidate.source,
  };
}

export function buildLiquidityTargetRenderItems(
  snapshot: Pick<LiquidityTradeSnapshot, "entryTime" | "initialTargets" | "liveCandidates">,
  lastCandleTime: number,
  liveCandidates: LiveLiquidityCandidate[] = snapshot.liveCandidates,
): LiquidityTargetRenderItem[] {
  const initial = snapshot.initialTargets.map((target) => initialTargetItem(target, snapshot.entryTime, lastCandleTime));
  const live = liveCandidates
    .filter((candidate) => Number.isFinite(candidate.price) && candidate.formedAt <= lastCandleTime)
    .map((candidate) => liveTargetItem(candidate, lastCandleTime));
  return [...initial, ...live];
}

function sourceColor(source: string): string {
  if (source === "FVG") return "#f59e0b";
  if (source === "EQH" || source === "EQL") return "#a855f7";
  if (source === "PWH" || source === "PWL") return "#c084fc";
  if (source === "CLEAR_SWING") return "#22c55e";
  if (source === "SESSION") return "#fb923c";
  return "#38bdf8";
}

class LiquidityTargetPaneRenderer implements IPrimitivePaneRenderer {
  private readonly source: LiquidityTargetPrimitive;

  constructor(source: LiquidityTargetPrimitive) {
    this.source = source;
  }

  draw(target: {
    useBitmapCoordinateSpace: (callback: (scope: {
      context: CanvasRenderingContext2D;
      horizontalPixelRatio: number;
      verticalPixelRatio: number;
    }) => void) => void;
  }): void {
    if (!this.source.visible || !this.source.chart || !this.source.series || this.source.items.length === 0) return;
    const range = this.source.chart.timeScale().getVisibleRange();
    if (!range) return;

    target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio: hpr, verticalPixelRatio: vpr }) => {
      for (const item of this.source.items) {
        if (item.endTime < Number(range.from) || item.startTime > Number(range.to)) continue;
        const x1 = this.source.chart?.timeScale().timeToCoordinate(item.startTime as UTCTimestamp);
        const x2 = this.source.chart?.timeScale().timeToCoordinate(item.endTime as UTCTimestamp);
        const y = this.source.series?.priceToCoordinate(item.price);
        if (x1 === null || x1 === undefined || y === null || y === undefined) continue;

        const startX = x1 * hpr;
        const endX = (x2 ?? x1 + 120) * hpr;
        const lineY = Math.round(y * vpr) + 0.5;
        const color = sourceColor(item.source);
        context.save();
        context.globalAlpha = item.opacity;
        context.strokeStyle = color;
        context.lineWidth = (item.isHit ? 1.6 : 1.2) * hpr;
        context.setLineDash(item.isLive ? [3 * hpr, 4 * hpr] : item.isHit ? [7 * hpr, 3 * hpr] : []);
        context.beginPath();
        context.moveTo(startX, lineY);
        context.lineTo(Math.max(endX, startX + 32 * hpr), lineY);
        context.stroke();
        context.setLineDash([]);

        context.font = `700 ${Math.max(9, 9 * vpr)}px monospace`;
        const textWidth = context.measureText(item.label).width;
        const labelX = Math.max(startX + 4 * hpr, Math.max(endX, startX + 32 * hpr) - textWidth - 8 * hpr);
        const labelY = lineY - 5 * vpr;
        context.fillStyle = "rgba(15, 23, 42, 0.92)";
        context.fillRect(labelX - 4 * hpr, labelY - 10 * vpr, textWidth + 8 * hpr, 14 * vpr);
        context.fillStyle = item.isHit ? "#cbd5e1" : color;
        context.fillText(item.label, labelX, labelY);
        context.restore();
      }
    });
  }
}

class LiquidityTargetPaneView implements IPrimitivePaneView {
  private readonly rendererInstance: LiquidityTargetPaneRenderer;

  constructor(source: LiquidityTargetPrimitive) {
    this.rendererInstance = new LiquidityTargetPaneRenderer(source);
  }

  zOrder(): "bottom" | "normal" | "top" {
    return "top";
  }

  renderer(): IPrimitivePaneRenderer {
    return this.rendererInstance;
  }
}

export class LiquidityTargetPrimitive implements ISeriesPrimitive<Time> {
  chart: IChartApi | null = null;
  series: ISeriesApi<SeriesType> | null = null;
  visible = true;
  items: LiquidityTargetRenderItem[] = [];
  private requestUpdate?: () => void;
  private readonly views: readonly IPrimitivePaneView[];

  constructor() {
    this.views = [new LiquidityTargetPaneView(this)];
  }

  attached(param: { chart: IChartApi; series: ISeriesApi<SeriesType>; requestUpdate: () => void }): void {
    this.chart = param.chart;
    this.series = param.series;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = undefined;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  updateAllViews(): void {}

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.requestUpdate?.();
  }

  setItems(items: LiquidityTargetRenderItem[]): void {
    this.items = items;
    this.requestUpdate?.();
  }
}
