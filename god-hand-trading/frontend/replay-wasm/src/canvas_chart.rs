use wasm_bindgen::JsValue;
use web_sys::{CanvasRenderingContext2d, HtmlCanvasElement};

use crate::engine::fair_value_gap::FairValueGapZone;
use crate::types::{
    format_mt5_time, ActivePositionItem, LayerToggles, LiquidityLevelItem, LiquidityPoolItem,
    PositionPlanner, ReplayCandle, StructureLineItem, SupplyDemandZoneItem,
};

#[derive(Debug, Clone)]
pub struct ChartViewport {
    /// Number of candles visible horizontally.
    pub visible_bars: usize,
    /// Offset from the current playhead candle (0 = playhead at right edge).
    pub right_offset_bars: isize,
    /// Cursor position in CSS pixels (for crosshair).
    pub cursor_x: Option<f64>,
    pub cursor_y: Option<f64>,
}

impl Default for ChartViewport {
    fn default() -> Self {
        Self {
            visible_bars: 120,
            right_offset_bars: 6,
            cursor_x: None,
            cursor_y: None,
        }
    }
}

pub struct ChartRenderContext<'a> {
    pub candles: &'a [ReplayCandle],
    pub playhead_idx: usize,
    pub price_decimals: usize,
    pub toggles: &'a LayerToggles,
    pub structure_lines: &'a [StructureLineItem],
    pub sd_zones: &'a [SupplyDemandZoneItem],
    pub fvg_zones: &'a [FairValueGapZone],
    pub liq_pools: &'a [LiquidityPoolItem],
    pub eq_pools: &'a [LiquidityPoolItem],
    pub clear_swings: &'a [LiquidityPoolItem],
    pub daily_levels: &'a [LiquidityLevelItem],
    pub weekly_levels: &'a [LiquidityLevelItem],
    pub session_levels: &'a [LiquidityLevelItem],
    pub positions: &'a [ActivePositionItem],
    pub planner: Option<&'a PositionPlanner>,
    pub contract_size: f64,
    pub viewport: &'a ChartViewport,
}

const PAD_TOP: f64 = 18.0;
const PAD_BOTTOM: f64 = 26.0;
const PAD_LEFT: f64 = 8.0;
const AXIS_RIGHT_W: f64 = 72.0;

pub struct ChartPlotMetrics {
    pub plot_left: f64,
    pub plot_top: f64,
    pub plot_w: f64,
    pub plot_h: f64,
    pub plot_right: f64,
    pub bar_step: f64,
    pub start_logical: isize,
    pub min_p: f64,
    pub max_p: f64,
    pub price_span: f64,
}

impl ChartPlotMetrics {
    pub fn price_to_y(&self, p: f64) -> f64 {
        self.plot_top + (self.max_p - p) / self.price_span * self.plot_h
    }
    pub fn y_to_price(&self, y: f64) -> f64 {
        self.max_p - ((y - self.plot_top) / self.plot_h) * self.price_span
    }
    pub fn idx_to_x(&self, abs_idx: usize) -> f64 {
        let rel = (abs_idx as isize) - self.start_logical;
        self.plot_left + (rel as f64) * self.bar_step + self.bar_step * 0.5
    }
}

