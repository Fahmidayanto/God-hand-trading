use std::cell::RefCell;
use std::collections::HashSet;
use std::rc::Rc;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::Arc;

use leptos::html;
use leptos::prelude::*;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsCast;

use crate::api::fetch_replay_data;
use crate::canvas_chart::{
    compute_plot_metrics, hit_test_planner_line, render_chart, ChartRenderContext, ChartViewport,
};
use crate::engine::clear_swing::{calculate_clear_swing_liquidity, remove_equal_high_low_overlaps, MAX_CLEAR_SWINGS_PER_SIDE};
use crate::engine::equal_high_low::{calculate_equal_high_low_pools, EQH_EQL_TOLERANCE_USD};
use crate::engine::fair_value_gap::{calculate_fair_value_gaps, DEFAULT_FVG_LOOKBACK, DEFAULT_FVG_MIN_GAP_ATR, MAX_FVG_PER_DIRECTION};
use crate::engine::monthly_summary::{compute_monthly_summary, entry_year_month};
use crate::engine::original_filters::get_processed_replay_trades;
use crate::engine::playback_scheduler::{
    compute_playback_frame_step, get_playback_speed_config, PlaybackFrameStepInput,
};
use crate::engine::probability_radar::{evaluate_probability_radar, ProbabilityRadarSnapshot};
use crate::engine::replay_math::process_trades_for_playhead;
use crate::engine::smc_zones::{
    calculate_daily_liquidity_levels, calculate_liquidity_pools, calculate_session_liquidity_levels,
    calculate_supply_demand_zones, calculate_weekly_liquidity_levels,
};
use crate::engine::structure_lines::compute_structure_lines_for_playhead;
use crate::engine::three_brain::ThreeBrainConfig;
use crate::types::{
    format_mt5_time, ActivePositionItem, EntryFilterParams, LayerToggles, PositionPlanner,
    ReplayCandle, ReplayData, StrategyParams, TradeStats, INITIAL_BALANCE,
};

const SPEEDS: [&str; 8] = ["1x", "2x", "3x", "5x", "10x", "50x", "100x", "1000x"];
const TIMEFRAMES: [&str; 7] = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];
const SYMBOLS: [&str; 2] = ["XAUUSD", "EURUSD"];
const YEARS: [u32; 7] = [2020, 2021, 2022, 2023, 2024, 2025, 2026];

