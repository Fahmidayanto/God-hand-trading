use crate::engine::three_brain::{simulate_three_brain_trade_outcome, ThreeBrainConfig};
use crate::types::{
    day_start_utc, utc_weekday, ActivePositionItem, ReplayCandle, ReplayTrade, StrategyParams,
    StructureEvent, TradeStats, TrailingSimResult,
};

/// Exact match to getActualLotSize in replay-engine.ts.
pub fn get_actual_lot_size(trade: &ReplayTrade) -> f64 {
    let entry_price = trade.entry_price.unwrap_or(0.0);
    let exit_price = trade.exit_price.unwrap_or(0.0);
    let net_profit = trade.net_profit.unwrap_or(0.0);
    let price_diff = (exit_price - entry_price).abs();
    if price_diff > 0.01 {
        let rounded_lot = (net_profit.abs() / (price_diff * 100.0) * 100.0).round() / 100.0;
        if (0.01..=50.0).contains(&rounded_lot) {
            return rounded_lot;
        }
    }
    trade.lot_size.unwrap_or(0.05)
}

/// Exact match to calculateATR in replay-engine.ts.
pub fn calculate_atr(candles: &[ReplayCandle], up_to_time: i64, period: usize) -> Option<f64> {
    if period == 0 || candles.len() <= period {
        return None;
    }
    let idx = candles.partition_point(|c| c.time <= up_to_time);
    if idx == 0 {
        return None;
    }
    let target_index = idx - 1;
    if target_index < period {
        return None;
    }
    let mut total_tr = 0.0;
    for i in (target_index + 1 - period)..=target_index {
        let cur = &candles[i];
        let prev_close = candles[i - 1].close;
        total_tr += (cur.high - cur.low)
            .max((cur.high - prev_close).abs())
            .max((cur.low - prev_close).abs());
    }
    Some(total_tr / (period as f64))
}

/// Exact match to calculateTradeSwap in replay-engine.ts (Thursday triple swap, -12.5 BUY / -4.5 SELL).
pub fn calculate_trade_swap(entry_time: i64, exit_time: i64, lot_size: f64, is_buy: bool) -> f64 {
    if entry_time <= 0 || exit_time <= 0 || exit_time <= entry_time {
        return 0.0;
    }
    let daily_rate = if is_buy { -12.5 } else { -4.5 };
    let start_day = day_start_utc(entry_time);
    let end_day = day_start_utc(exit_time);
    let mut total_days: i64 = 0;
    let mut t = start_day + 86_400;
    while t <= end_day {
        let day = utc_weekday(t);
        if day == 4 {
            total_days += 3;
        } else if matches!(day, 1 | 2 | 3 | 5) {
            total_days += 1;
        }
        t += 86_400;
    }
    ((total_days as f64) * daily_rate * lot_size * 100.0).round() / 100.0
}

fn get_last_structure_price(
    entry_time: i64,
    structures: &[StructureEvent],
    target_type: &str,
) -> Option<f64> {
    let mut price = None;
    for event in structures {
        if event.time > entry_time {
            break;
        }
        if event.event_type.eq_ignore_ascii_case(target_type) {
            price = Some(event.price);
        }
    }
    price
}

