use std::cell::RefCell;
use std::rc::Rc;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::Arc;

use leptos::html;
use leptos::prelude::*;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsCast;

use crate::api::fetch_replay_data;
use crate::canvas_chart::{render_chart, ChartRenderContext, ChartViewport};
use crate::engine::clear_swing::{calculate_clear_swing_liquidity, remove_equal_high_low_overlaps, MAX_CLEAR_SWINGS_PER_SIDE};
use crate::engine::equal_high_low::{calculate_equal_high_low_pools, EQH_EQL_TOLERANCE_USD};
use crate::engine::fair_value_gap::{calculate_fair_value_gaps, DEFAULT_FVG_LOOKBACK, DEFAULT_FVG_MIN_GAP_ATR, MAX_FVG_PER_DIRECTION};
use crate::engine::original_filters::get_processed_replay_trades;
use crate::engine::playback_scheduler::{
    compute_playback_frame_step, get_playback_speed_config, PlaybackFrameStepInput,
};
use crate::engine::replay_math::process_trades_for_playhead;
use crate::engine::smc_zones::{
    calculate_daily_liquidity_levels, calculate_liquidity_pools, calculate_session_liquidity_levels,
    calculate_supply_demand_zones, calculate_weekly_liquidity_levels,
};
use crate::engine::structure_lines::compute_structure_lines_for_playhead;
use crate::engine::three_brain::ThreeBrainConfig;
use crate::types::{
    format_mt5_time, ActivePositionItem, EntryFilterParams, LayerToggles, ReplayCandle, ReplayData,
    StrategyParams, TradeStats, INITIAL_BALANCE,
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
    let show_settings = RwSignal::new(false);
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
    let viewport = RwSignal::new(ChartViewport::default());
    let load_gen = RwSignal::new(0u64);
    let is_dragging = RwSignal::new(false);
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

        let contract_size = if sym == "EURUSD" { 100_000.0 } else { 100.0 };
        let price_decimals = if sym == "EURUSD" { 5 } else { 2 };

        let (computed_stats, computed_positions) = replay_data.with(|data| {
            processed_trades.with(|(executed, rejected)| {
                d1_candles.with(|d1| {
                    w1_candles.with(|w1| {
                        let (st, pos, lines, sd, fvg, pools, eq_pools, clear_sw, daily, weekly, sessions) =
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
                                let fvg_z = if layer_toggles.fvg {
                                    calculate_fair_value_gaps(&data.candles, cur.time, &active_tf, DEFAULT_FVG_MIN_GAP_ATR, DEFAULT_FVG_LOOKBACK, MAX_FVG_PER_DIRECTION)
                                } else {
                                    Vec::new()
                                };
                                let lp = if layer_toggles.liquidity_pools {
                                    calculate_liquidity_pools(&data.candles, &data.structures, cur.time, 80)
                                } else {
                                    Vec::new()
                                };
                                let eq = if layer_toggles.equal_hl || layer_toggles.clear_swings {
                                    calculate_equal_high_low_pools(&data.candles, &data.structures, cur.time, 80, EQH_EQL_TOLERANCE_USD)
                                } else {
                                    Vec::new()
                                };
                                let cs = if layer_toggles.clear_swings {
                                    let raw_cs = calculate_clear_swing_liquidity(&data.candles, cur.time, &active_tf, MAX_CLEAR_SWINGS_PER_SIDE);
                                    remove_equal_high_low_overlaps(raw_cs, &eq)
                                } else {
                                    Vec::new()
                                };
                                let eq_vis = if layer_toggles.equal_hl { eq } else { Vec::new() };
                                let d_lv = if layer_toggles.pdh_pdl {
                                    calculate_daily_liquidity_levels(cur, &data.candles, d1)
                                } else {
                                    Vec::new()
                                };
                                let w_lv = if layer_toggles.pwh_pwl {
                                    calculate_weekly_liquidity_levels(cur, &data.candles, w1)
                                } else {
                                    Vec::new()
                                };
                                let s_lv = if layer_toggles.sessions {
                                    calculate_session_liquidity_levels(cur, &data.candles)
                                } else {
                                    Vec::new()
                                };
                                (st, pos, lns, sdz, fvg_z, lp, eq_vis, cs, d_lv, w_lv, s_lv)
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
                                    viewport: &vp,
                                },
                            );
                        }
                        (st, pos)
                    })
                })
            })
        });

        stats.set(computed_stats);
        positions.set(computed_positions);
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

    view! {
        <div class="flex flex-col gap-3 p-3 min-h-[calc(100vh-4rem)] bg-slate-950 text-slate-100 font-sans">
            // Header & Controls Bar
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2">
                <div class="flex flex-wrap items-center gap-2">
                    <button
                        class=move || format!(
                            "rounded px-2 py-0.5 text-[11px] font-bold tracking-wider border cursor-pointer {}",
                            if execution_mode.get() == "original" {
                                "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                            } else {
                                "bg-slate-950 border-slate-700 text-slate-400"
                            }
                        )
                        on:click=move |_| execution_mode.set("original".to_string())
                    >
                        "ORIGINAL"
                    </button>
                    <button
                        class=move || format!(
                            "rounded px-2 py-0.5 text-[11px] font-bold tracking-wider border cursor-pointer {}",
                            if execution_mode.get() == "three-brain" {
                                "bg-violet-500/20 border-violet-500/50 text-violet-300"
                            } else {
                                "bg-slate-950 border-slate-700 text-slate-400"
                            }
                        )
                        on:click=move |_| execution_mode.set("three-brain".to_string())
                    >
                        "THREE-BRAIN"
                    </button>
                    <button
                        class=move || format!(
                            "rounded px-2 py-0.5 text-[11px] font-bold tracking-wider border cursor-pointer {}",
                            if execution_mode.get() == "liquidity" {
                                "bg-cyan-500/20 border-cyan-500/50 text-cyan-300"
                            } else {
                                "bg-slate-950 border-slate-700 text-slate-400"
                            }
                        )
                        on:click=move |_| {
                            execution_mode.set("liquidity".to_string());
                            toggles.update(|t| {
                                t.fvg = true;
                                t.equal_hl = true;
                                t.clear_swings = true;
                                t.pdh_pdl = true;
                                t.sessions = true;
                            });
                        }
                    >
                        "LIQUIDITY"
                    </button>
                    <select
                        class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                        prop:value=move || symbol.get()
                        on:change=move |ev| symbol.set(event_target_value(&ev))
                    >
                        {SYMBOLS.into_iter().map(|s| view! { <option value=s>{s}</option> }).collect_view()}
                    </select>
                    <select
                        class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                        prop:value=move || timeframe.get()
                        on:change=move |ev| timeframe.set(event_target_value(&ev))
                    >
                        {TIMEFRAMES.into_iter().map(|tf| view! { <option value=tf>{tf}</option> }).collect_view()}
                    </select>
                    <select
                        class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                        prop:value=move || year_from.get().to_string()
                        on:change=move |ev| {
                            if let Ok(v) = event_target_value(&ev).parse() { year_from.set(v); }
                        }
                    >
                        {YEARS.into_iter().map(|y| view! { <option value=y.to_string()>{y}</option> }).collect_view()}
                    </select>
                    <select
                        class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                        prop:value=move || month_from.get().to_string()
                        on:change=move |ev| {
                            if let Ok(v) = event_target_value(&ev).parse() { month_from.set(v); }
                        }
                    >
                        {(1..=12u32).map(|m| view! { <option value=m.to_string()>{format!("M{:02}", m)}</option> }).collect_view()}
                    </select>
                    <span class="text-xs text-slate-500">"->"</span>
                    <select
                        class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                        prop:value=move || year_to.get().to_string()
                        on:change=move |ev| {
                            if let Ok(v) = event_target_value(&ev).parse() { year_to.set(v); }
                        }
                    >
                        {YEARS.into_iter().map(|y| view! { <option value=y.to_string()>{y}</option> }).collect_view()}
                    </select>
                    <select
                        class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                        prop:value=move || month_to.get().to_string()
                        on:change=move |ev| {
                            if let Ok(v) = event_target_value(&ev).parse() { month_to.set(v); }
                        }
                    >
                        {(1..=12u32).map(|m| view! { <option value=m.to_string()>{format!("M{:02}", m)}</option> }).collect_view()}
                    </select>
                    <button
                        class="rounded bg-sky-600 hover:bg-sky-500 px-3 py-1 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                        disabled=move || loading.get()
                        on:click=move |_| load_data()
                    >
                        {move || if loading.get() { "Loading..." } else { "Load Replay" }}
                    </button>
                </div>

                // Playback controls
                <div class="flex flex-wrap items-center gap-2">
                    <button
                        class="rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        on:click=move |_| is_playing.update(|p| *p = !*p)
                    >
                        {move || if is_playing.get() { "Pause" } else { "Play" }}
                    </button>
                    <button
                        class="rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs cursor-pointer"
                        on:click=move |_| {
                            is_playing.set(false);
                            let max_idx = replay_data.with_untracked(|d| d.candles.len().saturating_sub(1));
                            playhead_idx.update(|i| *i = (*i + 1).min(max_idx));
                        }
                    >
                        "Step +1"
                    </button>
                    <button
                        class="rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs cursor-pointer"
                        on:click=move |_| {
                            is_playing.set(false);
                            playhead_idx.set(0);
                        }
                    >
                        "Reset"
                    </button>
                    <select
                        class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                        prop:value=move || speed.get()
                        on:change=move |ev| speed.set(event_target_value(&ev))
                    >
                        {SPEEDS.into_iter().map(|sp| view! { <option value=sp>{sp}</option> }).collect_view()}
                    </select>
                    <button
                        class=move || format!(
                            "rounded border px-2.5 py-1 text-xs font-semibold cursor-pointer {}",
                            if show_settings.get() {
                                "bg-amber-500/20 border-amber-400/50 text-amber-200"
                            } else {
                                "bg-slate-800 border-slate-700 text-slate-200"
                            }
                        )
                        on:click=move |_| show_settings.update(|v| *v = !*v)
                    >
                        "Settings"
                    </button>
                </div>
            </div>

            // Layer toggles
            <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-[11px]">
                {[
                    ("structure", "Structure"),
                    ("sd", "S&D Zones"),
                    ("pools", "BSL/SSL"),
                    ("eqhl", "EQH/EQL"),
                    ("clear", "Clear Swings"),
                    ("fvg", "FVG"),
                    ("pdh", "PDH/PDL"),
                    ("pwh", "PWH/PWL"),
                    ("sessions", "Sessions"),
                    ("ma20", "MA20"),
                    ("ma50", "MA50"),
                    ("trades", "Trades"),
                ].into_iter().map(|(key, label)| {
                    let active = move || {
                        let t = toggles.get();
                        match key {
                            "structure" => t.structure_lines,
                            "sd" => t.supply_demand,
                            "pools" => t.liquidity_pools,
                            "eqhl" => t.equal_hl,
                            "clear" => t.clear_swings,
                            "fvg" => t.fvg,
                            "pdh" => t.pdh_pdl,
                            "pwh" => t.pwh_pwl,
                            "sessions" => t.sessions,
                            "ma20" => t.ma20,
                            "ma50" => t.ma50,
                            "trades" => t.trades_overlay,
                            _ => false,
                        }
                    };
                    view! {
                        <button
                            class=move || format!(
                                "rounded px-2 py-0.5 border cursor-pointer {}",
                                if active() {
                                    "bg-sky-500/20 border-sky-400/50 text-sky-200"
                                } else {
                                    "bg-slate-950 border-slate-700 text-slate-400"
                                }
                            )
                            on:click=move |_| toggle_layer(key)
                        >
                            {label}
                        </button>
                    }
                }).collect_view()}
            </div>

            // Collapsible Original Engine Strategy & Filter Panel
            {move || if show_settings.get() {
                view! {
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-xs">
                        // Entry Filters
                        <div class="flex flex-col gap-2">
                            <div class="text-[11px] font-bold uppercase tracking-wider text-sky-300">"Entry Filters (Original)"</div>
                            <div class="flex flex-wrap gap-3">
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().entry_choch on:change=move |_| filters.update(|f| f.entry_choch = !f.entry_choch) />
                                    <span>"CHoCH"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().entry_bos on:change=move |_| filters.update(|f| f.entry_bos = !f.entry_bos) />
                                    <span>"BOS 1"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().entry_bos_cycle_2_plus on:change=move |_| filters.update(|f| f.entry_bos_cycle_2_plus = !f.entry_bos_cycle_2_plus) />
                                    <span>"BOS 2+"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().h1_ema200_filter on:change=move |_| filters.update(|f| f.h1_ema200_filter = !f.h1_ema200_filter) />
                                    <span>"H1 EMA200"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().h4_ema_filter on:change=move |_| filters.update(|f| f.h4_ema_filter = !f.h4_ema_filter) />
                                    <span>"H4 EMA"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().ema_slope_filter on:change=move |_| filters.update(|f| f.ema_slope_filter = !f.ema_slope_filter) />
                                    <span>"EMA Slope"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().body_ratio_filter on:change=move |_| filters.update(|f| f.body_ratio_filter = !f.body_ratio_filter) />
                                    <span>"Body Ratio"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || filters.get().session_filter on:change=move |_| filters.update(|f| f.session_filter = !f.session_filter) />
                                    <span>"Skip 01:00 UTC"</span>
                                </label>
                            </div>
                            <label class="flex items-center gap-2">
                                <span class="text-slate-400">"Max BOS Cycle (0=unlimited):"</span>
                                <input type="number" min="0" class="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                    prop:value=move || filters.get().max_bos_cycle.to_string()
                                    on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { filters.update(|f| f.max_bos_cycle = v); } }
                                />
                            </label>
                        </div>

                        // Strategy Params
                        <div class="flex flex-col gap-2">
                            <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-300">"Trailing & Exit (Original)"</div>
                            <div class="flex flex-wrap gap-3">
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || strategy.get().enable_breakeven on:change=move |_| strategy.update(|s| s.enable_breakeven = !s.enable_breakeven) />
                                    <span>"Break-Even"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || strategy.get().force_24h_close on:change=move |_| strategy.update(|s| s.force_24h_close = !s.force_24h_close) />
                                    <span>"Force 24h"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || strategy.get().use_atr_sltp on:change=move |_| strategy.update(|s| s.use_atr_sltp = !s.use_atr_sltp) />
                                    <span>"ATR SL/TP"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || strategy.get().enable_profit_target_exit on:change=move |_| strategy.update(|s| s.enable_profit_target_exit = !s.enable_profit_target_exit) />
                                    <span>"Target USD"</span>
                                </label>
                                <label class="flex items-center gap-1 cursor-pointer">
                                    <input type="checkbox" prop:checked=move || strategy.get().use_price_ratio_scaling on:change=move |_| strategy.update(|s| s.use_price_ratio_scaling = !s.use_price_ratio_scaling) />
                                    <span>"Price Ratio Scale"</span>
                                </label>
                            </div>
                            <div class="grid grid-cols-3 md:grid-cols-4 gap-2 text-[11px]">
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Trail Dist"</span>
                                    <input type="number" step="1" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || format!("{:.1}", strategy.get().trailing_distance)
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.trailing_distance = v.max(0.1)); } }
                                    />
                                </label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"TP Trigger"</span>
                                    <input type="number" step="1" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || format!("{:.1}", strategy.get().tp_trigger)
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.tp_trigger = v.max(0.0)); } }
                                    />
                                </label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"TP Exp"</span>
                                    <input type="number" step="1" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || format!("{:.1}", strategy.get().tp_ekspansi)
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.tp_ekspansi = v.max(0.0)); } }
                                    />
                                </label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Max Exp"</span>
                                    <input type="number" min="0" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || strategy.get().max_ekspansi.to_string()
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { strategy.update(|s| s.max_ekspansi = v); } }
                                    />
                                </label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"BE Trig"</span>
                                    <input type="number" step="1" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || format!("{:.1}", strategy.get().breakeven_trigger)
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.breakeven_trigger = v.max(0.0)); } }
                                    />
                                </label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Init TP"</span>
                                    <input type="number" step="1" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || format!("{:.1}", strategy.get().initial_tp_dist)
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.initial_tp_dist = v.max(0.0)); } }
                                    />
                                </label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Target $"</span>
                                    <input type="number" step="10" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || format!("{:.0}", strategy.get().profit_target_exit_usd)
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.profit_target_exit_usd = v.max(0.0)); } }
                                    />
                                </label>
                                <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Lot"</span>
                                    <input type="number" step="0.01" min="0" class="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5"
                                        prop:value=move || format!("{:.2}", strategy.get().lot_override)
                                        on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { strategy.update(|s| s.lot_override = v.max(0.0)); } }
                                    />
                                </label>
                            </div>
                        </div>

                        {move || if execution_mode.get() == "three-brain" {
                            view! {
                                <div class="md:col-span-2 border-t border-violet-800/50 pt-2 flex flex-col gap-2">
                                    <div class="text-[11px] font-bold uppercase tracking-wider text-violet-300">"Three-Brain Config (Otak 3)"</div>
                                    <div class="flex flex-wrap gap-3">
                                        <label class="flex items-center gap-1 cursor-pointer">
                                            <input type="checkbox" prop:checked=move || tb_config.get().require_adverse_structure on:change=move |_| tb_config.update(|c| c.require_adverse_structure = !c.require_adverse_structure) />
                                            <span>"Require Adverse Structure"</span>
                                        </label>
                                    </div>
                                    <div class="grid grid-cols-3 md:grid-cols-7 gap-2 text-[11px]">
                                        <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Weak Score"</span>
                                            <input type="number" step="1" class="rounded border border-violet-700/60 bg-slate-950 px-1.5 py-0.5"
                                                prop:value=move || tb_config.get().weak_score_threshold.to_string()
                                                on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<i32>() { tb_config.update(|c| c.weak_score_threshold = v); } }
                                            />
                                        </label>
                                        <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Confirm Bars"</span>
                                            <input type="number" min="1" class="rounded border border-violet-700/60 bg-slate-950 px-1.5 py-0.5"
                                                prop:value=move || tb_config.get().adverse_confirmation_candles.to_string()
                                                on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { tb_config.update(|c| c.adverse_confirmation_candles = v.max(1)); } }
                                            />
                                        </label>
                                        <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Min Exit $"</span>
                                            <input type="number" step="10" class="rounded border border-violet-700/60 bg-slate-950 px-1.5 py-0.5"
                                                prop:value=move || format!("{:.0}", tb_config.get().minimum_exit_net_profit)
                                                on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.minimum_exit_net_profit = v.max(0.0)); } }
                                            />
                                        </label>
                                        <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Giveback"</span>
                                            <input type="number" step="0.05" class="rounded border border-violet-700/60 bg-slate-950 px-1.5 py-0.5"
                                                prop:value=move || format!("{:.2}", tb_config.get().profit_giveback_trigger)
                                                on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.profit_giveback_trigger = v.clamp(0.0, 1.0)); } }
                                            />
                                        </label>
                                        <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Tighten Ratio"</span>
                                            <input type="number" step="0.05" class="rounded border border-violet-700/60 bg-slate-950 px-1.5 py-0.5"
                                                prop:value=move || format!("{:.2}", tb_config.get().tighten_lock_ratio)
                                                on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.tighten_lock_ratio = v.clamp(0.0, 1.0)); } }
                                            />
                                        </label>
                                        <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Lock Ratio"</span>
                                            <input type="number" step="0.05" class="rounded border border-violet-700/60 bg-slate-950 px-1.5 py-0.5"
                                                prop:value=move || format!("{:.2}", tb_config.get().profit_lock_ratio)
                                                on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<f64>() { tb_config.update(|c| c.profit_lock_ratio = v.clamp(0.0, 1.0)); } }
                                            />
                                        </label>
                                        <label class="flex flex-col gap-0.5"><span class="text-slate-400">"Cooldown"</span>
                                            <input type="number" min="0" class="rounded border border-violet-700/60 bg-slate-950 px-1.5 py-0.5"
                                                prop:value=move || tb_config.get().protection_cooldown_candles.to_string()
                                                on:change=move |ev| { if let Ok(v) = event_target_value(&ev).parse::<usize>() { tb_config.update(|c| c.protection_cooldown_candles = v); } }
                                            />
                                        </label>
                                    </div>
                                </div>
                            }.into_any()
                        } else {
                            ().into_any()
                        }}
                    </div>
                }.into_any()
            } else {
                ().into_any()
            }}

            // Error banner
            {move || error_msg.get().map(|err| view! {
                <div class="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                    {err}
                </div>
            })}

            // Pure Rust Canvas2D Chart
            <div class="relative rounded-xl border border-slate-800 bg-[#0b1120] overflow-hidden">
                <canvas
                    node_ref=canvas_ref
                    class="block w-full h-[460px] cursor-crosshair select-none"
                    on:mousedown=move |ev| {
                        is_dragging.set(true);
                        drag_start_x.set(ev.client_x() as f64);
                        drag_start_offset.set(viewport.get_untracked().right_offset_bars);
                    }
                    on:mouseup=move |_| is_dragging.set(false)
                    on:mouseleave=move |_| {
                        is_dragging.set(false);
                        viewport.update(|vp| {
                            vp.cursor_x = None;
                            vp.cursor_y = None;
                        });
                    }
                    on:mousemove=move |ev| {
                        if let Some(canvas) = canvas_ref.get() {
                            let rect = canvas.get_bounding_client_rect();
                            let cx = (ev.client_x() as f64) - rect.left();
                            let cy = (ev.client_y() as f64) - rect.top();
                            if is_dragging.get_untracked() {
                                let dx = (ev.client_x() as f64) - drag_start_x.get_untracked();
                                let bar_px = (rect.width() / (viewport.get_untracked().visible_bars.max(20) as f64)).max(2.0);
                                let delta_bars = (dx / bar_px).round() as isize;
                                let base = drag_start_offset.get_untracked();
                                viewport.update(|vp| {
                                    vp.right_offset_bars = (base - delta_bars).clamp(-5000, 100);
                                    vp.cursor_x = Some(cx);
                                    vp.cursor_y = Some(cy);
                                });
                            } else {
                                viewport.update(|vp| {
                                    vp.cursor_x = Some(cx);
                                    vp.cursor_y = Some(cy);
                                });
                            }
                        }
                    }
                    on:wheel=move |ev| {
                        ev.prevent_default();
                        let delta = if ev.delta_y() > 0.0 { 12isize } else { -12isize };
                        viewport.update(|vp| {
                            let next = (vp.visible_bars as isize + delta).clamp(20, 600);
                            vp.visible_bars = next as usize;
                        });
                    }
                />
            </div>

            // Scrub timeline slider
            <div class="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5">
                <span class="text-[11px] font-mono text-slate-400">
                    {move || {
                        let d = replay_data.get();
                        let idx = playhead_idx.get();
                        d.candles.get(idx).map(|c| format_mt5_time(c.time)).unwrap_or_else(|| "-".to_string())
                    }}
                </span>
                <input
                    type="range"
                    class="flex-1 accent-sky-500"
                    min="0"
                    max=move || replay_data.with(|d| d.candles.len().saturating_sub(1).to_string())
                    prop:value=move || playhead_idx.get().to_string()
                    on:input=move |ev| {
                        is_playing.set(false);
                        if let Ok(v) = event_target_value(&ev).parse::<usize>() {
                            playhead_idx.set(v);
                        }
                    }
                />
                <span class="text-[11px] font-mono text-slate-400">
                    {move || format!("{} / {}", playhead_idx.get() + 1, replay_data.with(|d| d.candles.len()))}
                </span>
            </div>

            // KPI Stats bar (Strict Net_Profit rule!)
            <div class="grid grid-cols-2 md:grid-cols-6 gap-2">
                {move || {
                    let s = stats.get();
                    let balance = INITIAL_BALANCE + s.running_net_profit;
                    let closed = s.wins + s.losses;
                    let win_rate = if closed > 0 { (s.wins as f64 / closed as f64) * 100.0 } else { 0.0 };
                    let net_class = if s.running_net_profit >= 0.0 { "text-emerald-400" } else { "text-rose-400" };
                    view! {
                        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                            <div class="text-[10px] uppercase text-slate-400">"Account Value"</div>
                            <div class="text-lg font-bold font-mono text-slate-100">{format!("{:.2} USD", balance)}</div>
                        </div>
                        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                            <div class="text-[10px] uppercase text-slate-400">"Net_Profit"</div>
                            <div class=format!("text-lg font-bold font-mono {}", net_class)>{format!("{:+.2} USD", s.running_net_profit)}</div>
                        </div>
                        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                            <div class="text-[10px] uppercase text-slate-400">"Win Rate"</div>
                            <div class="text-lg font-bold font-mono text-sky-300">{format!("{:.1}%", win_rate)}</div>
                        </div>
                        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                            <div class="text-[10px] uppercase text-slate-400">"Wins / Losses"</div>
                            <div class="text-lg font-bold font-mono text-slate-200">{format!("{} / {}", s.wins, s.losses)}</div>
                        </div>
                        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                            <div class="text-[10px] uppercase text-slate-400">"Executed"</div>
                            <div class="text-lg font-bold font-mono text-slate-200">{s.total.to_string()}</div>
                        </div>
                        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                            <div class="text-[10px] uppercase text-slate-400">"Rejected"</div>
                            <div class="text-lg font-bold font-mono text-amber-300">{s.rejected.to_string()}</div>
                        </div>
                        {if execution_mode.get() == "three-brain" {
                            view! {
                                <div class="rounded-xl border border-violet-800/60 bg-violet-950/30 p-3">
                                    <div class="text-[10px] uppercase text-violet-300">"Otak 3 Exits"</div>
                                    <div class="text-lg font-bold font-mono text-violet-200">{s.three_brain_exits.to_string()}</div>
                                </div>
                            }.into_any()
                        } else {
                            ().into_any()
                        }}
                    }
                }}
            </div>

            // Active & Closed Positions Table (Strict Net_Profit column!)
            <div class="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
                <table class="w-full text-left text-xs font-mono">
                    <thead class="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                        <tr>
                            <th class="px-3 py-2">"Ticket"</th>
                            <th class="px-3 py-2">"Type"</th>
                            <th class="px-3 py-2">"Entry Time"</th>
                            <th class="px-3 py-2">"Lot"</th>
                            <th class="px-3 py-2">"Entry"</th>
                            <th class="px-3 py-2">"SL"</th>
                            <th class="px-3 py-2">"TP"</th>
                            <th class="px-3 py-2">"Status / Reason"</th>
                            <th class="px-3 py-2 text-right">"Net_Profit"</th>
                        </tr>
                    </thead>
                    <tbody>
                        {move || {
                            let dec = if symbol.get() == "EURUSD" { 5 } else { 2 };
                            let list = positions.get();
                            if list.is_empty() {
                                view! {
                                    <tr><td colspan="9" class="px-3 py-4 text-center text-slate-500">"No trades at current playhead."</td></tr>
                                }.into_any()
                            } else {
                                list.into_iter().take(120).map(|p| {
                                    let pnl_cls = if p.is_rejected {
                                        "text-amber-300"
                                    } else if p.net_profit > 0.0 {
                                        "text-emerald-400"
                                    } else if p.net_profit < 0.0 {
                                        "text-rose-400"
                                    } else {
                                        "text-slate-400"
                                    };
                                    let status_label = if let Some(ref reason) = p.reject_reason {
                                        format!("Rejected ({})", reason)
                                    } else if p.expansion_count > 0 {
                                        format!("{} [x{}]", p.status, p.expansion_count)
                                    } else {
                                        p.status
                                    };
                                    view! {
                                        <tr class="border-b border-slate-800/60 hover:bg-slate-800/40">
                                            <td class="px-3 py-1.5">{p.ticket}</td>
                                            <td class="px-3 py-1.5">{p.trade_type}</td>
                                            <td class="px-3 py-1.5">{format_mt5_time(p.entry_time)}</td>
                                            <td class="px-3 py-1.5">{format!("{:.2}", p.lot_size)}</td>
                                            <td class="px-3 py-1.5">{format!("{:.*}", dec, p.entry_price)}</td>
                                            <td class="px-3 py-1.5">{p.sl.map(|v| format!("{:.*}", dec, v)).unwrap_or_else(|| "-".into())}</td>
                                            <td class="px-3 py-1.5">{p.tp.map(|v| format!("{:.*}", dec, v)).unwrap_or_else(|| "-".into())}</td>
                                            <td class="px-3 py-1.5">{status_label}</td>
                                            <td class=format!("px-3 py-1.5 text-right font-semibold {}", pnl_cls)>
                                                {if p.is_rejected { "-".to_string() } else { format!("{:+.2}", p.net_profit) }}
                                            </td>
                                        </tr>
                                    }
                                }).collect_view().into_any()
                            }
                        }}
                    </tbody>
                </table>
            </div>
        </div>
    }
}