pub fn compute_plot_metrics(
    css_w: f64,
    css_h: f64,
    candles: &[ReplayCandle],
    playhead_idx: usize,
    viewport: &ChartViewport,
    toggles: &LayerToggles,
    positions: &[ActivePositionItem],
    planner: Option<&PositionPlanner>,
) -> Option<ChartPlotMetrics> {
    if candles.is_empty() {
        return None;
    }
    let plot_left = PAD_LEFT;
    let plot_top = PAD_TOP;
    let plot_w = (css_w - PAD_LEFT - AXIS_RIGHT_W).max(100.0);
    let plot_h = (css_h - PAD_TOP - PAD_BOTTOM).max(100.0);
    let plot_right = plot_left + plot_w;
    let playhead = playhead_idx.min(candles.len() - 1);
    let vis_count = viewport.visible_bars.clamp(20, 600);
    let bar_step = plot_w / (vis_count as f64);
    let end_logical = (playhead as isize + 1 + viewport.right_offset_bars).max(1);
    let start_logical = end_logical - (vis_count as isize);
    let vis_start = start_logical.max(0) as usize;
    let vis_end = (playhead + 1).min(end_logical.max(0) as usize).min(candles.len());
    if vis_start >= vis_end {
        return None;
    }
    let slice = &candles[vis_start..vis_end];
    let mut min_p = f64::INFINITY;
    let mut max_p = f64::NEG_INFINITY;
    for c in slice {
        if c.low < min_p { min_p = c.low; }
        if c.high > max_p { max_p = c.high; }
    }
    if toggles.trades_overlay {
        let min_t = slice[0].time;
        let max_t = slice[slice.len() - 1].time;
        for pos in positions {
            if pos.is_rejected || pos.entry_time > max_t { continue; }
            if pos.exit_time.is_some_and(|et| et < min_t) { continue; }
            min_p = min_p.min(pos.entry_price);
            max_p = max_p.max(pos.entry_price);
            if let Some(s) = pos.sl { min_p = min_p.min(s); max_p = max_p.max(s); }
            if let Some(tp) = pos.tp { min_p = min_p.min(tp); max_p = max_p.max(tp); }
        }
    }
    if let Some(pl) = planner {
        min_p = min_p.min(pl.entry_price).min(pl.sl_price).min(pl.tp_price);
        max_p = max_p.max(pl.entry_price).max(pl.sl_price).max(pl.tp_price);
    }
    if !min_p.is_finite() || !max_p.is_finite() || max_p <= min_p {
        min_p = slice[0].low - 1.0;
        max_p = slice[0].high + 1.0;
    }
    let pad_p = (max_p - min_p) * 0.08;
    min_p -= pad_p;
    max_p += pad_p;
    let price_span = (max_p - min_p).max(1e-6);
    Some(ChartPlotMetrics {
        plot_left, plot_top, plot_w, plot_h, plot_right,
        bar_step, start_logical, min_p, max_p, price_span,
    })
}

/// Returns Some("entry" | "sl" | "tp") if cursor is within 9px of a Position Planner line.
pub fn hit_test_planner_line(
    metrics: &ChartPlotMetrics,
    candles_len: usize,
    pl: &PositionPlanner,
    cx: f64,
    cy: f64,
) -> Option<&'static str> {
    if candles_len == 0 {
        return None;
    }
    let x1 = metrics.idx_to_x(pl.start_idx.min(candles_len - 1));
    let x2 = metrics.idx_to_x((pl.start_idx + pl.duration_bars).min(candles_len + 20));
    let rx = x1.max(metrics.plot_left);
    let rw = (x2.min(metrics.plot_right) - rx).max(28.0);
    if cx < rx - 10.0 || cx > rx + rw + 10.0 {
        return None;
    }
    let threshold = 9.0;
    let d_tp = (cy - metrics.price_to_y(pl.tp_price)).abs();
    let d_sl = (cy - metrics.price_to_y(pl.sl_price)).abs();
    let d_en = (cy - metrics.price_to_y(pl.entry_price)).abs();
    let best = [("tp", d_tp), ("sl", d_sl), ("entry", d_en)]
        .into_iter()
        .filter(|(_, d)| *d <= threshold)
        .min_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));
    best.map(|(k, _)| k)
}

fn set_fill(ctx: &CanvasRenderingContext2d, color: &str) {
    ctx.set_fill_style_str(color);
}

fn set_stroke(ctx: &CanvasRenderingContext2d, color: &str) {
    ctx.set_stroke_style_str(color);
}

fn set_dash(ctx: &CanvasRenderingContext2d, pattern: &[f64]) {
    let arr = js_sys::Array::new();
    for &p in pattern {
        arr.push(&JsValue::from_f64(p));
    }
    let _ = ctx.set_line_dash(&arr);
}

fn find_x_for_time(
    candles: &[ReplayCandle],
    start_idx: usize,
    end_idx: usize,
    target_time: i64,
    plot_left: f64,
    bar_step: f64,
) -> f64 {
    let idx = candles.partition_point(|c| c.time < target_time) as isize;
    let rel = (idx - (start_idx as isize)).max(-2).min((end_idx as isize - start_idx as isize) + 4);
    plot_left + (rel as f64) * bar_step + bar_step * 0.5
}