#[component]
pub fn ReplayApp(api_base_url: String, initial_symbol: String) -> impl IntoView {
    let symbol = RwSignal::new(if initial_symbol.is_empty() {
        "XAUUSD".to_string()
    } else {
        initial_symbol
    });
    let timeframe = RwSignal::new("M15".to_string());
    let year_from = RwSignal::new(2025u32);
    let month_from = RwSignal::new(1u32);
    let year_to = RwSignal::new(2025u32);
    let month_to = RwSignal::new(2u32);
    let speed = RwSignal::new("10x".to_string());
    let is_playing = RwSignal::new(false);
    let loading = RwSignal::new(false);
    let _show_settings = RwSignal::new(false);
    let error_msg = RwSignal::new(Option::<String>::None);
    let replay_data = RwSignal::new(ReplayData::default());
    let m15_candles = RwSignal::new(Vec::<ReplayCandle>::new());
    let h1_candles = RwSignal::new(Vec::<ReplayCandle>::new());
    let h4_candles = RwSignal::new(Vec::<ReplayCandle>::new());
    let d1_candles = RwSignal::new(Vec::<ReplayCandle>::new());
    let w1_candles = RwSignal::new(Vec::<ReplayCandle>::new());
    let playhead_idx = RwSignal::new(0usize);
    let toggles = RwSignal::new(LayerToggles::default());
    let strategy = RwSignal::new(StrategyParams::default());
    let filters = RwSignal::new(EntryFilterParams::default());
    let execution_mode = RwSignal::new("original".to_string()); // "original" | "three-brain" | "liquidity"
    let tb_config = RwSignal::new(ThreeBrainConfig::default());
    let stats = RwSignal::new(TradeStats::default());
    let positions = RwSignal::new(Vec::<ActivePositionItem>::new());
    let monthly_year_filter = RwSignal::new("all".to_string());
    let monthly_perf_filter = RwSignal::new("all".to_string()); // "all" | "profit" | "loss"
    let selected_month_modal = RwSignal::new(Option::<(i64, u32, String)>::None);
    let show_radar = RwSignal::new(false);
    let show_liquidity_hud = RwSignal::new(false);
    let radar_snapshot = RwSignal::new(Option::<ProbabilityRadarSnapshot>::None);
    let planner = RwSignal::new(Option::<PositionPlanner>::None);
    let dragging_planner_line = RwSignal::new(Option::<&'static str>::None);
    let manual_closed_tickets = RwSignal::new(HashSet::<i64>::new());
    let viewport = RwSignal::new(ChartViewport::default());
    let load_gen = RwSignal::new(0u64);
    let is_dragging = RwSignal::new(false);
    let is_cut_mode = RwSignal::new(false);
    let position_tab = RwSignal::new("all".to_string()); // "all" | "active" | "closed" | "rejected"
    let drag_start_x = RwSignal::new(0.0f64);
    let drag_start_offset = RwSignal::new(0isize);

    let canvas_ref = NodeRef::<html::Canvas>::new();
    let api_base = StoredValue::new(api_base_url);

    let load_data = move || {
        let base = api_base.get_value();
        let sym = symbol.get_untracked();
        let tf = timeframe.get_untracked();
        let yf = year_from.get_untracked();
        let mf = month_from.get_untracked();
        let yt = year_to.get_untracked();
        let mt = month_to.get_untracked();

        let my_gen = load_gen.get_untracked().wrapping_add(1);
        load_gen.set(my_gen);
        is_playing.set(false);
        loading.set(true);
        error_msg.set(None);
        replay_data.set(ReplayData::default());
        m15_candles.set(Vec::new());
        h1_candles.set(Vec::new());
        h4_candles.set(Vec::new());
        d1_candles.set(Vec::new());
        w1_candles.set(Vec::new());

        // Primary timeframe fetch (renders immediately when ready)
        let base_main = base.clone();
        let sym_main = sym.clone();
        let tf_main = tf.clone();
        leptos::task::spawn_local(async move {
            match fetch_replay_data(&base_main, yf, mf, yt, mt, &tf_main, &sym_main, false).await {
                Ok(data) => {
                    if load_gen.get_untracked() != my_gen {
                        return;
                    }
                    let start_idx = data.candles.len().min(60).saturating_sub(1);
                    if tf_main == "M15" {
                        m15_candles.set(data.candles.clone());
                    } else if tf_main == "H1" {
                        h1_candles.set(data.candles.clone());
                    } else if tf_main == "H4" {
                        h4_candles.set(data.candles.clone());
                    } else if tf_main == "D1" {
                        d1_candles.set(data.candles.clone());
                    }
                    replay_data.set(data);
                    playhead_idx.set(start_idx);
                    viewport.update(|vp| vp.right_offset_bars = 6);
                }
                Err(err) => {
                    if load_gen.get_untracked() == my_gen {
                        error_msg.set(Some(err));
                    }
                }
            }
            if load_gen.get_untracked() == my_gen {
                loading.set(false);
            }
        });

        // Parallel lightweight aux fetches (candles_only=true skips structures/trades/months!)
        if tf != "M15" {
            let base_s = base.clone();
            let sym_s = sym.clone();
            leptos::task::spawn_local(async move {
                if let Ok(d) = fetch_replay_data(&base_s, yf, mf, yt, mt, "M15", &sym_s, true).await {
                    if load_gen.get_untracked() == my_gen {
                        m15_candles.set(d.candles);
                    }
                }
            });
        }

        for aux_tf in ["H1", "H4", "D1", "W1"] {
            if tf == aux_tf {
                continue;
            }
            let base_s = base.clone();
            let sym_s = sym.clone();
            leptos::task::spawn_local(async move {
                if let Ok(d) = fetch_replay_data(&base_s, yf, mf, yt, mt, aux_tf, &sym_s, true).await {
                    if load_gen.get_untracked() != my_gen {
                        return;
                    }
                    match aux_tf {
                        "H1" => h1_candles.set(d.candles),
                        "H4" => h4_candles.set(d.candles),
                        "D1" => d1_candles.set(d.candles),
                        "W1" => w1_candles.set(d.candles),
                        _ => {}
                    }
                }
            });
        }
    };

    // Initial auto-load
    Effect::new(move |_| {
        load_data();
    });

    // Zero-copy memoized Original-mode candidate generation & entry filtering
    // (d1/w1 changes NEVER trigger recompute here!)
    let processed_trades = Memo::new(move |_| {
        let f = filters.get();
        replay_data.with(|data| {
            m15_candles.with(|m15| {
                h1_candles.with(|h1| {
                    h4_candles.with(|h4| {
                        get_processed_replay_trades(data, m15, h1, h4, &f, false)
                    })
                })
            })
        })
    });

    // Zero-copy engine compute & pure-Rust Canvas2D redraw
    Effect::new(move |_| {
        let idx = playhead_idx.get();
        let layer_toggles = toggles.get();
        let strat = strategy.get();
        let mode = execution_mode.get();
        let tb_cfg = tb_config.get();
        let vp = viewport.get();
        let sym = symbol.get();
        let active_tf = timeframe.get();
        let radar_on = show_radar.get();
        let active_planner = planner.get();

        let contract_size = if sym == "EURUSD" { 100_000.0 } else { 100.0 };
        let price_decimals = if sym == "EURUSD" { 5 } else { 2 };

        let (computed_stats, computed_positions, computed_radar) = replay_data.with(|data| {
            processed_trades.with(|(executed, rejected)| {
                d1_candles.with(|d1| {
                    w1_candles.with(|w1| {
                        let (st, pos, lines, sd, fvg, pools, eq_pools, clear_sw, daily, weekly, sessions, rdr) =
                            if let Some(cur) = data.candles.get(idx) {
                                let (st, pos) = process_trades_for_playhead(
                                    executed,
                                    rejected,
                                    cur,
                                    &data.candles,
                                    &data.structures,
                                    &strat,
                                    contract_size,
                                    &mode,
                                    &tb_cfg,
                                );
                                let lns = if layer_toggles.structure_lines {
                                    compute_structure_lines_for_playhead(data, cur.time)
                                } else {
                                    Vec::new()
                                };
                                let sdz = if layer_toggles.supply_demand {
                                    calculate_supply_demand_zones(&data.candles, &data.structures, cur.time, 80)
                                } else {
                                    Vec::new()
                                };
                                let fvg_z = if layer_toggles.fvg || radar_on {
                                    calculate_fair_value_gaps(&data.candles, cur.time, &active_tf, DEFAULT_FVG_MIN_GAP_ATR, DEFAULT_FVG_LOOKBACK, MAX_FVG_PER_DIRECTION)
                                } else {
                                    Vec::new()
                                };
                                let lp = if layer_toggles.liquidity_pools {
                                    calculate_liquidity_pools(&data.candles, &data.structures, cur.time, 80)
                                } else {
                                    Vec::new()
                                };
                                let eq = if layer_toggles.equal_hl || layer_toggles.clear_swings || radar_on {
                                    calculate_equal_high_low_pools(&data.candles, &data.structures, cur.time, 80, EQH_EQL_TOLERANCE_USD)
                                } else {
                                    Vec::new()
                                };
                                let cs = if layer_toggles.clear_swings || radar_on {
                                    let raw_cs = calculate_clear_swing_liquidity(&data.candles, cur.time, &active_tf, MAX_CLEAR_SWINGS_PER_SIDE);
                                    remove_equal_high_low_overlaps(raw_cs, &eq)
                                } else {
                                    Vec::new()
                                };
                                let d_lv = if layer_toggles.pdh_pdl || radar_on {
                                    calculate_daily_liquidity_levels(cur, &data.candles, d1)
                                } else {
                                    Vec::new()
                                };
                                let w_lv = if layer_toggles.pwh_pwl || radar_on {
                                    calculate_weekly_liquidity_levels(cur, &data.candles, w1)
                                } else {
                                    Vec::new()
                                };
                                let s_lv = if layer_toggles.sessions || radar_on {
                                    calculate_session_liquidity_levels(cur, &data.candles)
                                } else {
                                    Vec::new()
                                };
                                let rdr = if radar_on {
                                    evaluate_probability_radar(&data.candles, idx, &active_tf, &data.structures, &d_lv, &w_lv, &s_lv, &eq, &cs, &fvg_z)
                                } else {
                                    None
                                };
                                let eq_vis = if layer_toggles.equal_hl { eq } else { Vec::new() };
                                let cs_vis = if layer_toggles.clear_swings { cs } else { Vec::new() };
                                let fvg_vis = if layer_toggles.fvg { fvg_z } else { Vec::new() };
                                let d_vis = if layer_toggles.pdh_pdl { d_lv } else { Vec::new() };
                                let w_vis = if layer_toggles.pwh_pwl { w_lv } else { Vec::new() };
                                let s_vis = if layer_toggles.sessions { s_lv } else { Vec::new() };
                                (st, pos, lns, sdz, fvg_vis, lp, eq_vis, cs_vis, d_vis, w_vis, s_vis, rdr)
                            } else {
                                (
                                    TradeStats::default(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    Vec::new(),
                                    None,
                                )
                            };

                        if let Some(canvas) = canvas_ref.get() {
                            render_chart(
                                &canvas,
                                &ChartRenderContext {
                                    candles: &data.candles,
                                    playhead_idx: idx,
                                    price_decimals,
                                    toggles: &layer_toggles,
                                    structure_lines: &lines,
                                    sd_zones: &sd,
                                    fvg_zones: &fvg,
                                    liq_pools: &pools,
                                    eq_pools: &eq_pools,
                                    clear_swings: &clear_sw,
                                    daily_levels: &daily,
                                    weekly_levels: &weekly,
                                    session_levels: &sessions,
                                    positions: &pos,
                                    planner: active_planner.as_ref(),
                                    contract_size,
                                    viewport: &vp,
                                },
                            );
                        }
                        (st, pos, rdr)
                    })
                })
            })
        });

        stats.set(computed_stats);
        positions.set(computed_positions);
        radar_snapshot.set(computed_radar);
    });

    // requestAnimationFrame playback loop powered by Rust playback_scheduler
    Effect::new(move |_| {
        if !is_playing.get() {
            return;
        }
        let raf_id = Arc::new(AtomicI32::new(-1));
        let last_ts = Rc::new(RefCell::new(None::<f64>));
        let acc_ms = Rc::new(RefCell::new(0.0f64));
        let last_sync = Rc::new(RefCell::new(0.0f64));
        let cb_holder: Rc<RefCell<Option<Closure<dyn FnMut(f64)>>>> = Rc::new(RefCell::new(None));

        let cb_clone = cb_holder.clone();
        let raf_clone = raf_id.clone();
        let last_ts_c = last_ts.clone();
        let acc_c = acc_ms.clone();
        let sync_c = last_sync.clone();

        *cb_holder.borrow_mut() = Some(Closure::new(move |now_ms: f64| {
            if !is_playing.get_untracked() {
                return;
            }
            let total = replay_data.with_untracked(|d| d.candles.len());
            let cur_idx = playhead_idx.get_untracked();
            let prev = last_ts_c.borrow().unwrap_or(now_ms);
            *last_ts_c.borrow_mut() = Some(now_ms);
            let delta = now_ms - prev;
            let cfg = get_playback_speed_config(&speed.get_untracked());

            let step = compute_playback_frame_step(PlaybackFrameStepInput {
                delta_ms: delta,
                accumulator_ms: *acc_c.borrow(),
                ms_per_bar: cfg.ms_per_bar,
                is_high_speed: cfg.is_high_speed,
                current_index: cur_idx,
                total_candles: total,
                now_ms,
                last_heavy_sync_ms: *sync_c.borrow(),
            });

            *acc_c.borrow_mut() = step.next_accumulator_ms;
            if step.step_count > 0 {
                let next_idx = (cur_idx + step.step_count).min(total.saturating_sub(1));
                if step.should_full_sync {
                    *sync_c.borrow_mut() = now_ms;
                }
                playhead_idx.set(next_idx);
            }
            if step.reached_end {
                is_playing.set(false);
                return;
            }

            if let Some(win) = web_sys::window() {
                if let Some(cb) = cb_clone.borrow().as_ref() {
                    if let Ok(id) = win.request_animation_frame(cb.as_ref().unchecked_ref()) {
                        raf_clone.store(id, Ordering::Relaxed);
                    }
                }
            }
        }));

        if let Some(win) = web_sys::window() {
            if let Some(cb) = cb_holder.borrow().as_ref() {
                if let Ok(id) = win.request_animation_frame(cb.as_ref().unchecked_ref()) {
                    raf_id.store(id, Ordering::Relaxed);
                }
            }
        }

        let raf_cleanup = raf_id.clone();
        on_cleanup(move || {
            let id = raf_cleanup.load(Ordering::Relaxed);
            if id >= 0 {
                if let Some(win) = web_sys::window() {
                    let _ = win.cancel_animation_frame(id);
                }
            }
        });
    });

    let toggle_layer = move |key: &'static str| {
        toggles.update(|t| match key {
            "structure" => t.structure_lines = !t.structure_lines,
            "sd" => t.supply_demand = !t.supply_demand,
            "pools" => t.liquidity_pools = !t.liquidity_pools,
            "eqhl" => t.equal_hl = !t.equal_hl,
            "clear" => t.clear_swings = !t.clear_swings,
            "fvg" => t.fvg = !t.fvg,
            "pdh" => t.pdh_pdl = !t.pdh_pdl,
            "pwh" => t.pwh_pwl = !t.pwh_pwl,
            "sessions" => t.sessions = !t.sessions,
            "ma20" => t.ma20 = !t.ma20,
            "ma50" => t.ma50 = !t.ma50,
            "trades" => t.trades_overlay = !t.trades_overlay,
            _ => {}
        });
    };

    let export_csv = move || {
        let dec = if symbol.get_untracked() == "EURUSD" { 5 } else { 2 };
        let sym = symbol.get_untracked();
        let mode = execution_mode.get_untracked();
        let manual_set = manual_closed_tickets.get_untracked();
        let mut csv = String::from(
            "ticket,type,entry_time,exit_time,lot_size,entry_price,current_or_exit_price,sl,tp,status,close_reason,expansion_count,max_favorable_pts,max_adverse_pts,Net_Profit,reject_reason\n",
        );
        positions.with_untracked(|all| {
            for p in all {
                let is_manual = manual_set.contains(&p.ticket);
                let status = if is_manual { "Closed (Manual)".to_string() } else { p.status.clone() };
                let reason = if is_manual {
                    "MANUAL_CLOSE".to_string()
                } else {
                    p.close_reason.clone().unwrap_or_default()
                };
                let rej = p.reject_reason.clone().unwrap_or_default().replace(',', ";");
                let exit_t = p.exit_time.map(format_mt5_time).unwrap_or_default();
                let sl_s = p.sl.map(|v| format!("{:.*}", dec, v)).unwrap_or_default();
                let tp_s = p.tp.map(|v| format!("{:.*}", dec, v)).unwrap_or_default();
                let net_s = if p.is_rejected { String::new() } else { format!("{:.2}", p.net_profit) };
                csv.push_str(&format!(
                    "{},{},{},{},{:.2},{:.*},{:.*},{},{},{},{},{},{},{},{},{}\n",
                    p.ticket,
                    p.trade_type,
                    format_mt5_time(p.entry_time),
                    exit_t,
                    p.lot_size,
                    dec, p.entry_price,
                    dec, p.current_price,
                    sl_s,
                    tp_s,
                    status,
                    reason.replace(',', ";"),
                    p.expansion_count,
                    p.max_favorable_points,
                    p.max_adverse_points,
                    net_s,
                    rej,
                ));
            }
        });
        let arr = js_sys::Array::new();
        arr.push(&wasm_bindgen::JsValue::from_str(&csv));
        let bag = web_sys::BlobPropertyBag::new();
        bag.set_type("text/csv;charset=utf-8;");
        if let Ok(blob) = web_sys::Blob::new_with_str_sequence_and_options(&arr, &bag) {
            if let Ok(url) = web_sys::Url::create_object_url_with_blob(&blob) {
                if let Some(doc) = web_sys::window().and_then(|w| w.document()) {
                    if let Ok(el) = doc.create_element("a") {
                        if let Ok(a) = el.dyn_into::<web_sys::HtmlAnchorElement>() {
                            a.set_href(&url);
                            a.set_download(&format!("replay_{}_{}.csv", sym, mode));
                            let _ = web_sys::HtmlElement::style(&a).set_property("display", "none");
                            if let Some(body) = doc.body() {
                                let _ = body.append_child(&a);
                                a.click();
                                let _ = body.remove_child(&a);
                            }
                        }
                    }
                }
                let _ = web_sys::Url::revoke_object_url(&url);
            }
        }
    };

    view! {
        <div class="flex flex-col min-h-screen bg-[#f4f8ff] text-slate-900 font-sans">
            // â”€â”€ Header (Exact Theme 09 Sapphire Platinum Sovereign matching replay.tsx) â”€â”€
            <div class="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3 border-b border-blue-200/80 bg-white/95 backdrop-blur-md shadow-sm">
                <div class="flex items-center gap-3 shrink-0">
                    <div class="flex items-center justify-center w-9 h-9 rounded-xl bg-sky-50 border border-blue-200/80 text-sky-700 font-bold text-sm select-none">
                        "RT"
                    </div>
                    <div>
                        <h1 class="text-base sm:text-lg font-bold text-slate-900 leading-none mb-0.5 flex items-center gap-2 whitespace-nowrap">
                            <span>"Replay Trades"</span>
                            <span class="rounded-md bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-sky-700">
                                {move || symbol.get()}
                            </span>
                            <span class="rounded-md bg-emerald-500/10 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-700">
                                "RUST/WASM"
                            </span>
                        </h1>
                        <p class="text-slate-500 text-[10px] sm:text-[11px] whitespace-nowrap">
                            "Replay historical trades & evaluate strategy"
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 justify-end">
                    <div class="inline-flex items-center gap-1 p-1 bg-sky-50/90 border border-blue-200/80 rounded-xl shadow-inner">
                        <button
                            title="Jump / Cut to Bar - klik candle di chart"
                            class=move || format!(
                                "px-2 py-1 rounded-lg font-semibold text-xs border cursor-pointer transition-all {}",
                                if is_cut_mode.get() {
                                    "bg-rose-500/20 text-rose-700 border-rose-400"
                                } else {
                                    "text-rose-600 hover:bg-rose-50 border-transparent"
                                }
                            )
                            on:click=move |_| is_cut_mode.update(|v| *v = !*v)
                        >
                            {move || if is_cut_mode.get() { "Cut..." } else { "Jump" }}
                        </button>
                        <button
                            class="px-2 py-1 rounded-lg font-semibold text-xs text-purple-700 hover:bg-purple-50 cursor-pointer disabled:opacity-35"
                            disabled=move || is_playing.get() || playhead_idx.get() == 0
                            on:click=move |_| {
                                is_playing.set(false);
                                playhead_idx.update(|i| *i = i.saturating_sub(1));
                            }
                        >
                            "Prev"
                        </button>
                        <button
                            class=move || format!(
                                "px-2.5 py-1 rounded-lg font-bold text-xs border cursor-pointer shadow-sm {}",
                                if is_playing.get() {
                                    "bg-rose-50 text-rose-700 border-rose-300"
                                } else {
                                    "bg-cyan-50 text-cyan-700 border-cyan-300"
                                }
                            )
                            on:click=move |_| is_playing.update(|p| *p = !*p)
                        >
                            {move || if is_playing.get() { "Pause" } else { "Play" }}
                        </button>
                        <button
                            class="px-2 py-1 rounded-lg font-semibold text-xs text-purple-700 hover:bg-purple-50 cursor-pointer disabled:opacity-35"
                            disabled=move || is_playing.get()
                            on:click=move |_| {
                                is_playing.set(false);
                                let max_idx = replay_data.with_untracked(|d| d.candles.len().saturating_sub(1));
                                playhead_idx.update(|i| *i = (*i + 1).min(max_idx));
                            }
                        >
                            "Next"
                        </button>
                        <button
                            class="px-2 py-1 rounded-lg font-semibold text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                            on:click=move |_| {
                                is_playing.set(false);
                                playhead_idx.set(0);
                            }
                        >
                            "Stop"
                        </button>
                    </div>

                    <select
                        class="h-8 rounded-lg border border-cyan-300 bg-cyan-50/90 px-2 text-xs font-bold text-cyan-900"
                        prop:value=move || speed.get()
                        on:change=move |ev| speed.set(event_target_value(&ev))
                    >
                        {SPEEDS.into_iter().map(|sp| view! { <option value=sp selected=move || speed.get() == sp>{sp}</option> }).collect_view()}
                    </select>

                    <div class="flex items-center gap-1.5 w-24">
                        <div class="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                                class="h-full rounded-full bg-gradient-to-r from-cyan-500 to-purple-500"
                                style=move || {
                                    let total = replay_data.with(|d| d.candles.len());
                                    let pct = if total > 0 { ((playhead_idx.get() + 1) * 100 / total).min(100) } else { 0 };
                                    format!("width: {}%", pct)
                                }
                            />
                        </div>
                        <span class="text-[11px] font-mono text-slate-600 min-w-[28px] text-right">
                            {move || {
                                let total = replay_data.with(|d| d.candles.len());
                                let pct = if total > 0 { ((playhead_idx.get() + 1) * 100 / total).min(100) } else { 0 };
                                format!("{}%", pct)
                            }}
                        </span>
                    </div>

                    <div class="w-[1px] h-5 bg-blue-200 mx-0.5" />

                    <select class="h-8 rounded-lg border border-blue-200 bg-blue-50/90 px-2 text-xs font-bold text-blue-900" prop:value=move || symbol.get() on:change=move |ev| symbol.set(event_target_value(&ev))>
                        {SYMBOLS.into_iter().map(|s| view! { <option value=s>{s}</option> }).collect_view()}
                    </select>
                    <select class="h-8 rounded-lg border border-blue-200 bg-blue-50/90 px-2 text-xs font-bold text-blue-900" prop:value=move || timeframe.get() on:change=move |ev| timeframe.set(event_target_value(&ev))>
                        {TIMEFRAMES.into_iter().map(|tf| view! { <option value=tf selected=move || timeframe.get() == tf>{tf}</option> }).collect_view()}
                    </select>
                    <select class="h-8 rounded-lg border border-blue-200 bg-blue-50/90 px-1.5 text-xs font-semibold text-blue-900" prop:value=move || year_from.get().to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse() { year_from.set(v); } }>
                        {YEARS.into_iter().map(|y| view! { <option value=y.to_string()>{y}</option> }).collect_view()}
                    </select>
                    <select class="h-8 rounded-lg border border-purple-200 bg-purple-50/90 px-1.5 text-xs font-semibold text-purple-900" prop:value=move || month_from.get().to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse() { month_from.set(v); } }>
                        {(1..=12u32).map(|m| view! { <option value=m.to_string()>{format!("M{:02}", m)}</option> }).collect_view()}
                    </select>
                    <span class="text-xs text-slate-400">"->"</span>
                    <select class="h-8 rounded-lg border border-blue-200 bg-blue-50/90 px-1.5 text-xs font-semibold text-blue-900" prop:value=move || year_to.get().to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse() { year_to.set(v); } }>
                        {YEARS.into_iter().map(|y| view! { <option value=y.to_string()>{y}</option> }).collect_view()}
                    </select>
                    <select class="h-8 rounded-lg border border-purple-200 bg-purple-50/90 px-1.5 text-xs font-semibold text-purple-900" prop:value=move || month_to.get().to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse() { month_to.set(v); } }>
                        {(1..=12u32).map(|m| view! { <option value=m.to_string()>{format!("M{:02}", m)}</option> }).collect_view()}
                    </select>
                    <button
                        class="inline-flex h-8 px-3 items-center justify-center rounded-lg text-xs font-bold cursor-pointer bg-sky-600 hover:bg-sky-700 text-white shadow-sm disabled:opacity-50"
                        disabled=move || loading.get()
                        on:click=move |_| load_data()
                    >
                        {move || if loading.get() { "Loading..." } else { "Load" }}
                    </button>
                </div>
            </div>

            // â”€â”€ Scrollable Body â”€â”€
            <div class="px-4 sm:px-6 py-4 flex flex-col gap-5 max-w-[1920px] w-full mx-auto">
                // â”€â”€ Theme 09 Sapphire Platinum Sovereign 4 KPI Cards â”€â”€
                <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {move || {
                        let s = stats.get();
                        let total_candles = replay_data.with(|d| d.candles.len());
                        let cur_idx = playhead_idx.get();
                        let pct = if total_candles > 0 { ((cur_idx + 1) * 100 / total_candles).min(100) } else { 0 };
                        let cur_time = replay_data.with(|d| d.candles.get(cur_idx).map(|c| format_mt5_time(c.time)).unwrap_or_else(|| "Awaiting dataset".to_string()));
                        let equity = INITIAL_BALANCE + s.running_net_profit;
                        let ret_pct = (s.running_net_profit / INITIAL_BALANCE) * 100.0;
                        let closed = s.wins + s.losses;
                        let win_rate = if closed > 0 { (s.wins as f64 / closed as f64) * 100.0 } else { 0.0 };
                        let wl_ratio = if s.losses > 0 { s.wins as f64 / s.losses as f64 } else { s.wins as f64 };
                        view! {
                            <div class="flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.10)]">
                                <div class="flex items-center justify-between">
                                    <span class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">"Total Net Profit"</span>
                                    <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700">"ALL TIME"</span>
                                </div>
                                <div class=format!("text-2xl sm:text-[28px] font-black tracking-tight {}", if s.running_net_profit >= 0.0 { "text-slate-900" } else { "text-rose-600" })>
                                    {if s.running_net_profit >= 0.0 { format!("+${:.2}", s.running_net_profit) } else { format!("-${:.2}", s.running_net_profit.abs()) }}
                                </div>
                                <div class="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                                    <span class=format!("font-bold {}", if ret_pct >= 0.0 { "text-emerald-600" } else { "text-rose-600" })>{format!("{:+.1}%", ret_pct)}</span>
                                    <span>{format!("dari deposit awal ${:.2}", INITIAL_BALANCE)}</span>
                                </div>
                            </div>

                            <div class="flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.10)]">
                                <div class="flex items-center justify-between">
                                    <span class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">"Win Rate"</span>
                                    <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700">{format!("{} TRADES", s.total)}</span>
                                </div>
                                <div class="text-2xl sm:text-[28px] font-black tracking-tight text-slate-900">{format!("{:.1}%", win_rate)}</div>
                                <div class="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                                    <span class="text-emerald-600 font-bold">{format!("{} Win", s.wins)}</span>
                                    <span>"•"</span>
                                    <span class="text-rose-600 font-bold">{format!("{} Loss", s.losses)}</span>
                                    <span>"•"</span>
                                    <span>{format!("Ratio {:.2}x", wl_ratio)}</span>
                                </div>
                            </div>

                            <div class="flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.10)]">
                                <div class="flex items-center justify-between">
                                    <span class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">"Playback"</span>
                                    <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700">{format!("{} TF", timeframe.get())}</span>
                                </div>
                                <div class="text-2xl sm:text-[28px] font-black tracking-tight text-slate-900 flex items-baseline gap-1.5">
                                    <span>{if total_candles == 0 { "0".to_string() } else { (cur_idx + 1).to_string() }}</span>
                                    <span class="text-sm font-semibold text-slate-400">{format!("/ {}", total_candles)}</span>
                                    <span class="text-xs font-bold text-sky-600 ml-auto">{format!("({}%)", pct)}</span>
                                </div>
                                <div class="text-xs text-slate-500 font-medium truncate">
                                    <span>"Candle: "</span>
                                    <strong class="text-slate-700 font-semibold">{format!("{} UTC", cur_time)}</strong>
                                </div>
                            </div>

                            <div class="flex flex-col justify-between gap-2 p-4 sm:p-5 rounded-[22px] border border-blue-200/80 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/60 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.10)]">
                                <div class="flex items-center justify-between">
                                    <span class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">"Account Value"</span>
                                    <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-blue-200/80 text-slate-700">"REALTIME"</span>
                                </div>
                                <div class=format!("text-2xl sm:text-[28px] font-black tracking-tight {}", if equity >= INITIAL_BALANCE { "text-slate-900" } else { "text-rose-600" })>
                                    {format!("${:.2}", equity)}
                                </div>
                                <div class="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                                    <span>{format!("Modal: ${:.2}", INITIAL_BALANCE)}</span>
                                    <span>"•"</span>
                                    <span class=format!("font-semibold {}", if s.running_net_profit >= 0.0 { "text-emerald-600" } else { "text-rose-600" })>{format!("Rejected: {}", s.rejected)}</span>
                                </div>
                            </div>
                        }
                    }}
                </section>

                {move || error_msg.get().map(|err| view! {
                    <div class="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{err}</div>
                })}

                // â”€â”€ Chart Layer Bar + Radar HUD + Position Planner triggers â”€â”€
                <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200/80 bg-white/95 px-3 py-2 shadow-sm">
                    <div class="flex flex-wrap items-center gap-1.5">
                        {[
                            ("structure", "Structure"), ("sd", "S&D Zones"), ("pools", "BSL/SSL"),
                            ("eqhl", "EQH/EQL"), ("clear", "Clear Swings"), ("fvg", "FVG"),
                            ("pdh", "PDH/PDL"), ("pwh", "PWH/PWL"), ("sessions", "Sessions"),
                            ("ma20", "MA20"), ("ma50", "MA50"), ("trades", "Trades"),
                        ].into_iter().map(|(key, label)| {
                            let active = move || {
                                let t = toggles.get();
                                match key {
                                    "structure" => t.structure_lines, "sd" => t.supply_demand,
                                    "pools" => t.liquidity_pools, "eqhl" => t.equal_hl,
                                    "clear" => t.clear_swings, "fvg" => t.fvg,
                                    "pdh" => t.pdh_pdl, "pwh" => t.pwh_pwl,
                                    "sessions" => t.sessions, "ma20" => t.ma20,
                                    "ma50" => t.ma50, "trades" => t.trades_overlay,
                                    _ => false,
                                }
                            };
                            view! {
                                <button
                                    class=move || format!(
                                        "rounded-lg px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition-all {}",
                                        if active() { "bg-sky-50 border-sky-400/70 text-sky-800 shadow-sm" } else { "bg-white border-slate-200 text-slate-500 hover:bg-slate-50" }
                                    )
                                    on:click=move |_| toggle_layer(key)
                                >
                                    {label}
                                </button>
                            }
                        }).collect_view()}
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button
                            class=move || format!("rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer {}", if show_radar.get() { "bg-cyan-50 border-cyan-400 text-cyan-800" } else { "bg-white border-slate-200 text-slate-600" })
                            on:click=move |_| show_radar.update(|v| *v = !*v)
                        >
                            "Radar HUD"
                        </button>
                        {move || if execution_mode.get() == "liquidity" {
                            view! {
                                <button
                                    class=move || format!("rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer {}", if show_liquidity_hud.get() { "bg-teal-50 border-teal-400 text-teal-800" } else { "bg-white border-teal-200 text-teal-700" })
                                    on:click=move |_| show_liquidity_hud.update(|v| *v = !*v)
                                >
                                    "Liquidity HUD"
                                </button>
                            }.into_any()
                        } else { ().into_any() }}
                        <button
                            class="rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700 cursor-pointer"
                            on:click=move |_| {
                                let idx = playhead_idx.get_untracked();
                                let entry = replay_data.with_untracked(|d| d.candles.get(idx).map(|c| c.close).unwrap_or(2000.0));
                                let dist = if symbol.get_untracked() == "EURUSD" { 0.0020 } else { 10.0 };
                                planner.set(Some(PositionPlanner { is_long: true, entry_price: entry, sl_price: entry - dist, tp_price: entry + dist * 2.0, lot_size: 0.05, start_idx: idx, duration_bars: 24 }));
                            }
                        >
                            "+ Long"
                        </button>
                        <button
                            class="rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 cursor-pointer"
                            on:click=move |_| {
                                let idx = playhead_idx.get_untracked();
                                let entry = replay_data.with_untracked(|d| d.candles.get(idx).map(|c| c.close).unwrap_or(2000.0));
                                let dist = if symbol.get_untracked() == "EURUSD" { 0.0020 } else { 10.0 };
                                planner.set(Some(PositionPlanner { is_long: false, entry_price: entry, sl_price: entry + dist, tp_price: entry - dist * 2.0, lot_size: 0.05, start_idx: idx, duration_bars: 24 }));
                            }
                        >
                            "+ Short"
                        </button>
                    </div>
                </div>

                // â”€â”€ Light Theme Pure-Rust Canvas2D Chart â”€â”€
                <div class="relative rounded-2xl border border-blue-200/80 bg-white shadow-[0_12px_30px_-12px_rgba(37,99,235,0.12)] overflow-hidden">
                    {move || if show_radar.get() {
                        let dec = if symbol.get() == "EURUSD" { 5 } else { 2 };
                        radar_snapshot.get().map(|r| {
                            let bias_cls = if r.bias.direction == "BULLISH" { "text-emerald-700" } else if r.bias.direction == "BEARISH" { "text-rose-700" } else { "text-slate-700" };
                            view! {
                                <div class="absolute top-8 right-24 z-20 w-72 rounded-xl border border-cyan-200 bg-white/95 backdrop-blur-md p-3 shadow-xl text-[11px] font-mono">
                                    <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 mb-1.5">
                                        <span class="font-sans font-bold text-cyan-800 uppercase tracking-wider text-[10px]">"Target Radar HUD"</span>
                                        <div class="flex items-center gap-1.5">
                                            <span class=format!("font-bold {}", bias_cls)>{format!("{} ({:+})", r.bias.direction, r.bias.score)}</span>
                                            <button
                                                type="button"
                                                aria-label="Close Target Radar HUD"
                                                class="text-slate-400 hover:text-slate-700 font-sans font-bold cursor-pointer px-1"
                                                on:click=move |_| show_radar.set(false)
                                            >"x"</button>
                                        </div>
                                    </div>
                                    <div class="text-[10px] text-slate-500 mb-2">{format!("Bull {}% / Bear {}% | ATR {:.*}", r.bias.bullish_share, r.bias.bearish_share, dec, r.atr)}</div>
                                    <div class="font-sans font-bold text-emerald-700 text-[10px] uppercase">"UP Magnets"</div>
                                    {r.up_targets.into_iter().map(|t| view! {
                                        <div class="flex justify-between"><span>{format!("{} {:.*}", t.source, dec, t.price)}</span><span class="text-emerald-700 font-bold">{format!("{}% ({:.1}ATR)", t.target_probability, t.distance_atr)}</span></div>
                                    }).collect_view()}
                                    <div class="font-sans font-bold text-rose-700 text-[10px] uppercase mt-1.5">"DOWN Magnets"</div>
                                    {r.down_targets.into_iter().map(|t| view! {
                                        <div class="flex justify-between"><span>{format!("{} {:.*}", t.source, dec, t.price)}</span><span class="text-rose-700 font-bold">{format!("{}% ({:.1}ATR)", t.target_probability, t.distance_atr)}</span></div>
                                    }).collect_view()}
                                </div>
                            }
                        }).into_any()
                    } else { ().into_any() }}

                    {move || if execution_mode.get() == "liquidity" && show_liquidity_hud.get() {
                        let dec = if symbol.get() == "EURUSD" { 5 } else { 2 };
                        let manual_set = manual_closed_tickets.get();
                        let open_pos: Vec<_> = positions.with(|all| {
                            all.iter()
                                .filter(|p| !p.is_closed && !p.is_rejected && !manual_set.contains(&p.ticket))
                                .cloned()
                                .collect()
                        });
                        let snap = radar_snapshot.get();
                        view! {
                            <div class="absolute bottom-10 right-24 z-20 w-80 rounded-xl border border-teal-300 bg-white/95 backdrop-blur-md p-3 shadow-xl text-[11px] font-mono">
                                <div class="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2">
                                    <span class="font-sans font-bold text-teal-800 uppercase tracking-wider text-[10px]">"Liquidity Engine HUD"</span>
                                    <button class="text-slate-400 hover:text-slate-700 font-sans font-bold cursor-pointer px-1" on:click=move |_| show_liquidity_hud.set(false)>"x"</button>
                                </div>
                                <div class="text-[10px] font-sans font-bold text-slate-500 uppercase mb-1">"Target Ladder (Observational)"</div>
                                {match snap {
                                    Some(r) => {
                                        let mut ladder: Vec<(String, f64, i32, f64, &'static str)> = Vec::new();
                                        for t in r.up_targets.iter().take(3) {
                                            ladder.push((t.source.clone(), t.price, t.target_probability, t.distance_atr, "UP"));
                                        }
                                        for t in r.down_targets.iter().take(3) {
                                            ladder.push((t.source.clone(), t.price, t.target_probability, t.distance_atr, "DOWN"));
                                        }
                                        ladder.sort_by(|a, b| a.3.partial_cmp(&b.3).unwrap_or(std::cmp::Ordering::Equal));
                                        view! {
                                            <div class="flex flex-col gap-1 max-h-36 overflow-y-auto mb-2">
                                                {ladder.into_iter().enumerate().map(|(i, (src, price, prob, dist, dir))| {
                                                    let cls = if dir == "UP" { "text-emerald-700" } else { "text-rose-700" };
                                                    view! {
                                                        <div class="flex items-center justify-between rounded bg-slate-50 px-2 py-1 border border-slate-100">
                                                            <span class="truncate text-slate-700">{format!("TP{} {} ({})", i + 1, src, dir)}</span>
                                                            <span class=format!("font-bold shrink-0 {}", cls)>{format!("{:.*} | {}% ({:.1}ATR)", dec, price, prob, dist)}</span>
                                                        </div>
                                                    }
                                                }).collect_view()}
                                            </div>
                                        }.into_any()
                                    }
                                    None => view! { <div class="text-slate-400 italic mb-2">"Load data & aktifkan bar untuk melihat target."</div> }.into_any(),
                                }}
                                <div class="text-[10px] font-sans font-bold text-slate-500 uppercase mb-1">{format!("Open Positions ({})", open_pos.len())}</div>
                                {if open_pos.is_empty() {
                                    view! { <div class="text-slate-400 italic text-[10px]">"Tidak ada posisi aktif."</div> }.into_any()
                                } else {
                                    view! {
                                        <div class="flex flex-col gap-1 max-h-28 overflow-y-auto">
                                            {open_pos.into_iter().map(|p| {
                                                let tkt = p.ticket;
                                                let cls = if p.net_profit >= 0.0 { "text-emerald-700" } else { "text-rose-700" };
                                                view! {
                                                    <div class="flex items-center justify-between gap-2 rounded border border-teal-100 bg-teal-50/40 px-2 py-1">
                                                        <span class="text-slate-700">{format!("#{} {} ", tkt, p.trade_type)}<strong class=cls>{format!("{:+.2}", p.net_profit)}</strong></span>
                                                        <button
                                                            class="rounded bg-rose-600 hover:bg-rose-700 text-white px-2 py-0.5 text-[10px] font-sans font-bold cursor-pointer"
                                                            on:click=move |_| {
                                                                manual_closed_tickets.update(|s| { s.insert(tkt); });
                                                            }
                                                        >
                                                            "Manual Close"
                                                        </button>
                                                    </div>
                                                }
                                            }).collect_view()}
                                        </div>
                                    }.into_any()
                                }}
                            </div>
                        }.into_any()
                    } else { ().into_any() }}

                    <canvas
                        node_ref=canvas_ref
                        class=move || format!(
                            "block w-full h-[640px] select-none {}",
                            if is_cut_mode.get() { "cursor-col-resize" }
                            else if dragging_planner_line.get().is_some() { "cursor-ns-resize" }
                            else { "cursor-crosshair" }
                        )
                        on:mousedown=move |ev| {
                            if is_cut_mode.get_untracked() {
                                if let Some(canvas) = canvas_ref.get() {
                                    let rect = canvas.get_bounding_client_rect();
                                    let cx = (ev.client_x() as f64) - rect.left();
                                    let vp = viewport.get_untracked();
                                    let plot_w = (rect.width() - 80.0).max(100.0);
                                    let vis_count = vp.visible_bars.clamp(20, 600);
                                    let bar_step = plot_w / (vis_count as f64);
                                    let playhead = playhead_idx.get_untracked();
                                    let end_logical = (playhead as isize + 1 + vp.right_offset_bars).max(1);
                                    let start_logical = end_logical - (vis_count as isize);
                                    let rel = ((cx - 8.0) / bar_step).floor() as isize;
                                    let clicked = (start_logical + rel).max(0) as usize;
                                    let max_idx = replay_data.with_untracked(|d| d.candles.len().saturating_sub(1));
                                    playhead_idx.set(clicked.min(max_idx));
                                    is_cut_mode.set(false);
                                    is_playing.set(false);
                                }
                                return;
                            }
                            if let (Some(canvas), Some(pl)) = (canvas_ref.get(), planner.get_untracked()) {
                                let rect = canvas.get_bounding_client_rect();
                                let cx = (ev.client_x() as f64) - rect.left();
                                let cy = (ev.client_y() as f64) - rect.top();
                                let hit = replay_data.with_untracked(|d| {
                                    positions.with_untracked(|pos| {
                                        let vp = viewport.get_untracked();
                                        let tg = toggles.get_untracked();
                                        compute_plot_metrics(rect.width(), rect.height(), &d.candles, playhead_idx.get_untracked(), &vp, &tg, pos, Some(&pl))
                                            .and_then(|m| hit_test_planner_line(&m, d.candles.len(), &pl, cx, cy))
                                    })
                                });
                                if let Some(line_key) = hit {
                                    dragging_planner_line.set(Some(line_key));
                                    return;
                                }
                            }
                            is_dragging.set(true);
                            drag_start_x.set(ev.client_x() as f64);
                            drag_start_offset.set(viewport.get_untracked().right_offset_bars);
                        }
                        on:mouseup=move |_| { is_dragging.set(false); dragging_planner_line.set(None); }
                        on:mouseleave=move |_| { is_dragging.set(false); dragging_planner_line.set(None); viewport.update(|vp| { vp.cursor_x = None; vp.cursor_y = None; }); }
                        on:mousemove=move |ev| {
                            if let Some(canvas) = canvas_ref.get() {
                                let rect = canvas.get_bounding_client_rect();
                                let cx = (ev.client_x() as f64) - rect.left();
                                let cy = (ev.client_y() as f64) - rect.top();
                                if let Some(line_key) = dragging_planner_line.get_untracked() {
                                    let dec = if symbol.get_untracked() == "EURUSD" { 5 } else { 2 };
                                    let scale = 10f64.powi(dec);
                                    let new_price = replay_data.with_untracked(|d| {
                                        positions.with_untracked(|pos| {
                                            let vp = viewport.get_untracked();
                                            let tg = toggles.get_untracked();
                                            let pl = planner.get_untracked();
                                            compute_plot_metrics(rect.width(), rect.height(), &d.candles, playhead_idx.get_untracked(), &vp, &tg, pos, pl.as_ref())
                                                .map(|m| (m.y_to_price(cy) * scale).round() / scale)
                                        })
                                    });
                                    if let Some(np) = new_price {
                                        planner.update(|p| {
                                            if let Some(x) = p {
                                                match line_key {
                                                    "entry" => x.entry_price = np,
                                                    "sl" => x.sl_price = np,
                                                    "tp" => x.tp_price = np,
                                                    _ => {}
                                                }
                                            }
                                        });
                                    }
                                    viewport.update(|vp| { vp.cursor_x = Some(cx); vp.cursor_y = Some(cy); });
                                    return;
                                }
                                if is_dragging.get_untracked() {
                                    let dx = (ev.client_x() as f64) - drag_start_x.get_untracked();
                                    let bar_px = (rect.width() / (viewport.get_untracked().visible_bars.max(20) as f64)).max(2.0);
                                    let delta_bars = (dx / bar_px).round() as isize;
                                    let base = drag_start_offset.get_untracked();
                                    viewport.update(|vp| { vp.right_offset_bars = (base - delta_bars).clamp(-5000, 100); vp.cursor_x = Some(cx); vp.cursor_y = Some(cy); });
                                } else {
                                    viewport.update(|vp| { vp.cursor_x = Some(cx); vp.cursor_y = Some(cy); });
                                }
                            }
                        }
                        on:wheel=move |ev| {
                            ev.prevent_default();
                            let delta = if ev.delta_y() > 0.0 { 12isize } else { -12isize };
                            viewport.update(|vp| { vp.visible_bars = (vp.visible_bars as isize + delta).clamp(20, 600) as usize; });
                        }
                    />
                </div>

                {move || planner.get().map(|pl| {
                    let cs = if symbol.get() == "EURUSD" { 100_000.0 } else { 100.0 };
                    let dec = if symbol.get() == "EURUSD" { 5 } else { 2 };
                    let step = if symbol.get() == "EURUSD" { "0.0001" } else { "0.5" };
                    view! {
                        <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200/80 bg-white px-4 py-2.5 text-xs font-mono shadow-sm">
                            <div class="flex flex-wrap items-center gap-3">
                                <span class=format!("font-bold {}", if pl.is_long { "text-emerald-700" } else { "text-rose-700" })>{if pl.is_long { "PLANNER LONG" } else { "PLANNER SHORT" }}</span>
                                <label class="flex items-center gap-1"><span class="text-slate-500">"Entry:"</span><input type="number" step=step class="w-20 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5" prop:value=format!("{:.*}", dec, pl.entry_price) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { planner.update(|p| if let Some(x) = p { x.entry_price = v; }); } } /></label>
                                <label class="flex items-center gap-1"><span class="text-rose-600">"SL:"</span><input type="number" step=step class="w-20 rounded border border-rose-300 bg-rose-50/40 px-1.5 py-0.5" prop:value=format!("{:.*}", dec, pl.sl_price) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { planner.update(|p| if let Some(x) = p { x.sl_price = v; }); } } /></label>
                                <label class="flex items-center gap-1"><span class="text-emerald-600">"TP:"</span><input type="number" step=step class="w-20 rounded border border-emerald-300 bg-emerald-50/40 px-1.5 py-0.5" prop:value=format!("{:.*}", dec, pl.tp_price) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { planner.update(|p| if let Some(x) = p { x.tp_price = v; }); } } /></label>
                                <label class="flex items-center gap-1"><span class="text-slate-500">"Lot:"</span><input type="number" step="0.01" min="0.01" class="w-16 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5" prop:value=format!("{:.2}", pl.lot_size) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { planner.update(|p| if let Some(x) = p { x.lot_size = v.max(0.01); }); } } /></label>
                            </div>
                            <div class="flex items-center gap-3">
                                <span class="text-sky-700 font-bold">{format!("R:R 1:{:.2}", pl.risk_reward_ratio())}</span>
                                <span class="text-rose-600 font-semibold">{format!("Risk: {:.2} USD", pl.risk_usd(cs))}</span>
                                <span class="text-emerald-600 font-semibold">{format!("Reward: {:.2} USD", pl.reward_usd(cs))}</span>
                                <button class="rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 px-2.5 py-0.5 cursor-pointer" on:click=move |_| planner.set(None)>"Clear"</button>
                            </div>
                        </div>
                    }
                })}

                <div class="flex items-center gap-3 rounded-2xl border border-blue-200/80 bg-white px-4 py-2 shadow-sm">
                    <span class="text-[11px] font-mono text-slate-600">{move || replay_data.with(|d| d.candles.get(playhead_idx.get()).map(|c| format_mt5_time(c.time)).unwrap_or_else(|| "-".to_string()))}</span>
                    <input type="range" class="flex-1 accent-sky-600" min="0" max=move || replay_data.with(|d| d.candles.len().saturating_sub(1).to_string()) prop:value=move || playhead_idx.get().to_string() on:input=move |ev| { is_playing.set(false); if let Ok(v) = event_target_value(&ev).parse::<usize>() { playhead_idx.set(v); } } />
                    <span class="text-[11px] font-mono text-slate-600">{move || format!("{} / {}", playhead_idx.get() + 1, replay_data.with(|d| d.candles.len()))}</span>
                </div>

                // â”€â”€ Active & Closed Positions Panel â”€â”€
                <div class="rounded-[22px] border border-blue-200/80 bg-white p-4 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] flex flex-col gap-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h2 class="text-base font-bold text-slate-900">"Active & Closed Positions"</h2>
                        <div class="flex flex-wrap items-center gap-2">
                            <button
                                class="rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700 cursor-pointer disabled:opacity-40"
                                disabled=move || positions.with(|all| all.is_empty())
                                on:click=move |_| export_csv()
                            >
                                {move || format!("Export CSV ({})", positions.with(|all| all.len()))}
                            </button>
                            <div class="flex bg-sky-100/70 p-1 rounded-lg border border-sky-200/80 gap-1 text-xs">
                                {[("all", "All"), ("active", "Active"), ("closed", "Closed"), ("rejected", "Rejected"), ("llm", "LLM / Setup")].into_iter().map(|(key, label)| view! {
                                    <button class=move || format!("px-2.5 py-1 rounded-md font-bold cursor-pointer {}", if position_tab.get() == key { "bg-sky-600 text-white shadow-sm" } else { "text-slate-600 hover:bg-white/80" }) on:click=move |_| position_tab.set(key.to_string())>{label}</button>
                                }).collect_view()}
                            </div>
                        </div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left text-xs font-mono">
                            <thead class="bg-sky-50/70 border-b border-blue-200/70 text-slate-500 uppercase text-[10px]">
                                {move || if position_tab.get() == "llm" {
                                    view! {
                                        <tr><th class="px-3 py-2">"Ticket"</th><th class="px-3 py-2">"Type"</th><th class="px-3 py-2">"Entry Time"</th><th class="px-3 py-2">"BE"</th><th class="px-3 py-2">"Exp"</th><th class="px-3 py-2">"MFE pts"</th><th class="px-3 py-2">"MAE pts"</th><th class="px-3 py-2">"Close Reason / Setup"</th><th class="px-3 py-2 text-right">"Net_Profit"</th></tr>
                                    }.into_any()
                                } else {
                                    view! {
                                        <tr><th class="px-3 py-2">"Ticket"</th><th class="px-3 py-2">"Type"</th><th class="px-3 py-2">"Entry Time"</th><th class="px-3 py-2">"Lot"</th><th class="px-3 py-2">"Entry"</th><th class="px-3 py-2">"SL"</th><th class="px-3 py-2">"TP"</th><th class="px-3 py-2">"Status / Reason"</th><th class="px-3 py-2 text-right">"Net_Profit"</th></tr>
                                    }.into_any()
                                }}
                            </thead>
                            <tbody>
                                {move || {
                                    let dec = if symbol.get() == "EURUSD" { 5 } else { 2 };
                                    let tab = position_tab.get();
                                    let manual_set = manual_closed_tickets.get();
                                    let list: Vec<_> = positions.with(|all| all.iter().filter(|p| {
                                        let is_man = manual_set.contains(&p.ticket);
                                        match tab.as_str() {
                                            "active" => !p.is_closed && !p.is_rejected && !is_man,
                                            "closed" => p.is_closed || is_man,
                                            "rejected" => p.is_rejected,
                                            "llm" => !p.is_rejected,
                                            _ => true,
                                        }
                                    }).take(120).cloned().collect());
                                    if list.is_empty() {
                                        view! { <tr><td colspan="9" class="px-3 py-6 text-center text-slate-400 italic">"No trades matching current filter."</td></tr> }.into_any()
                                    } else if tab == "llm" {
                                        list.into_iter().map(|p| {
                                            let is_man = manual_set.contains(&p.ticket);
                                            let cls = if p.net_profit > 0.0 { "text-emerald-600" } else if p.net_profit < 0.0 { "text-rose-600" } else { "text-slate-600" };
                                            let reason = if is_man { "MANUAL_CLOSE".to_string() } else { p.close_reason.unwrap_or_else(|| p.status.clone()) };
                                            view! {
                                                <tr class="border-b border-slate-100 hover:bg-sky-50/50">
                                                    <td class="px-3 py-2">{p.ticket}</td>
                                                    <td class="px-3 py-2 font-bold">{p.trade_type}</td>
                                                    <td class="px-3 py-2">{format_mt5_time(p.entry_time)}</td>
                                                    <td class="px-3 py-2">{if p.is_be_active { "YES" } else { "-" }}</td>
                                                    <td class="px-3 py-2">{format!("x{}", p.expansion_count)}</td>
                                                    <td class="px-3 py-2 text-emerald-600">{p.max_favorable_points}</td>
                                                    <td class="px-3 py-2 text-rose-600">{p.max_adverse_points}</td>
                                                    <td class="px-3 py-2">{reason}</td>
                                                    <td class=format!("px-3 py-2 text-right font-bold {}", cls)>{format!("{:+.2}", p.net_profit)}</td>
                                                </tr>
                                            }
                                        }).collect_view().into_any()
                                    } else {
                                        list.into_iter().map(|p| {
                                            let is_man = manual_set.contains(&p.ticket);
                                            let cls = if p.is_rejected { "text-amber-600" } else if p.net_profit > 0.0 { "text-emerald-600" } else if p.net_profit < 0.0 { "text-rose-600" } else { "text-slate-600" };
                                            let status_label = if let Some(ref reason) = p.reject_reason { format!("Rejected ({})", reason) } else if is_man { "Closed (Manual)".to_string() } else if p.expansion_count > 0 { format!("{} [x{}]", p.status, p.expansion_count) } else { p.status };
                                            view! {
                                                <tr class="border-b border-slate-100 hover:bg-sky-50/50">
                                                    <td class="px-3 py-2">{p.ticket}</td><td class="px-3 py-2 font-bold">{p.trade_type}</td>
                                                    <td class="px-3 py-2">{format_mt5_time(p.entry_time)}</td><td class="px-3 py-2">{format!("{:.2}", p.lot_size)}</td>
                                                    <td class="px-3 py-2">{format!("{:.*}", dec, p.entry_price)}</td><td class="px-3 py-2">{p.sl.map(|v| format!("{:.*}", dec, v)).unwrap_or_else(|| "-".into())}</td>
                                                    <td class="px-3 py-2">{p.tp.map(|v| format!("{:.*}", dec, v)).unwrap_or_else(|| "-".into())}</td><td class="px-3 py-2">{status_label}</td>
                                                    <td class=format!("px-3 py-2 text-right font-bold {}", cls)>{if p.is_rejected { "-".to_string() } else { format!("{:+.2}", p.net_profit) }}</td>
                                                </tr>
                                            }
                                        }).collect_view().into_any()
                                    }
                                }}
                            </tbody>
                        </table>
                    </div>
                </div>

                // â”€â”€ Strategy Settings Panel (Always visible) â”€â”€
                <div class="rounded-[22px] border border-blue-200/80 bg-white p-5 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] flex flex-col gap-4">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <h2 class="text-lg font-bold text-slate-900">"Strategy & Execution Engine Settings"</h2>
                        <div class="flex bg-slate-100 p-1 rounded-xl border border-slate-200 gap-1" role="radiogroup">
                            {[
                                ("original", "Parameter Asli", "Original Engine", "bg-slate-900 text-white"),
                                ("three-brain", "Three-Brain", "Execution Engine", "bg-violet-700 text-white"),
                                ("liquidity", "Engine Liquidity", "Target Probability", "bg-cyan-700 text-white"),
                            ].into_iter().map(|(m, title, sub, active_cls)| view! {
                                <button
                                    class=move || format!("px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all text-left {}", if execution_mode.get() == m { active_cls } else { "text-slate-600 hover:bg-white" })
                                    on:click=move |_| {
                                        execution_mode.set(m.to_string());
                                        if m == "liquidity" {
                                            toggles.update(|t| { t.fvg = true; t.equal_hl = true; t.clear_swings = true; t.pdh_pdl = true; t.sessions = true; });
                                            show_liquidity_hud.set(true);
                                        }
                                    }
                                >
                                    <span class="block">{title}</span><span class="block text-[9px] font-medium opacity-80">{sub}</span>
                                </button>
                            }).collect_view()}
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div class="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3 flex flex-col gap-2">
                            <div class="text-[11px] font-bold uppercase tracking-wider text-sky-800">"Entry Filters"</div>
                            <div class="flex flex-wrap gap-3 text-slate-700">
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().entry_choch on:change=move |_| filters.update(|f| f.entry_choch = !f.entry_choch) /><span>"CHoCH"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().entry_bos on:change=move |_| filters.update(|f| f.entry_bos = !f.entry_bos) /><span>"BOS 1"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().entry_bos_cycle_2_plus on:change=move |_| filters.update(|f| f.entry_bos_cycle_2_plus = !f.entry_bos_cycle_2_plus) /><span>"BOS 2+"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().h1_ema200_filter on:change=move |_| filters.update(|f| f.h1_ema200_filter = !f.h1_ema200_filter) /><span>"H1 EMA200"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().h4_ema_filter on:change=move |_| filters.update(|f| f.h4_ema_filter = !f.h4_ema_filter) /><span>"H4 EMA"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().ema_slope_filter on:change=move |_| filters.update(|f| f.ema_slope_filter = !f.ema_slope_filter) /><span>"EMA Slope"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().body_ratio_filter on:change=move |_| filters.update(|f| f.body_ratio_filter = !f.body_ratio_filter) /><span>"Body Ratio"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().session_filter on:change=move |_| filters.update(|f| f.session_filter = !f.session_filter) /><span>"Skip 01:00 UTC"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().ema_stretch_filter on:change=move |_| filters.update(|f| f.ema_stretch_filter = !f.ema_stretch_filter) /><span>"EMA Stretch"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || filters.get().bos_cycle_filter on:change=move |_| filters.update(|f| f.bos_cycle_filter = !f.bos_cycle_filter) /><span>"BOS Cycle Filter"</span></label>
                            </div>
                            <label class="flex items-center gap-2 text-slate-600">
                                <span>"Max BOS Cycle (0=unlimited):"</span>
                                <input type="number" min="0" class="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || filters.get().max_bos_cycle.to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { filters.update(|f| f.max_bos_cycle = v); } } />
                            </label>
                        </div>

                        <div class="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 flex flex-col gap-2">
                            <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-800">"Trailing, SL/TP & Exit"</div>
                            <div class="flex flex-wrap gap-3 text-slate-700">
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || strategy.get().enable_breakeven on:change=move |_| strategy.update(|s| s.enable_breakeven = !s.enable_breakeven) /><span>"Break-Even"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || strategy.get().force_24h_close on:change=move |_| strategy.update(|s| s.force_24h_close = !s.force_24h_close) /><span>"Force 24h"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || strategy.get().use_atr_sltp on:change=move |_| strategy.update(|s| s.use_atr_sltp = !s.use_atr_sltp) /><span>"ATR SL/TP"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || strategy.get().enable_profit_target_exit on:change=move |_| strategy.update(|s| s.enable_profit_target_exit = !s.enable_profit_target_exit) /><span>"Target USD"</span></label>
                                <label class="flex items-center gap-1 cursor-pointer"><input type="checkbox" prop:checked=move || strategy.get().use_price_ratio_scaling on:change=move |_| strategy.update(|s| s.use_price_ratio_scaling = !s.use_price_ratio_scaling) /><span>"Price Ratio Scale"</span></label>
                            </div>
                            <div class="grid grid-cols-4 gap-2 text-[11px]">
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Trail Dist"</span><input type="number" step="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().trailing_distance) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.trailing_distance = v.max(0.1)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"TP Trigger"</span><input type="number" step="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().tp_trigger) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.tp_trigger = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"TP Exp"</span><input type="number" step="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().tp_ekspansi) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.tp_ekspansi = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Max Exp"</span><input type="number" min="0" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || strategy.get().max_ekspansi.to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { strategy.update(|s| s.max_ekspansi = v); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"BE Trig"</span><input type="number" step="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().breakeven_trigger) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.breakeven_trigger = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Init TP"</span><input type="number" step="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().initial_tp_dist) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.initial_tp_dist = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Target $"</span><input type="number" step="10" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.0}", strategy.get().profit_target_exit_usd) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.profit_target_exit_usd = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Lot"</span><input type="number" step="0.01" min="0" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.2}", strategy.get().lot_override) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.lot_override = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"BE Buffer"</span><input type="number" step="0.5" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().breakeven_buffer) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.breakeven_buffer = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"SL Buffer"</span><input type="number" step="0.5" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().sl_safety_buffer) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.sl_safety_buffer = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Min SL"</span><input type="number" step="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().min_sl_dist) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.min_sl_dist = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Max SL"</span><input type="number" step="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().max_sl_dist) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.max_sl_dist = v.max(0.0)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"ATR Period"</span><input type="number" min="1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || strategy.get().atr_period.to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { strategy.update(|s| s.atr_period = v.max(1)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"ATR SL x"</span><input type="number" step="0.1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().atr_sl_multiplier) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.atr_sl_multiplier = v.max(0.1)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"ATR TP x"</span><input type="number" step="0.1" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.1}", strategy.get().atr_tp_multiplier) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.atr_tp_multiplier = v.max(0.1)); } } /></label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-500">"Base Price"</span><input type="number" step="100" class="rounded border border-slate-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.0}", strategy.get().base_reference_price) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.base_reference_price = v.max(1.0)); } } /></label>
                            </div>
                        </div>
                    </div>

                    {move || if execution_mode.get() == "three-brain" {
                        view! {
                            <div class="rounded-xl border border-violet-200 bg-violet-50/50 p-3 flex flex-col gap-2 text-xs">
                                <div class="text-[11px] font-bold uppercase tracking-wider text-violet-800">"Three-Brain Config (Otak 3)"</div>
                                <div class="grid grid-cols-3 md:grid-cols-7 gap-2 text-[11px]">
                                    <label class="flex flex-col gap-0.5"><span class="text-slate-600">"Weak Score"</span><input type="number" class="rounded border border-violet-300 bg-white px-1.5 py-0.5" prop:value=move || tb_config.get().weak_score_threshold.to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<i32>() { tb_config.update(|c| c.weak_score_threshold = v); } } /></label>
                                    <label class="flex flex-col gap-0.5"><span class="text-slate-600">"Confirm Bars"</span><input type="number" min="1" class="rounded border border-violet-300 bg-white px-1.5 py-0.5" prop:value=move || tb_config.get().adverse_confirmation_candles.to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { tb_config.update(|c| c.adverse_confirmation_candles = v.max(1)); } } /></label>
                                    <label class="flex flex-col gap-0.5"><span class="text-slate-600">"Min Exit $"</span><input type="number" step="10" class="rounded border border-violet-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.0}", tb_config.get().minimum_exit_net_profit) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.minimum_exit_net_profit = v.max(0.0)); } } /></label>
                                    <label class="flex flex-col gap-0.5"><span class="text-slate-600">"Giveback"</span><input type="number" step="0.05" class="rounded border border-violet-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.2}", tb_config.get().profit_giveback_trigger) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.profit_giveback_trigger = v.clamp(0.0, 1.0)); } } /></label>
                                    <label class="flex flex-col gap-0.5"><span class="text-slate-600">"Tighten Ratio"</span><input type="number" step="0.05" class="rounded border border-violet-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.2}", tb_config.get().tighten_lock_ratio) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.tighten_lock_ratio = v.clamp(0.0, 1.0)); } } /></label>
                                    <label class="flex flex-col gap-0.5"><span class="text-slate-600">"Lock Ratio"</span><input type="number" step="0.05" class="rounded border border-violet-300 bg-white px-1.5 py-0.5" prop:value=move || format!("{:.2}", tb_config.get().profit_lock_ratio) on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.profit_lock_ratio = v.clamp(0.0, 1.0)); } } /></label>
                                    <label class="flex flex-col gap-0.5"><span class="text-slate-600">"Cooldown"</span><input type="number" min="0" class="rounded border border-violet-300 bg-white px-1.5 py-0.5" prop:value=move || tb_config.get().protection_cooldown_candles.to_string() on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { tb_config.update(|c| c.protection_cooldown_candles = v); } } /></label>
                                </div>
                            </div>
                        }.into_any()
                    } else { ().into_any() }}
                </div>

                // â”€â”€ Monthly Performance Summary â”€â”€
                <div class="rounded-[22px] border border-blue-200/80 bg-white p-5 shadow-[0_10px_25px_-10px_rgba(37,99,235,0.08)] flex flex-col gap-4">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <h2 class="text-lg font-bold text-slate-900">"Monthly Performance Summary"</h2>
                        <div class="flex flex-wrap items-center gap-2 text-xs">
                            <span class="text-slate-500 font-medium">"Tahun:"</span>
                            <select class="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 font-bold text-sky-950" prop:value=move || monthly_year_filter.get() on:change=move |ev| monthly_year_filter.set(event_target_value(&ev))>
                                <option value="all">"Semua"</option>
                                {YEARS.into_iter().map(|y| view! { <option value=y.to_string()>{y}</option> }).collect_view()}
                            </select>
                            <div class="flex bg-sky-100/70 p-1 rounded-lg border border-sky-200/80 gap-1">
                                {[("all", "Semua"), ("profit", "Profit Only"), ("loss", "Loss Only")].into_iter().map(|(key, label)| view! {
                                    <button class=move || format!("px-3 py-1 rounded-md font-bold cursor-pointer {}", if monthly_perf_filter.get() == key { "bg-sky-600 text-white shadow-sm" } else { "text-slate-600 hover:bg-white/80" }) on:click=move |_| monthly_perf_filter.set(key.to_string())>{label}</button>
                                }).collect_view()}
                            </div>
                        </div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left text-sm font-mono">
                            <thead class="bg-sky-50/70 border-b border-blue-200/70 text-slate-500 uppercase text-xs">
                                <tr><th class="px-4 py-3 font-sans">"Month"</th><th class="px-4 py-3">"Trades"</th><th class="px-4 py-3">"Win Rate"</th><th class="px-4 py-3">"Profit"</th><th class="px-4 py-3">"Loss"</th><th class="px-4 py-3 text-right">"Net_Profit"</th><th class="px-4 py-3 text-right">"Return %"</th></tr>
                            </thead>
                            {move || {
                                let rows = positions.with(|pos| compute_monthly_summary(pos, INITIAL_BALANCE));
                                let yf = monthly_year_filter.get();
                                let pf = monthly_perf_filter.get();
                                let filtered: Vec<_> = rows.into_iter().filter(|r| {
                                    if yf != "all" && r.year.to_string() != yf { return false; }
                                    if pf == "profit" && r.net_profit <= 0.0 { return false; }
                                    if pf == "loss" && r.net_profit >= 0.0 { return false; }
                                    true
                                }).collect();
                                if filtered.is_empty() {
                                    return view! { <tbody><tr><td colspan="7" class="px-4 py-10 text-center text-slate-500 italic">"Tidak ada ringkasan bulanan yang cocok dengan filter."</td></tr></tbody> }.into_any();
                                }
                                let total_trades: usize = filtered.iter().map(|r| r.trades).sum();
                                let total_wins: usize = filtered.iter().map(|r| r.wins).sum();
                                let total_profit: f64 = filtered.iter().map(|r| r.profit).sum();
                                let total_loss: f64 = filtered.iter().map(|r| r.loss).sum();
                                let total_net: f64 = filtered.iter().map(|r| r.net_profit).sum();
                                let avg_wr = if total_trades > 0 { (total_wins as f64 / total_trades as f64) * 100.0 } else { 0.0 };
                                let total_ret = (total_net / INITIAL_BALANCE) * 100.0;
                                let count = filtered.len();
                                view! {
                                    <tbody>
                                        {filtered.into_iter().map(|r| {
                                            let y = r.year; let m = r.month; let lbl = r.month_label.clone();
                                            let wr_cls = if r.win_rate > 50.0 { "text-emerald-600" } else if r.win_rate < 50.0 { "text-rose-600" } else { "text-slate-700" };
                                            let net_cls = if r.net_profit >= 0.0 { "text-emerald-600" } else { "text-rose-600" };
                                            view! {
                                                <tr class="border-b border-slate-100 hover:bg-cyan-500/10 cursor-pointer" on:click=move |_| selected_month_modal.set(Some((y, m, lbl.clone())))>
                                                    <td class="px-4 py-3 font-sans font-semibold text-slate-800">{r.month_label}</td><td class="px-4 py-3">{r.trades}</td>
                                                    <td class=format!("px-4 py-3 font-semibold {}", wr_cls)>{format!("{:.1}%", r.win_rate)}</td>
                                                    <td class="px-4 py-3 font-semibold text-emerald-600">{format!("{:+.2}", r.profit)}</td><td class="px-4 py-3 font-semibold text-rose-600">{format!("{:.2}", r.loss)}</td>
                                                    <td class=format!("px-4 py-3 text-right font-bold {}", net_cls)>{format!("{:+.2}", r.net_profit)}</td><td class=format!("px-4 py-3 text-right font-bold {}", net_cls)>{format!("{:+.2}%", r.return_pct)}</td>
                                                </tr>
                                            }
                                        }).collect_view()}
                                    </tbody>
                                    <tfoot class="border-t-2 border-sky-300 bg-sky-50/70 font-bold">
                                        <tr>
                                            <td class="px-4 py-3 font-sans text-xs uppercase text-sky-900">{format!("Total ({} bulan)", count)}</td><td class="px-4 py-3">{total_trades}</td>
                                            <td class=format!("px-4 py-3 {}", if avg_wr >= 50.0 { "text-emerald-600" } else { "text-rose-600" })>{format!("{:.1}%", avg_wr)}</td>
                                            <td class="px-4 py-3 text-emerald-600">{format!("{:+.2}", total_profit)}</td><td class="px-4 py-3 text-rose-600">{format!("{:.2}", total_loss)}</td>
                                            <td class=format!("px-4 py-3 text-right {}", if total_net >= 0.0 { "text-emerald-600" } else { "text-rose-600" })>{format!("{:+.2}", total_net)}</td><td class=format!("px-4 py-3 text-right {}", if total_ret >= 0.0 { "text-emerald-600" } else { "text-rose-600" })>{format!("{:+.2}%", total_ret)}</td>
                                        </tr>
                                    </tfoot>
                                }.into_any()
                            }}
                        </table>
                    </div>
                </div>
            </div>

            {move || selected_month_modal.get().map(|(sel_y, sel_m, title)| {
                let dec = if symbol.get() == "EURUSD" { 5 } else { 2 };
                let month_trades = positions.with(|pos| pos.iter().filter(|p| !p.is_rejected && entry_year_month(p.entry_time) == (sel_y, sel_m)).cloned().collect::<Vec<_>>());
                view! {
                    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" on:click=move |_| selected_month_modal.set(None)>
                        <div class="w-full max-w-4xl max-h-[80vh] overflow-y-auto rounded-2xl border border-blue-200 bg-white p-5 shadow-2xl flex flex-col gap-3" on:click=move |ev| ev.stop_propagation()>
                            <div class="flex items-center justify-between border-b border-slate-200 pb-2">
                                <h3 class="text-base font-bold text-slate-900">{format!("Detail Transaksi â€” {} ({} trades)", title, month_trades.len())}</h3>
                                <button class="rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 px-3 py-1 text-xs font-semibold cursor-pointer" on:click=move |_| selected_month_modal.set(None)>"Tutup"</button>
                            </div>
                            <table class="w-full text-left text-xs font-mono">
                                <thead class="border-b border-blue-200 bg-sky-50 text-slate-500 uppercase">
                                    <tr><th class="px-2 py-2">"Ticket"</th><th class="px-2 py-2">"Type"</th><th class="px-2 py-2">"Entry Time"</th><th class="px-2 py-2">"Lot"</th><th class="px-2 py-2">"Entry"</th><th class="px-2 py-2">"Exit/Cur"</th><th class="px-2 py-2">"Status"</th><th class="px-2 py-2 text-right">"Net_Profit"</th></tr>
                                </thead>
                                <tbody>
                                    {month_trades.into_iter().map(|p| {
                                        let cls = if p.net_profit > 0.0 { "text-emerald-600" } else if p.net_profit < 0.0 { "text-rose-600" } else { "text-slate-600" };
                                        view! {
                                            <tr class="border-b border-slate-100">
                                                <td class="px-2 py-1.5">{p.ticket}</td><td class="px-2 py-1.5 font-bold">{p.trade_type}</td>
                                                <td class="px-2 py-1.5">{format_mt5_time(p.entry_time)}</td><td class="px-2 py-1.5">{format!("{:.2}", p.lot_size)}</td>
                                                <td class="px-2 py-1.5">{format!("{:.*}", dec, p.entry_price)}</td><td class="px-2 py-1.5">{format!("{:.*}", dec, p.current_price)}</td>
                                                <td class="px-2 py-1.5">{p.status}</td><td class=format!("px-2 py-1.5 text-right font-bold {}", cls)>{format!("{:+.2}", p.net_profit)}</td>
                                            </tr>
                                        }
                                    }).collect_view()}
                                </tbody>
                            </table>
                        </div>
                    </div>
                }
            })}
        </div>
    }
}
