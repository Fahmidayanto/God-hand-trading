use serde::{Deserialize, Serialize};

use crate::engine::continuation_strength::{
    evaluate_continuation_strength, ContinuationState, ContinuationStrengthConfig,
};
use crate::engine::replay_math::{
    calculate_atr, get_actual_lot_size, simulate_trailing_sltp_original,
};
use crate::types::{ReplayCandle, ReplayTrade, StrategyParams, StructureEvent, TrailingSimResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ThreeBrainAction {
    Hold,
    ExtendTp,
    TightenSl,
    LockProfit,
    FullExit,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ThreeBrainConfig {
    pub weak_score_threshold: i32,
    pub adverse_confirmation_candles: usize,
    pub minimum_exit_net_profit: f64,
    pub require_adverse_structure: bool,
    pub minimum_confidence: i32,
    pub profit_giveback_trigger: f64,
    pub tighten_lock_ratio: f64,
    pub profit_lock_ratio: f64,
    pub protection_cooldown_candles: usize,
}

impl Default for ThreeBrainConfig {
    fn default() -> Self {
        Self {
            weak_score_threshold: 35,
            adverse_confirmation_candles: 3,
            minimum_exit_net_profit: 120.0,
            require_adverse_structure: true,
            minimum_confidence: 0,
            profit_giveback_trigger: 0.3,
            tighten_lock_ratio: 0.4,
            profit_lock_ratio: 0.7,
            protection_cooldown_candles: 2,
        }
    }
}

pub fn decide_three_brain_action(
    state: ContinuationState,
    confidence: i32,
    minimum_confidence: i32,
    protected_position: bool,
    floating_net_profit: f64,
    profit_giveback_ratio: f64,
    profit_giveback_trigger: f64,
    minimum_exit_net_profit: f64,
) -> ThreeBrainAction {
    if confidence < minimum_confidence {
        return ThreeBrainAction::Hold;
    }
    if state == ContinuationState::StrongContinuation {
        return ThreeBrainAction::ExtendTp;
    }
    if matches!(state, ContinuationState::HealthyPullback | ContinuationState::Uncertain)
        || !protected_position
    {
        return ThreeBrainAction::Hold;
    }
    if state == ContinuationState::ReversalConfirmed && floating_net_profit >= minimum_exit_net_profit
    {
        return ThreeBrainAction::FullExit;
    }
    if state == ContinuationState::MomentumExhaustion
        && profit_giveback_ratio >= profit_giveback_trigger
    {
        return ThreeBrainAction::LockProfit;
    }
    if state == ContinuationState::MomentumExhaustion {
        return ThreeBrainAction::TightenSl;
    }
    ThreeBrainAction::Hold
}

fn get_latest_m15_structure(
    candle_time: i64,
    structures: &[StructureEvent],
) -> Option<&StructureEvent> {
    structures
        .iter()
        .rev()
        .find(|e| e.time <= candle_time && (e.timeframe.is_empty() || e.timeframe.eq_ignore_ascii_case("M15")))
}

fn get_structure_alignment(direction: &str, latest: Option<&StructureEvent>) -> bool {
    let Some(ev) = latest else {
        return false;
    };
    let sd = format!("{} {}", ev.direction, ev.event_type).to_uppercase();
    if direction.contains("BUY") {
        sd.contains("BULL") || sd.contains("BUY")
    } else {
        sd.contains("BEAR") || sd.contains("SELL")
    }
}

fn get_effective_lot_size(trade: &ReplayTrade, params: &StrategyParams) -> f64 {
    let entry_price = trade.entry_price.unwrap_or(0.0);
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
    if params.use_price_ratio_scaling {
        ((base_lot / ratio) * 100.0).round().max(1.0) / 100.0
    } else {
        base_lot
    }
}

/// Exact port of simulateThreeBrainTradeOutcome in three-brain-engine.ts.
pub fn simulate_three_brain_trade_outcome(
    trade: &ReplayTrade,
    candles: &[ReplayCandle],
    structures: &[StructureEvent],
    params: &StrategyParams,
    current_candle_time: i64,
    config: &ThreeBrainConfig,
) -> TrailingSimResult {
    let baseline =
        simulate_trailing_sltp_original(trade, candles, current_candle_time, structures, params);
    let limit_time = baseline.exit_time_simulated.unwrap_or(current_candle_time);

    let entry_price = trade.entry_price.unwrap_or(0.0);
    let entry_time = trade.entry_time.unwrap_or(0);
    let lot_size = get_effective_lot_size(trade, params);
    let ratio = if params.use_price_ratio_scaling
        && params.base_reference_price > 0.0
        && entry_price > 0.0
    {
        entry_price / params.base_reference_price
    } else {
        1.0
    };
    let be_trigger = params.breakeven_trigger * ratio;
    let direction = trade.trade_type.to_uppercase();
    let is_buy = direction.contains("BUY");
    let start_idx = candles.partition_point(|c| c.time < entry_time);
    let cont_cfg = ContinuationStrengthConfig::default();
    let history_lookback = 20usize
        .max(cont_cfg.momentum_lookback)
        .max(cont_cfg.ema_slope_lookback)
        .max(cont_cfg.volume_lookback);
    let atr_period = params.atr_period.max(1);

    let mut adverse_confirmations = 0usize;
    let mut adaptive_stop = baseline.initial_sl;
    let mut last_protection_idx: isize = -2;
    let mut max_floating = 0.0f64;

    for idx in start_idx..candles.len() {
        let candle = &candles[idx];
        if if baseline.is_closed_simulated {
            candle.time >= limit_time
        } else {
            candle.time > limit_time
        } {
            break;
        }

        let stop_hit = if is_buy {
            candle.low <= adaptive_stop
        } else {
            candle.high >= adaptive_stop
        };
        if stop_hit && (adaptive_stop - baseline.initial_sl).abs() > f64::EPSILON {
            let mut sl_hist = baseline.sl_history.clone();
            sl_hist.push(adaptive_stop);
            return TrailingSimResult {
                sl: adaptive_stop,
                sl_history: sl_hist,
                close_reason: Some("THREE_BRAIN_LOCK_EXIT".to_string()),
                is_closed_simulated: true,
                exit_price_simulated: Some(adaptive_stop),
                exit_time_simulated: Some(candle.time),
                ..baseline
            };
        }

        let latest_st = get_latest_m15_structure(candle.time, structures);
        let st_aligned = get_structure_alignment(&direction, latest_st);
        let prev_start = idx.saturating_sub(history_lookback);
        let prev_candles = &candles[prev_start..idx];
        let atr = calculate_atr(candles, candle.time, atr_period);
        let cont = evaluate_continuation_strength(
            &direction,
            entry_price,
            candle,
            prev_candles,
            atr,
            latest_st,
            &cont_cfg,
        );

        let floating = (if is_buy {
            candle.close - entry_price
        } else {
            entry_price - candle.close
        }) * lot_size
            * 100.0;
        if floating > max_floating {
            max_floating = floating;
        }
        let giveback = (max_floating - floating).max(0.0);
        let giveback_ratio = if max_floating > 0.0 {
            giveback / max_floating
        } else {
            0.0
        };
        let protected = params.enable_breakeven
            && (if is_buy {
                candle.high - entry_price
            } else {
                entry_price - candle.low
            }) >= be_trigger;

        let is_weak = cont.score < config.weak_score_threshold;
        let reversal_evidence =
            cont.state == ContinuationState::ReversalConfirmed || is_weak;
        let is_adverse = reversal_evidence && (!config.require_adverse_structure || !st_aligned);
        adverse_confirmations = if is_adverse {
            adverse_confirmations + 1
        } else {
            0
        };

        let confirmed_state = if adverse_confirmations >= config.adverse_confirmation_candles.max(1)
        {
            ContinuationState::ReversalConfirmed
        } else if cont.state == ContinuationState::ReversalConfirmed {
            ContinuationState::MomentumExhaustion
        } else {
            cont.state
        };

        let mut action = decide_three_brain_action(
            confirmed_state,
            cont.confidence,
            config.minimum_confidence,
            protected,
            floating,
            giveback_ratio,
            config.profit_giveback_trigger,
            config.minimum_exit_net_profit,
        );

        if matches!(action, ThreeBrainAction::TightenSl | ThreeBrainAction::LockProfit)
            && (idx as isize - last_protection_idx) < (config.protection_cooldown_candles as isize)
        {
            action = ThreeBrainAction::Hold;
        }

        if matches!(action, ThreeBrainAction::TightenSl | ThreeBrainAction::LockProfit) {
            let lock_ratio = if action == ThreeBrainAction::LockProfit {
                config.profit_lock_ratio
            } else {
                config.tighten_lock_ratio
            };
            let lock_dist = max_floating * lock_ratio / (lot_size * 100.0);
            let next_stop = if is_buy {
                entry_price + lock_dist
            } else {
                entry_price - lock_dist
            };
            adaptive_stop = if is_buy {
                adaptive_stop.max(next_stop)
            } else {
                adaptive_stop.min(next_stop)
            };
            last_protection_idx = idx as isize;
        }

        if action == ThreeBrainAction::FullExit {
            return TrailingSimResult {
                close_reason: Some("THREE_BRAIN_EXIT".to_string()),
                is_closed_simulated: true,
                exit_price_simulated: Some(candle.close),
                exit_time_simulated: Some(candle.time),
                ..baseline
            };
        }
    }

    if !baseline.is_closed_simulated
        && (adaptive_stop - baseline.initial_sl).abs() > f64::EPSILON
    {
        let tighter_sl = if is_buy {
            baseline.sl.max(adaptive_stop)
        } else {
            baseline.sl.min(adaptive_stop)
        };
        if (tighter_sl - baseline.sl).abs() > f64::EPSILON {
            let mut sl_hist = baseline.sl_history.clone();
            if sl_hist
                .last()
                .is_some_and(|last| (tighter_sl - last).abs() >= 0.01)
            {
                sl_hist.push(tighter_sl);
            }
            return TrailingSimResult {
                sl: tighter_sl,
                sl_history: sl_hist,
                ..baseline
            };
        }
    }

    baseline
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_full_exit_while_baseline_still_open() {
        let base_t = 1_700_000_000i64;
        let trade = ReplayTrade {
            ticket: 1,
            trade_type: "BUY".to_string(),
            entry_time: Some(base_t),
            exit_time: None,
            entry_price: Some(2000.0),
            exit_price: None,
            sl: Some(1970.0),
            tp: Some(2100.0),
            lot_size: Some(0.10),
            spread_cost: None,
            commission: None,
            swap: None,
            net_profit: None,
            session: "NY".to_string(),
            reject_reason: None,
            status: None,
        };
        // Strong rally first (protected + floating >= min exit), then sharp reversal candles
        let candles = vec![
            ReplayCandle { time: base_t, open: 2000.0, high: 2025.0, low: 1999.0, close: 2020.0, volume: Some(100.0), ema200: Some(1990.0), spread: Some(2.0) },
            ReplayCandle { time: base_t + 900, open: 2020.0, high: 2030.0, low: 2018.0, close: 2028.0, volume: Some(120.0), ema200: Some(1990.0), spread: Some(2.0) },
            ReplayCandle { time: base_t + 1800, open: 2028.0, high: 2029.0, low: 2012.0, close: 2014.0, volume: Some(200.0), ema200: Some(1990.0), spread: Some(2.0) },
            ReplayCandle { time: base_t + 2700, open: 2014.0, high: 2016.0, low: 2008.0, close: 2010.0, volume: Some(220.0), ema200: Some(1990.0), spread: Some(2.0) },
            ReplayCandle { time: base_t + 3600, open: 2010.0, high: 2012.0, low: 2005.0, close: 2007.0, volume: Some(250.0), ema200: Some(1990.0), spread: Some(2.0) },
        ];
        let mut params = StrategyParams::default();
        params.use_price_ratio_scaling = false;
        params.lot_override = 0.20;
        params.initial_tp_dist = 100.0;
        params.trailing_distance = 50.0;
        params.max_sl_dist = 50.0;
        params.breakeven_trigger = 10.0;
        params.enable_breakeven = true;
        params.force_24h_close = false;

        let mut cfg = ThreeBrainConfig::default();
        cfg.weak_score_threshold = 100; // force adverse evaluation on every bar
        cfg.adverse_confirmation_candles = 2;
        cfg.require_adverse_structure = false;
        cfg.minimum_exit_net_profit = 50.0;

        let last_t = base_t + 3600;
        let baseline = simulate_trailing_sltp_original(&trade, &candles, last_t, &[], &params);
        assert!(!baseline.is_closed_simulated, "baseline should still be open");

        let tb = simulate_three_brain_trade_outcome(&trade, &candles, &[], &params, last_t, &cfg);
        assert!(tb.is_closed_simulated, "three-brain must exit while baseline is still open");
        assert!(matches!(
            tb.close_reason.as_deref(),
            Some("THREE_BRAIN_EXIT") | Some("THREE_BRAIN_LOCK_EXIT")
        ));
    }

    #[test]
    fn action_decision_matches_ts() {
        assert_eq!(
            decide_three_brain_action(
                ContinuationState::StrongContinuation, 80, 0, false, 10.0, 0.0, 0.3, 120.0
            ),
            ThreeBrainAction::ExtendTp
        );
        assert_eq!(
            decide_three_brain_action(
                ContinuationState::ReversalConfirmed, 80, 0, true, 150.0, 0.2, 0.3, 120.0
            ),
            ThreeBrainAction::FullExit
        );
        assert_eq!(
            decide_three_brain_action(
                ContinuationState::ReversalConfirmed, 80, 0, true, 50.0, 0.2, 0.3, 120.0
            ),
            ThreeBrainAction::Hold
        );
        assert_eq!(
            decide_three_brain_action(
                ContinuationState::MomentumExhaustion, 80, 0, true, 100.0, 0.4, 0.3, 120.0
            ),
            ThreeBrainAction::LockProfit
        );
        assert_eq!(
            decide_three_brain_action(
                ContinuationState::MomentumExhaustion, 80, 0, true, 100.0, 0.1, 0.3, 120.0
            ),
            ThreeBrainAction::TightenSl
        );
    }
}