pub fn render_chart(canvas: &HtmlCanvasElement, input: &ChartRenderContext<'_>) {
    let Some(win) = web_sys::window() else {
        return;
    };
    let dpr = win.device_pixel_ratio().max(1.0);
    let css_w = canvas.client_width().max(320) as f64;
    let css_h = canvas.client_height().max(260) as f64;
    let target_w = (css_w * dpr).round() as u32;
    let target_h = (css_h * dpr).round() as u32;
    if canvas.width() != target_w {
        canvas.set_width(target_w);
    }
    if canvas.height() != target_h {
        canvas.set_height(target_h);
    }

    let Ok(Some(raw_ctx)) = canvas.get_context("2d") else {
        return;
    };
    let Ok(ctx) = wasm_bindgen::JsCast::dyn_into::<CanvasRenderingContext2d>(raw_ctx) else {
        return;
    };

    ctx.set_transform(dpr, 0.0, 0.0, dpr, 0.0, 0.0).ok();

    // Background (Light Sapphire Platinum matching replay.tsx)
    set_fill(&ctx, "#ffffff");
    ctx.fill_rect(0.0, 0.0, css_w, css_h);

    let plot_left = PAD_LEFT;
    let plot_top = PAD_TOP;
    let plot_w = (css_w - PAD_LEFT - AXIS_RIGHT_W).max(100.0);
    let plot_h = (css_h - PAD_TOP - PAD_BOTTOM).max(100.0);
    let plot_right = plot_left + plot_w;
    let plot_bottom = plot_top + plot_h;

    if input.candles.is_empty() {
        set_fill(&ctx, "#64748b");
        ctx.set_font("13px ui-monospace, SFMono-Regular, Menlo, monospace");
        let _ = ctx.fill_text("Pilih rentang tanggal dan klik Load untuk memulai replay.", plot_left + 16.0, plot_top + 40.0);
        return;
    }

    let playhead = input.playhead_idx.min(input.candles.len() - 1);
    let vis_count = input.viewport.visible_bars.clamp(20, 600);
    let bar_step = plot_w / (vis_count as f64);
    let candle_body_w = (bar_step * 0.66).clamp(2.0, 14.0);

    let end_logical = (playhead as isize + 1 + input.viewport.right_offset_bars).max(1);
    let start_logical = end_logical - (vis_count as isize);
    let vis_start = start_logical.max(0) as usize;
    let vis_end = (playhead + 1).min(end_logical.max(0) as usize).min(input.candles.len());

    if vis_start >= vis_end {
        return;
    }

    let slice = &input.candles[vis_start..vis_end];

    // Price range with 8% padding
    let mut min_p = f64::INFINITY;
    let mut max_p = f64::NEG_INFINITY;
    for c in slice {
        if c.low < min_p {
            min_p = c.low;
        }
        if c.high > max_p {
            max_p = c.high;
        }
    }
    if input.toggles.trades_overlay {
        let min_t = slice[0].time;
        let max_t = slice[slice.len() - 1].time;
        for pos in input.positions {
            if pos.is_rejected || pos.entry_time > max_t {
                continue;
            }
            if pos.exit_time.is_some_and(|et| et < min_t) {
                continue;
            }
            min_p = min_p.min(pos.entry_price);
            max_p = max_p.max(pos.entry_price);
            if let Some(s) = pos.sl {
                min_p = min_p.min(s);
                max_p = max_p.max(s);
            }
            if let Some(tp) = pos.tp {
                min_p = min_p.min(tp);
                max_p = max_p.max(tp);
            }
        }
    }
    if let Some(pl) = input.planner {
        min_p = min_p.min(pl.entry_price).min(pl.sl_price).min(pl.tp_price);
        max_p = max_p.max(pl.entry_price).max(pl.sl_price).max(pl.tp_price);
    }
    if !min_p.is_finite() || !max_p.is_finite() || max_p <= min_p {
        min_p = slice[0].low - 1.0;
        max_p = slice[0].high + 1.0;
    }
    let pad_p = (max_p - min_p) * 0.08;
    min_p -= pad_p;
    max_p += pad_p;
    let price_span = (max_p - min_p).max(1e-6);

    let price_to_y = |p: f64| -> f64 { plot_top + (max_p - p) / price_span * plot_h };
    let idx_to_x = |abs_idx: usize| -> f64 {
        let rel = (abs_idx as isize) - start_logical;
        plot_left + (rel as f64) * bar_step + bar_step * 0.5
    };

    // Grid lines (crisp light slate matching TradingView / lightweight-charts)
    set_stroke(&ctx, "rgba(148, 163, 184, 0.22)");
    ctx.set_line_width(1.0);
    set_dash(&ctx, &[]);
    let grid_rows = 7usize;
    ctx.set_font("10px ui-monospace, SFMono-Regular, Menlo, monospace");
    for r in 0..=grid_rows {
        let ratio = (r as f64) / (grid_rows as f64);
        let y = plot_top + ratio * plot_h;
        ctx.begin_path();
        ctx.move_to(plot_left, y);
        ctx.line_to(plot_right, y);
        ctx.stroke();

        let p_val = max_p - ratio * price_span;
        set_fill(&ctx, "#475569");
        let _ = ctx.fill_text(&format!("{:.*}", input.price_decimals, p_val), plot_right + 6.0, y + 3.0);
    }

    // Clip to plot area for overlays & candles
    ctx.save();
    ctx.begin_path();
    ctx.rect(plot_left, plot_top, plot_w, plot_h);
    ctx.clip();

    // 1. Supply & Demand zones
    if input.toggles.supply_demand {
        for z in input.sd_zones {
            let x1 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, z.start_time, plot_left, bar_step);
            let x2 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, z.end_time, plot_left, bar_step);
            if x2 < plot_left || x1 > plot_right {
                continue;
            }
            let y1 = price_to_y(z.top_price);
            let y2 = price_to_y(z.bottom_price);
            let is_supply = z.zone_type == "SUPPLY";
            let alpha = if z.is_mitigated { 0.08 } else { 0.18 };
            set_fill(&ctx, &if is_supply {
                format!("rgba(239, 68, 68, {})", alpha)
            } else {
                format!("rgba(16, 185, 129, {})", alpha)
            });
            let rx = x1.max(plot_left);
            let rw = (x2.min(plot_right) - rx).max(2.0);
            ctx.fill_rect(rx, y1, rw, (y2 - y1).max(2.0));
        }
    }

    // 1b. Fair Value Gaps (FVG)
    if input.toggles.fvg {
        for z in input.fvg_zones {
            let x1 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, z.start_time, plot_left, bar_step);
            let x2 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, z.end_time, plot_left, bar_step);
            if x2 < plot_left || x1 > plot_right {
                continue;
            }
            let y1 = price_to_y(z.top_price);
            let y2 = price_to_y(z.bottom_price);
            let is_bull = z.kind == "BULLISH";
            set_fill(&ctx, if is_bull { "rgba(20, 184, 166, 0.16)" } else { "rgba(249, 115, 22, 0.16)" });
            let rx = x1.max(plot_left);
            let rw = (x2.min(plot_right) - rx).max(2.0);
            ctx.fill_rect(rx, y1, rw, (y2 - y1).max(2.0));

            let y_ce = price_to_y(z.ce_price);
            set_stroke(&ctx, if is_bull { "rgba(45, 212, 191, 0.7)" } else { "rgba(251, 146, 60, 0.7)" });
            ctx.set_line_width(1.0);
            set_dash(&ctx, &[2.0, 3.0]);
            ctx.begin_path();
            ctx.move_to(rx, y_ce);
            ctx.line_to(rx + rw, y_ce);
            ctx.stroke();
            set_dash(&ctx, &[]);
        }
    }

    // 2. Trade Entry / SL / TP overlays
    if input.toggles.trades_overlay {
        let playhead_time = input.candles[playhead].time;
        for pos in input.positions {
            if pos.is_rejected {
                continue;
            }
            let t_end = pos.exit_time.unwrap_or(playhead_time);
            let x1 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, pos.entry_time, plot_left, bar_step);
            let x2 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, t_end, plot_left, bar_step);
            if x2 < plot_left || x1 > plot_right {
                continue;
            }
            let rx = x1.max(plot_left);
            let rw = (x2.min(plot_right) - rx).max(4.0);
            let y_entry = price_to_y(pos.entry_price);

            if let Some(tp) = pos.tp {
                let y_tp = price_to_y(tp);
                set_fill(&ctx, "rgba(16, 185, 129, 0.14)");
                ctx.fill_rect(rx, y_entry.min(y_tp), rw, (y_tp - y_entry).abs());
            }
            if let Some(sl) = pos.sl {
                let y_sl = price_to_y(sl);
                set_fill(&ctx, "rgba(239, 68, 68, 0.14)");
                ctx.fill_rect(rx, y_entry.min(y_sl), rw, (y_sl - y_entry).abs());
            }

            set_stroke(&ctx, if pos.trade_type == "BUY" { "#38bdf8" } else { "#fb7185" });
            ctx.set_line_width(1.5);
            set_dash(&ctx, &[3.0, 3.0]);
            ctx.begin_path();
            ctx.move_to(rx, y_entry);
            ctx.line_to(rx + rw, y_entry);
            ctx.stroke();
        }
        set_dash(&ctx, &[]);
    }

    // 3. Liquidity Levels (PDH/PDL, PWH/PWL, Sessions)
    let draw_levels = |levels: &[LiquidityLevelItem], color: &str| {
        ctx.set_line_width(1.0);
        set_dash(&ctx, &[5.0, 3.0]);
        for lv in levels {
            let x1 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, lv.start_time, plot_left, bar_step);
            let x2 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, lv.end_time, plot_left, bar_step);
            if x2 < plot_left || x1 > plot_right {
                continue;
            }
            let y = price_to_y(lv.price);
            set_stroke(&ctx, color);
            ctx.begin_path();
            ctx.move_to(x1.max(plot_left), y);
            ctx.line_to(x2.min(plot_right), y);
            ctx.stroke();
            set_fill(&ctx, color);
            let _ = ctx.fill_text(&lv.level_type, x1.max(plot_left) + 3.0, y - 3.0);
        }
        set_dash(&ctx, &[]);
    };
    if input.toggles.pdh_pdl {
        draw_levels(input.daily_levels, "rgba(250, 204, 21, 0.72)");
    }
    if input.toggles.pwh_pwl {
        draw_levels(input.weekly_levels, "rgba(192, 132, 252, 0.72)");
    }
    if input.toggles.sessions {
        draw_levels(input.session_levels, "rgba(56, 189, 248, 0.55)");
    }

    // 4. Liquidity Pools (BSL/SSL), EQH/EQL, and Clear Swings
    let draw_pools = |pools: &[LiquidityPoolItem], bsl_col: &str, ssl_col: &str, dash: &[f64], show_label: bool| {
        ctx.set_line_width(1.0);
        set_dash(&ctx, dash);
        for pool in pools {
            let x1 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, pool.start_time, plot_left, bar_step);
            let x2 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, pool.end_time, plot_left, bar_step);
            if x2 < plot_left || x1 > plot_right {
                continue;
            }
            let y = price_to_y(pool.price);
            let col = if pool.pool_type == "BSL" { bsl_col } else { ssl_col };
            set_stroke(&ctx, col);
            ctx.begin_path();
            ctx.move_to(x1.max(plot_left), y);
            ctx.line_to(x2.min(plot_right), y);
            ctx.stroke();
            if show_label {
                set_fill(&ctx, col);
                let _ = ctx.fill_text(&pool.label, x1.max(plot_left) + 3.0, y - 3.0);
            }
        }
        set_dash(&ctx, &[]);
    };
    if input.toggles.liquidity_pools {
        draw_pools(input.liq_pools, "#f59e0b", "#06b6d4", &[2.0, 2.0], false);
    }
    if input.toggles.equal_hl {
        draw_pools(input.eq_pools, "#fb7185", "#22d3ee", &[6.0, 2.0], true);
    }
    if input.toggles.clear_swings {
        draw_pools(input.clear_swings, "rgba(251, 191, 36, 0.7)", "rgba(56, 189, 248, 0.7)", &[3.0, 4.0], true);
    }

    // 5. Candlesticks
    for abs_idx in vis_start..vis_end {
        let c = &input.candles[abs_idx];
        let x = idx_to_x(abs_idx);
        let y_high = price_to_y(c.high);
        let y_low = price_to_y(c.low);
        let y_open = price_to_y(c.open);
        let y_close = price_to_y(c.close);
        let bull = c.close >= c.open;
        let col = if bull { "#10b981" } else { "#ef4444" };

        set_stroke(&ctx, col);
        ctx.set_line_width(1.0);
        ctx.begin_path();
        ctx.move_to(x, y_high);
        ctx.line_to(x, y_low);
        ctx.stroke();

        set_fill(&ctx, col);
        let body_top = y_open.min(y_close);
        let body_h = (y_close - y_open).abs().max(1.0);
        ctx.fill_rect(x - candle_body_w * 0.5, body_top, candle_body_w, body_h);
    }

    // 6. MA20 / MA50 overlays
    let draw_ma = |period: usize, color: &str| {
        if period == 0 || input.candles.len() < period {
            return;
        }
        set_stroke(&ctx, color);
        ctx.set_line_width(1.4);
        ctx.begin_path();
        let mut started = false;
        for abs_idx in vis_start..vis_end {
            if abs_idx + 1 < period {
                continue;
            }
            let sum: f64 = input.candles[(abs_idx + 1 - period)..=abs_idx].iter().map(|c| c.close).sum();
            let avg = sum / (period as f64);
            let x = idx_to_x(abs_idx);
            let y = price_to_y(avg);
            if !started {
                ctx.move_to(x, y);
                started = true;
            } else {
                ctx.line_to(x, y);
            }
        }
        if started {
            ctx.stroke();
        }
    };
    if input.toggles.ma20 {
        draw_ma(20, "#38bdf8");
    }
    if input.toggles.ma50 {
        draw_ma(50, "#f59e0b");
    }

    // 7. Structure Lines (HH/LL/LH/HL/BOS/CHOCH)
    if input.toggles.structure_lines {
        for line in input.structure_lines {
            let x1 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, line.start_time, plot_left, bar_step);
            let x2 = find_x_for_time(input.candles, start_logical.max(0) as usize, vis_end, line.end_time, plot_left, bar_step);
            if x2 < plot_left || x1 > plot_right {
                continue;
            }
            let y = price_to_y(line.price);
            set_stroke(&ctx, &line.color);
            ctx.set_line_width(line.line_width);
            match line.line_style {
                1 => set_dash(&ctx, &[2.0, 3.0]),
                2 => set_dash(&ctx, &[6.0, 4.0]),
                _ => set_dash(&ctx, &[]),
            }
            ctx.begin_path();
            ctx.move_to(x1.max(plot_left), y);
            ctx.line_to(x2.min(plot_right), y);
            ctx.stroke();
            set_fill(&ctx, &line.color);
            let _ = ctx.fill_text(&line.label, x1.max(plot_left) + 4.0, y - 4.0);
        }
        set_dash(&ctx, &[]);
    }

    // 7b. Interactive Position Planner (Long/Short Risk/Reward box)
    if let Some(pl) = input.planner {
        let x1 = idx_to_x(pl.start_idx.min(input.candles.len() - 1));
        let x2 = idx_to_x((pl.start_idx + pl.duration_bars).min(input.candles.len() + 20));
        let rx = x1.max(plot_left);
        let rw = (x2.min(plot_right) - rx).max(28.0);
        let y_entry = price_to_y(pl.entry_price);
        let y_tp = price_to_y(pl.tp_price);
        let y_sl = price_to_y(pl.sl_price);

        // TP zone
        set_fill(&ctx, "rgba(16, 185, 129, 0.22)");
        ctx.fill_rect(rx, y_entry.min(y_tp), rw, (y_tp - y_entry).abs().max(2.0));
        set_stroke(&ctx, "#10b981");
        ctx.set_line_width(1.2);
        ctx.stroke_rect(rx, y_entry.min(y_tp), rw, (y_tp - y_entry).abs().max(2.0));

        // SL zone
        set_fill(&ctx, "rgba(239, 68, 68, 0.22)");
        ctx.fill_rect(rx, y_entry.min(y_sl), rw, (y_sl - y_entry).abs().max(2.0));
        set_stroke(&ctx, "#ef4444");
        ctx.stroke_rect(rx, y_entry.min(y_sl), rw, (y_sl - y_entry).abs().max(2.0));

        // Entry dashed line (crisp dark slate on light canvas)
        set_stroke(&ctx, "#0f172a");
        ctx.set_line_width(1.6);
        set_dash(&ctx, &[4.0, 3.0]);
        ctx.begin_path();
        ctx.move_to(rx, y_entry);
        ctx.line_to(rx + rw, y_entry);
        ctx.stroke();
        set_dash(&ctx, &[]);

        // Draggable handle knobs for TP / Entry / SL
        let draw_handle = |hy: f64, fill: &str| {
            ctx.begin_path();
            let _ = ctx.arc(rx + rw, hy, 5.0, 0.0, std::f64::consts::TAU);
            set_fill(&ctx, fill);
            ctx.fill();
            set_stroke(&ctx, "#ffffff");
            ctx.set_line_width(1.5);
            ctx.stroke();
        };
        draw_handle(y_tp, "#10b981");
        draw_handle(y_entry, "#0f172a");
        draw_handle(y_sl, "#ef4444");

        let lbl = format!(
            "{} | R:R 1:{:.2} | Risk ${:.2} | Reward ${:.2} (drag handles)",
            if pl.is_long { "LONG" } else { "SHORT" },
            pl.risk_reward_ratio(),
            pl.risk_usd(input.contract_size),
            pl.reward_usd(input.contract_size)
        );
        set_fill(&ctx, "#0f172a");
        ctx.set_font("bold 11px ui-monospace, SFMono-Regular, Menlo, monospace");
        let _ = ctx.fill_text(&lbl, rx + 6.0, y_entry - 6.0);
    }

    // Playhead current price line
    let cur = &input.candles[playhead];
    let y_cur = price_to_y(cur.close);
    set_stroke(&ctx, "rgba(15, 23, 42, 0.45)");
    ctx.set_line_width(1.0);
    set_dash(&ctx, &[4.0, 4.0]);
    ctx.begin_path();
    ctx.move_to(plot_left, y_cur);
    ctx.line_to(plot_right, y_cur);
    ctx.stroke();
    set_dash(&ctx, &[]);

    ctx.restore();

    // Right axis current price badge
    set_fill(&ctx, if cur.close >= cur.open { "#059669" } else { "#dc2626" });
    ctx.fill_rect(plot_right + 1.0, y_cur - 9.0, AXIS_RIGHT_W - 4.0, 18.0);
    set_fill(&ctx, "#ffffff");
    let _ = ctx.fill_text(&format!("{:.*}", input.price_decimals, cur.close), plot_right + 6.0, y_cur + 4.0);

    // Axis borders
    set_stroke(&ctx, "rgba(148, 163, 184, 0.45)");
    ctx.set_line_width(1.0);
    ctx.begin_path();
    ctx.move_to(plot_right, plot_top);
    ctx.line_to(plot_right, plot_bottom);
    ctx.line_to(plot_left, plot_bottom);
    ctx.stroke();

    // Time axis labels
    let label_step = (vis_count / 7).max(1);
    set_fill(&ctx, "#475569");
    let mut i = vis_start;
    while i < vis_end {
        let x = idx_to_x(i);
        if x >= plot_left + 12.0 && x <= plot_right - 48.0 {
            let full = format_mt5_time(input.candles[i].time);
            let short = if full.len() >= 16 { &full[5..16] } else { &full };
            let _ = ctx.fill_text(short, x - 24.0, plot_bottom + 16.0);
        }
        i += label_step;
    }

    // Crosshair & OHLCV HUD
    let mut hud_candle = cur;
    if let (Some(cx), Some(cy)) = (input.viewport.cursor_x, input.viewport.cursor_y) {
        if cx >= plot_left && cx <= plot_right && cy >= plot_top && cy <= plot_bottom {
            set_stroke(&ctx, "rgba(148, 163, 184, 0.45)");
            set_dash(&ctx, &[3.0, 3.0]);
            ctx.begin_path();
            ctx.move_to(cx, plot_top);
            ctx.line_to(cx, plot_bottom);
            ctx.move_to(plot_left, cy);
            ctx.line_to(plot_right, cy);
            ctx.stroke();
            set_dash(&ctx, &[]);

            let rel = ((cx - plot_left) / bar_step).floor() as isize;
            let hovered = (start_logical + rel).max(0) as usize;
            if hovered < input.candles.len() && hovered <= playhead {
                hud_candle = &input.candles[hovered];
            }

            let hover_price = max_p - ((cy - plot_top) / plot_h) * price_span;
            set_fill(&ctx, "#334155");
            ctx.fill_rect(plot_right + 1.0, cy - 9.0, AXIS_RIGHT_W - 4.0, 18.0);
            set_fill(&ctx, "#f8fafc");
            let _ = ctx.fill_text(&format!("{:.*}", input.price_decimals, hover_price), plot_right + 6.0, cy + 4.0);
        }
    }

    let hud_text = format!(
        "{}  O:{:.*}  H:{:.*}  L:{:.*}  C:{:.*}  [Bar {}/{}]",
        format_mt5_time(hud_candle.time),
        input.price_decimals, hud_candle.open,
        input.price_decimals, hud_candle.high,
        input.price_decimals, hud_candle.low,
        input.price_decimals, hud_candle.close,
        playhead + 1,
        input.candles.len()
    );
    set_fill(&ctx, "#0f172a");
    ctx.set_font("bold 11px ui-monospace, SFMono-Regular, Menlo, monospace");
    let _ = ctx.fill_text(&hud_text, plot_left + 8.0, 13.0);
}