/// Exact port of simulateTrailingSLTPForMode ("original" | "liquidity") in replay-engine.ts.
pub fn simulate_trailing_sltp_for_mode(
    trade: &ReplayTrade,
    candles: &[ReplayCandle],
    current_candle_time: i64,
    structures: &[StructureEvent],
    params: &StrategyParams,
    execution_mode: &str,
) -> TrailingSimResult {
    let is_liquidity = execution_mode == "liquidity";
    let entry_price = trade.entry_price.unwrap_or(0.0);
    let entry_time = trade.entry_time.unwrap_or(0);
    let is_buy = trade.trade_type.eq_ignore_ascii_case("BUY");

    let ratio = if params.use_price_ratio_scaling
        && params.base_reference_price > 0.0
        && entry_price > 0.0
    {
        entry_price / params.base_reference_price
    } else {
        1.0
    };
    let base_lot = if params.lot_override > 0.0 {
        params.lot_override
    } else {
        get_actual_lot_size(trade)
    };
    let lot_size = if params.use_price_ratio_scaling {
        ((base_lot / ratio) * 100.0).round().max(1.0) / 100.0
    } else {
        base_lot
    };

    let trailing_distance = params.trailing_distance * ratio;
    let tp_trigger = params.tp_trigger * ratio;
    let tp_expansion = params.tp_ekspansi * ratio;
    let breakeven_trigger = params.breakeven_trigger * ratio;
    let breakeven_buffer = params.breakeven_buffer * ratio;
    let initial_tp_dist = params.initial_tp_dist * ratio;
    let sl_safety_buffer = params.sl_safety_buffer * ratio;
    let min_sl_dist = params.min_sl_dist * ratio;
    let max_sl_dist = params.max_sl_dist * ratio;

    let (initial_sl, initial_tp): (f64, Option<f64>) = if params.use_atr_sltp {
        if let Some(atr) = calculate_atr(candles, entry_time, params.atr_period).filter(|a| *a > 0.0) {
            if is_buy {
                (
                    entry_price - atr * params.atr_sl_multiplier,
                    Some(entry_price + atr * params.atr_tp_multiplier),
                )
            } else {
                (
                    entry_price + atr * params.atr_sl_multiplier,
                    Some(entry_price - atr * params.atr_tp_multiplier),
                )
            }
        } else {
            let dist = trailing_distance.max(min_sl_dist).min(max_sl_dist);
            let tp_d = if initial_tp_dist != 0.0 { initial_tp_dist } else { 30.0 * ratio };
            if is_buy {
                (entry_price - dist, Some(entry_price + tp_d))
            } else {
                (entry_price + dist, Some(entry_price - tp_d))
            }
        }
    } else {
        let structural_sl = if is_buy {
            get_last_structure_price(entry_time, structures, "LL")
                .or(trade.sl)
                .unwrap_or(entry_price - trailing_distance)
        } else {
            get_last_structure_price(entry_time, structures, "HH")
                .or(trade.sl)
                .unwrap_or(entry_price + trailing_distance)
        };
        let buffered_sl = if is_buy {
            structural_sl - sl_safety_buffer
        } else {
            structural_sl + sl_safety_buffer
        };
        let dist = (entry_price - buffered_sl).abs().max(min_sl_dist).min(max_sl_dist);
        let init_sl = if is_buy {
            entry_price - dist
        } else {
            entry_price + dist
        };
        let init_tp = if initial_tp_dist > 0.0 {
            Some(if is_buy {
                entry_price + initial_tp_dist
            } else {
                entry_price - initial_tp_dist
            })
        } else {
            trade.tp.or(Some(if is_buy {
                entry_price + 30.0 * ratio
            } else {
                entry_price - 30.0 * ratio
            }))
        };
        (init_sl, init_tp)
    };

    let mut current_sl = initial_sl;
    let mut current_tp = initial_tp;
    let mut sl_history = vec![initial_sl];
    let mut tp_history = initial_tp.into_iter().collect::<Vec<f64>>();

    let start_idx = candles.partition_point(|c| c.time < entry_time);
    let end_idx = candles.partition_point(|c| c.time <= current_candle_time);

    let mut expansion_count = 0usize;
    let mut be_triggered = false;
    let mut is_closed = false;
    let mut exit_price = None;
    let mut exit_time = None;
    let mut close_reason = None;
    let mut max_favorable_points = 0i64;
    let mut max_adverse_points = 0i64;
    let mut protection_activated_time = None;

    for candle in &candles[start_idx..end_idx] {
        let price = candle.close;
        let favorable = if is_buy {
            ((candle.high - entry_price) * 100.0).max(0.0)
        } else {
            ((entry_price - candle.low) * 100.0).max(0.0)
        };
        let adverse = if is_buy {
            ((entry_price - candle.low) * 100.0).max(0.0)
        } else {
            ((candle.high - entry_price) * 100.0).max(0.0)
        };
        max_favorable_points = max_favorable_points.max(favorable.round() as i64);
        max_adverse_points = max_adverse_points.max(adverse.round() as i64);

        // 24h force close at candle.open (exact TS behavior)
        if params.force_24h_close && candle.time - entry_time >= 86_400 {
            is_closed = true;
            exit_price = Some(candle.open);
            exit_time = Some(candle.time);
            close_reason = Some("24H_FORCE".to_string());
            break;
        }

        // Dynamic TP expansion (disabled in liquidity mode)
        if !is_liquidity {
            let can_expand = params.max_ekspansi == 0 || expansion_count < params.max_ekspansi;
            if let Some(tp_val) = current_tp {
                if is_buy && can_expand && tp_val - candle.open <= tp_trigger {
                    let expanded_tp = candle.open + tp_expansion;
                    if expanded_tp > tp_val {
                        current_tp = Some(expanded_tp);
                        expansion_count += 1;
                        tp_history.push(expanded_tp);
                    }
                } else if !is_buy && can_expand && candle.open - tp_val <= tp_trigger {
                    let expanded_tp = candle.open - tp_expansion;
                    if expanded_tp < tp_val {
                        current_tp = Some(expanded_tp);
                        expansion_count += 1;
                        tp_history.push(expanded_tp);
                    }
                }
            }
        }

        // Profit target exit in USD (disabled in liquidity mode)
        if !is_liquidity && params.enable_profit_target_exit && params.profit_target_exit_usd > 0.0 {
            let floating = if is_buy {
                (candle.high - entry_price) * lot_size * 100.0
            } else {
                (entry_price - candle.low) * lot_size * 100.0
            };
            if floating >= params.profit_target_exit_usd {
                let raw_exit = if is_buy {
                    entry_price + params.profit_target_exit_usd / (lot_size * 100.0)
                } else {
                    entry_price - params.profit_target_exit_usd / (lot_size * 100.0)
                };
                is_closed = true;
                exit_price = Some((raw_exit * 100.0).round() / 100.0);
                exit_time = Some(candle.time);
                close_reason = Some("PROFIT_TARGET".to_string());
                break;
            }
        }

        if is_buy {
            let hit_sl = candle.low <= current_sl;
            let hit_tp = !is_liquidity && current_tp.is_some_and(|tp_val| candle.high >= tp_val);
            if hit_sl || hit_tp {
                is_closed = true;
                exit_price = Some(if hit_sl { current_sl } else { current_tp.unwrap_or(price) });
                exit_time = Some(candle.time);
                close_reason = Some(if hit_sl { "SL" } else { "TP" }.to_string());
                break;
            }
            if params.enable_breakeven && candle.high - entry_price >= breakeven_trigger {
                be_triggered = true;
                if protection_activated_time.is_none() {
                    protection_activated_time = Some(candle.time);
                }
            }
            let mut next_sl = (entry_price - trailing_distance)
                .max((price - 1.5).min(price - trailing_distance));
            if be_triggered {
                next_sl = next_sl.max(entry_price + breakeven_buffer);
            }
            next_sl = current_sl.max(next_sl);
            if (next_sl - current_sl).abs() >= 0.1 {
                current_sl = next_sl;
                if sl_history.last().is_some_and(|last| (next_sl - last).abs() >= 2.0) {
                    sl_history.push(next_sl);
                }
            }
        } else {
            let spread = candle.spread.filter(|s| *s > 0.0).map(|s| s * 0.01).unwrap_or(0.04);
            let normal_spread = spread.min(0.6);
            let ask_high = (candle.open + spread).max(candle.high + normal_spread);
            let ask_low = candle.low + normal_spread;
            let hit_sl = ask_high >= current_sl;
            let hit_tp = !is_liquidity && current_tp.is_some_and(|tp_val| ask_low <= tp_val);
            if hit_sl || hit_tp {
                is_closed = true;
                exit_price = Some(if hit_sl { current_sl } else { current_tp.unwrap_or(price) });
                exit_time = Some(candle.time);
                close_reason = Some(if hit_sl { "SL" } else { "TP" }.to_string());
                break;
            }
            if params.enable_breakeven && entry_price - candle.low >= breakeven_trigger {
                be_triggered = true;
                if protection_activated_time.is_none() {
                    protection_activated_time = Some(candle.time);
                }
            }
            let mut next_sl = (price + 1.5)
                .max((entry_price + trailing_distance).min(price + trailing_distance));
            if be_triggered {
                next_sl = next_sl.min(entry_price - breakeven_buffer);
            }
            next_sl = current_sl.min(next_sl);
            if (next_sl - current_sl).abs() >= 0.1 {
                current_sl = next_sl;
                if sl_history.last().is_some_and(|last| (next_sl - last).abs() >= 2.0) {
                    sl_history.push(next_sl);
                }
            }
        }
    }

    if sl_history.last().is_some_and(|last| (current_sl - last).abs() > 0.01) {
        sl_history.push(current_sl);
    }
    if let (Some(tp_val), Some(last_tp)) = (current_tp, tp_history.last()) {
        if (tp_val - last_tp).abs() > 0.01 {
            tp_history.push(tp_val);
        }
    }

    TrailingSimResult {
        initial_sl,
        initial_tp,
        sl: current_sl,
        tp: current_tp,
        sl_history,
        tp_history,
        close_reason,
        be_triggered,
        is_closed_simulated: is_closed,
        exit_price_simulated: exit_price,
        exit_time_simulated: exit_time,
        protection_activated_time,
        expansion_count,
        max_favorable_points,
        max_adverse_points,
    }
}

