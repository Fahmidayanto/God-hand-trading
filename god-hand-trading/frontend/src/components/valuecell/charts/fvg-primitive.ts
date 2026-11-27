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

import type { FairValueGapZone } from "@/app/mt5/fair-value-gap";

class FvgPaneRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly source: FairValueGapPrimitive) {}

  draw(target: {
    useBitmapCoordinateSpace: (
      callback: (scope: {
        context: CanvasRenderingContext2D;
        bitmapSize: { width: number; height: number };
        horizontalPixelRatio: number;
        verticalPixelRatio: number;
      }) => void,
    ) => void;
  }): void {
    const { chart, series, zones } = this.source;
    if (!chart || !series || !this.source.visible || zones.length === 0) return;

    const timeScale = chart.timeScale();
    const visibleRange = timeScale.getVisibleRange();
    if (!visibleRange) return;

    const visibleFrom = visibleRange.from as number;
    const visibleTo = visibleRange.to as number;
    const padding = 14 * 24 * 3600;
    const visibleZones = zones.filter((zone) => (
      zone.startTime <= visibleTo + padding && zone.endTime >= visibleFrom - padding
    ));

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hpr, verticalPixelRatio: vpr }) => {
      for (const zone of visibleZones) {
        const x1 = timeScale.timeToCoordinate(zone.startTime as UTCTimestamp);
        const x2 = timeScale.timeToCoordinate(zone.endTime as UTCTimestamp);
        const top = series.priceToCoordinate(zone.topPrice);
        const bottom = series.priceToCoordinate(zone.bottomPrice);
        if (x1 === null || top === null || bottom === null) continue;

        const lx1 = x1 * hpr;
        const fallbackX = this.source.lastCandleTime
          ? timeScale.timeToCoordinate(this.source.lastCandleTime as UTCTimestamp) : null;
        const lx2 = x2 !== null
          ? x2 * hpr
          : fallbackX !== null ? (fallbackX + 90) * hpr : lx1 + 120 * hpr;
        const lyTop = Math.min(top, bottom) * vpr;
        const lyBottom = Math.max(top, bottom) * vpr;
        const width = Math.max(8 * hpr, lx2 - lx1);
        const height = Math.max(3 * vpr, lyBottom - lyTop);
        const bullish = zone.kind === "BULLISH";
        const fill = bullish ? "rgba(59, 130, 246, 0.12)" : "rgba(217, 70, 239, 0.11)";
        const border = bullish ? "rgba(96, 165, 250, 0.72)" : "rgba(232, 121, 249, 0.72)";
        const text = bullish ? "#93c5fd" : "#f0abfc";

        ctx.save();
        ctx.fillStyle = fill;
        ctx.fillRect(lx1, lyTop, width, height);

        ctx.strokeStyle = border;
        ctx.lineWidth = Math.max(1, hpr);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(lx1, lyTop);
        ctx.lineTo(lx1 + width, lyTop);
        ctx.moveTo(lx1, lyBottom);
        ctx.lineTo(lx1 + width, lyBottom);
        ctx.moveTo(lx1, lyTop);
        ctx.lineTo(lx1, lyBottom);
        ctx.stroke();

        const ce = series.priceToCoordinate(zone.cePrice);
        if (ce !== null && zone.cePrice >= zone.bottomPrice && zone.cePrice <= zone.topPrice) {
          const lyCe = Math.round(ce * vpr) + 0.5;
          ctx.globalAlpha = 0.65;
          ctx.setLineDash([3 * hpr, 3 * hpr]);
          ctx.beginPath();
          ctx.moveTo(lx1, lyCe);
          ctx.lineTo(lx1 + width, lyCe);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        const label = `${zone.label} ${Math.round(zone.fillPercent * 100)}%`;
        ctx.font = `600 ${Math.max(9, Math.round(9.5 * vpr))}px monospace`;
        const paddingX = 5 * hpr;
        const badgeHeight = 15 * vpr;
        const textWidth = ctx.measureText(label).width;
        const badgeX = Math.max(lx1, lx1 + width - textWidth - paddingX * 2);
        const badgeY = lyTop - badgeHeight - 2 * vpr;
        ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
        ctx.strokeStyle = border;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.roundRect
          ? ctx.roundRect(badgeX, badgeY, textWidth + paddingX * 2, badgeHeight, 3 * hpr)
          : ctx.rect(badgeX, badgeY, textWidth + paddingX * 2, badgeHeight);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = text;
        ctx.fillText(label, badgeX + paddingX, badgeY + badgeHeight - 3.5 * vpr);
        ctx.restore();
      }
    });
  }
}

class FvgPaneView implements IPrimitivePaneView {
  private readonly paneRenderer: FvgPaneRenderer;

  constructor(source: FairValueGapPrimitive) {
    this.paneRenderer = new FvgPaneRenderer(source);
  }

  zOrder(): "bottom" {
    return "bottom";
  }

  renderer(): IPrimitivePaneRenderer {
    return this.paneRenderer;
  }
}

export class FairValueGapPrimitive implements ISeriesPrimitive<Time> {
  chart: IChartApi | null = null;
  series: ISeriesApi<SeriesType> | null = null;
  visible = true;
  zones: FairValueGapZone[] = [];
  lastCandleTime: number | null = null;

  private requestUpdate?: () => void;
  private readonly views: readonly IPrimitivePaneView[];

  constructor() {
    this.views = [new FvgPaneView(this)];
  }

  attached(param: {
    chart: IChartApi;
    series: ISeriesApi<SeriesType>;
    requestUpdate: () => void;
  }): void {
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

  setZones(zones: FairValueGapZone[]): void {
    this.zones = zones;
    this.requestUpdate?.();
  }

  setVisible(visible: boolean): void {
    if (this.visible !== visible) {
      this.visible = visible;
      this.requestUpdate?.();
    }
  }

  setLastCandleTime(time: number | null): void {
    this.lastCandleTime = time;
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    this.requestUpdate?.();
  }
}