pub fn simulate_trailing_sltp_original(
    trade: &ReplayTrade,
    candles: &[ReplayCandle],
    current_candle_time: i64,
    structures: &[StructureEvent],
    params: &StrategyParams,
) -> TrailingSimResult {
    simulate_trailing_sltp_for_mode(trade, candles, current_candle_time, structures, params, "original")
}

/// Process executed + rejected trades at current playhead for Original, Three-Brain, or Liquidity mode.
pub fn process_trades_for_playhead(
    executed_trades: &[ReplayTrade],
    rejected_trades: &[ReplayTrade],
    candle: &ReplayCandle,
    candles: &[ReplayCandle],
    structures: &[StructureEvent],
    strategy: &StrategyParams,
    contract_size: f64,
    execution_mode: &str,
    three_brain_config: &ThreeBrainConfig,
) -> (TradeStats, Vec<ActivePositionItem>) {
    let mut stats = TradeStats::default();
    let mut positions: Vec<ActivePositionItem> = Vec::new();

    for t in rejected_trades {
        let entry_ts = t.entry_time.unwrap_or(0);
        if entry_ts > candle.time {
            continue;
        }
        stats.rejected += 1;
        positions.push(ActivePositionItem {
            ticket: t.ticket,
            trade_type: t.trade_type.to_uppercase(),
            entry_time: entry_ts,
            exit_time: None,
            lot_size: t.lot_size.unwrap_or(0.0),
            entry_price: t.entry_price.unwrap_or(0.0),
            current_price: candle.close,
            sl: None,
            tp: None,
            original_sl: None,
            original_tp: None,
            sl_history: Vec::new(),
            tp_history: Vec::new(),
            expansion_count: 0,
            is_be_active: false,
            protection_activated_time: None,
            max_favorable_points: 0,
            max_adverse_points: 0,
            status: "Rejected".to_string(),
            close_reason: None,
            net_profit: 0.0,
            is_closed: false,
            is_rejected: true,
            reject_reason: t.reject_reason.clone(),
        });
    }

    for t in executed_trades {
        let entry_ts = t.entry_time.unwrap_or(0);
        if entry_ts > candle.time {
            continue;
        }
        stats.total += 1;

        let entry_price = t.entry_price.unwrap_or(0.0);
        let is_buy = t.trade_type.eq_ignore_ascii_case("BUY");
        let actual_lot = get_actual_lot_size(t);
        let has_custom_lot = strategy.lot_override > 0.0;
        let base_lot = if has_custom_lot {
            strategy.lot_override
        } else {
            actual_lot
        };
        let ratio = if strategy.use_price_ratio_scaling
            && strategy.base_reference_price > 0.0
            && entry_price > 0.0
        {
            entry_price / strategy.base_reference_price
        } else {
            1.0
        };
        let lot_size = if has_custom_lot && strategy.use_price_ratio_scaling {
            ((base_lot / ratio) * 100.0).round().max(1.0) / 100.0
        } else {
            base_lot
        };

        let dyn_levels = match execution_mode {
            "three-brain" => simulate_three_brain_trade_outcome(
                t,
                candles,
                structures,
                strategy,
                candle.time,
                three_brain_config,
            ),
            "liquidity" => simulate_trailing_sltp_for_mode(
                t,
                candles,
                candle.time,
                structures,
                strategy,
                "liquidity",
            ),
            _ => simulate_trailing_sltp_original(t, candles, candle.time, structures, strategy),
        };
        let is_closed = dyn_levels.is_closed_simulated;
        let exit_price = if is_closed {
            dyn_levels.exit_price_simulated.unwrap_or(entry_price)
        } else {
            candle.close
        };
        let exit_ts = if is_closed {
            dyn_levels.exit_time_simulated
        } else {
            None
        };

        // Strict Net_Profit = Gross + Swap - Commission
        let commission = t.commission.unwrap_or(0.0);
        let swap = match t.swap {
            Some(s) if s != 0.0 => s,
            _ => calculate_trade_swap(entry_ts, exit_ts.unwrap_or(candle.time), lot_size, is_buy),
        };
        let gross = if is_buy {
            (exit_price - entry_price) * lot_size * contract_size
        } else {
            (entry_price - exit_price) * lot_size * contract_size
        };
        let net_profit = if is_closed {
            ((gross - commission + swap) * 100.0).round() / 100.0
        } else {
            ((gross + swap) * 100.0).round() / 100.0
        };

        stats.running_net_profit += net_profit;
        if is_closed {
            if net_profit > 0.0 {
                stats.wins += 1;
            } else if net_profit < 0.0 {
                stats.losses += 1;
            }
        }

        let is_tp_expanded = dyn_levels
            .tp
            .zip(dyn_levels.initial_tp)
            .is_some_and(|(cur, init)| (cur - init).abs() > 0.01);
        let is_sl_trailing = (dyn_levels.sl - dyn_levels.initial_sl).abs() > 0.01;

        let is_three_brain_exit = matches!(
            dyn_levels.close_reason.as_deref(),
            Some("THREE_BRAIN_EXIT") | Some("THREE_BRAIN_LOCK_EXIT")
        );
        if is_closed && is_three_brain_exit {
            stats.three_brain_exits += 1;
        }

        let status = if is_closed {
            match dyn_levels.close_reason.as_deref() {
                Some("24H_FORCE") => "Closed (24h)",
                Some("PROFIT_TARGET") => "Closed (Target USD)",
                Some("MANUAL") => "Closed (Manual)",
                Some("THREE_BRAIN_EXIT") | Some("THREE_BRAIN_LOCK_EXIT") => "Closed (Otak 3)",
                Some("TP") => "Closed (TP)",
                Some("SL") => "Closed (SL)",
                _ => "Closed",
            }
        } else if dyn_levels.be_triggered && is_tp_expanded {
            "BE + TP Expanded"
        } else if dyn_levels.be_triggered {
            "Break-Even"
        } else if is_tp_expanded {
            "TP Expanded"
        } else if is_sl_trailing {
            "Trailing"
        } else {
            "Normal"
        };

        positions.push(ActivePositionItem {
            ticket: t.ticket,
            trade_type: t.trade_type.to_uppercase(),
            entry_time: entry_ts,
            exit_time: exit_ts,
            lot_size,
            entry_price,
            current_price: exit_price,
            sl: Some(dyn_levels.sl),
            tp: dyn_levels.tp,
            original_sl: Some(dyn_levels.initial_sl),
            original_tp: dyn_levels.initial_tp,
            sl_history: dyn_levels.sl_history,
            tp_history: dyn_levels.tp_history,
            expansion_count: dyn_levels.expansion_count,
            is_be_active: dyn_levels.be_triggered,
            protection_activated_time: dyn_levels.protection_activated_time,
            max_favorable_points: dyn_levels.max_favorable_points,
            max_adverse_points: dyn_levels.max_adverse_points,
            status: status.to_string(),
            close_reason: dyn_levels.close_reason,
            net_profit,
            is_closed,
            is_rejected: false,
            reject_reason: None,
        });
    }

    positions.sort_by(|a, b| b.entry_time.cmp(&a.entry_time));
    (stats, positions)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn swap_uses_thursday_triple_rollover() {
        // 2023-11-15 (Wed) 12:00 UTC -> 2023-11-16 (Thu) 12:00 UTC = 1 rollover on Thu = 3 days
        let entry = 1700049600;
        let exit = 1700136000;
        let buy_swap = calculate_trade_swap(entry, exit, 0.1, true);
        let sell_swap = calculate_trade_swap(entry, exit, 0.1, false);
        assert!((buy_swap - (-3.75)).abs() < 1e-6); // 3 * -12.5 * 0.1
        assert!((sell_swap - (-1.35)).abs() < 1e-6); // 3 * -4.5 * 0.1
    }

    #[test]
    fn original_trailing_tp_expansion_and_24h_force_at_open() {
        let candles = vec![
            ReplayCandle { time: 1700000000, open: 2000.0, high: 2005.0, low: 1998.0, close: 2002.0, volume: None, ema200: None, spread: Some(4.0) },
            ReplayCandle { time: 1700000900, open: 2022.0, high: 2025.0, low: 2020.0, close: 2024.0, volume: None, ema200: None, spread: Some(4.0) },
            ReplayCandle { time: 1700086400, open: 2026.0, high: 2030.0, low: 2025.0, close: 2028.0, volume: None, ema200: None, spread: Some(4.0) },
        ];
        let trade = ReplayTrade {
            ticket: 1,
            trade_type: "BUY".into(),
            entry_time: Some(1700000000),
            exit_time: None,
            entry_price: Some(2000.0),
            exit_price: None,
            sl: Some(1980.0),
            tp: Some(2030.0),
            lot_size: Some(0.05),
            spread_cost: None,
            commission: None,
            swap: None,
            net_profit: None,
            session: "CHOCH".into(),
            reject_reason: None,
            status: None,
        };
        let params = StrategyParams {
            use_price_ratio_scaling: false,
            tp_trigger: 10.0,
            tp_ekspansi: 20.0,
            initial_tp_dist: 30.0,
            force_24h_close: true,
            ..Default::default()
        };
        let res = simulate_trailing_sltp_original(&trade, &candles, 1700086400, &[], &params);
        assert_eq!(res.expansion_count, 1);
        assert_eq!(res.tp, Some(2042.0)); // 2022 + 20
        assert!(res.is_closed_simulated);
        assert_eq!(res.close_reason.as_deref(), Some("24H_FORCE"));
        assert_eq!(res.exit_price_simulated, Some(2026.0)); // closed at candle.open!
    }

    #[test]
    fn profit_target_exit_usd_closes_cleanly() {
        let candles = vec![
            ReplayCandle { time: 1700000000, open: 2000.0, high: 2050.0, low: 1999.0, close: 2040.0, volume: None, ema200: None, spread: Some(4.0) },
        ];
        let trade = ReplayTrade {
            ticket: 2,
            trade_type: "BUY".into(),
            entry_time: Some(1700000000),
            exit_time: None,
            entry_price: Some(2000.0),
            exit_price: None,
            sl: Some(1980.0),
            tp: Some(2100.0),
            lot_size: Some(0.1),
            spread_cost: None,
            commission: None,
            swap: None,
            net_profit: None,
            session: "BOS".into(),
            reject_reason: None,
            status: None,
        };
        let params = StrategyParams {
            use_price_ratio_scaling: false,
            lot_override: 0.1,
            enable_profit_target_exit: true,
            profit_target_exit_usd: 300.0,
            initial_tp_dist: 100.0,
            ..Default::default()
        };
        let res = simulate_trailing_sltp_original(&trade, &candles, 1700000000, &[], &params);
        assert!(res.is_closed_simulated);
        assert_eq!(res.close_reason.as_deref(), Some("PROFIT_TARGET"));
        assert_eq!(res.exit_price_simulated, Some(2030.0)); // 2000 + 300 / (0.1 * 100)
    }
}
