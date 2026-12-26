use std::collections::{HashMap, HashSet};

use crate::types::{
    get_timestamp_seconds, utc_hour, EntryFilterParams, ReplayCandle, ReplayData, ReplayTrade,
    StructureEvent,
};

#[derive(Debug, Clone, Default)]
pub struct PrecomputedStructureState {
    pub latest_type: String,
    pub latest_type_buy: String,
    pub latest_type_sell: String,
    pub bos_cycle_buy: usize,
    pub bos_cycle_sell: usize,
}

#[derive(Debug, Clone, Default)]
pub struct StructureInfo {
    pub latest_type: String,
    pub bos_cycle: usize,
    pub bos_cycle_buy: usize,
    pub bos_cycle_sell: usize,
}

pub fn precompute_structure_states(structures: &[StructureEvent]) -> Vec<PrecomputedStructureState> {
    let mut states = Vec::with_capacity(structures.len());
    let mut latest_type = String::new();
    let mut latest_type_buy = String::new();
    let mut latest_type_sell = String::new();
    let mut bos_cycle_buy = 0usize;
    let mut bos_cycle_sell = 0usize;
    let mut prev = PrecomputedStructureState::default();

    for event in structures {
        let is_m15 = event.timeframe.is_empty() || event.timeframe.eq_ignore_ascii_case("M15");
        if is_m15 {
            let tu = event.event_type.to_uppercase();
            let du = event.direction.to_uppercase();
            let is_bull = du.contains("BULL") || tu.contains("BULL");
            let is_bear = du.contains("BEAR") || tu.contains("BEAR");
            let is_neither = !is_bull && !is_bear;

            if tu.contains("CHOCH") {
                latest_type = "CHOCH".to_string();
                if is_bull || is_neither {
                    latest_type_buy = "CHOCH".to_string();
                    bos_cycle_buy = 0;
                }
                if is_bear || is_neither {
                    latest_type_sell = "CHOCH".to_string();
                    bos_cycle_sell = 0;
                }
            } else if tu.contains("BOS") {
                latest_type = "BOS".to_string();
                if is_bull || is_neither {
                    latest_type_buy = "BOS".to_string();
                    bos_cycle_buy += 1;
                }
                if is_bear || is_neither {
                    latest_type_sell = "BOS".to_string();
                    bos_cycle_sell += 1;
                }
            }

            let state = PrecomputedStructureState {
                latest_type: latest_type.clone(),
                latest_type_buy: latest_type_buy.clone(),
                latest_type_sell: latest_type_sell.clone(),
                bos_cycle_buy,
                bos_cycle_sell,
            };
            prev = state.clone();
            states.push(state);
        } else {
            states.push(prev.clone());
        }
    }

    states
}

pub fn find_last_candle_le(candles: &[ReplayCandle], entry_time: i64) -> Option<usize> {
    if candles.is_empty() {
        return None;
    }
    let idx = candles.partition_point(|c| c.time <= entry_time);
    if idx == 0 {
        None
    } else {
        Some(idx - 1)
    }
}

pub fn find_last_structure_le(structures: &[StructureEvent], entry_time: i64) -> Option<usize> {
    if structures.is_empty() {
        return None;
    }
    let idx = structures.partition_point(|s| s.time <= entry_time);
    if idx == 0 {
        None
    } else {
        Some(idx - 1)
    }
}

pub fn get_entry_structure_info_fast(
    entry_time: i64,
    structures: &[StructureEvent],
    states: &[PrecomputedStructureState],
    direction: &str,
) -> StructureInfo {
    if structures.is_empty() || states.is_empty() {
        return StructureInfo::default();
    }
    let Some(idx) = find_last_structure_le(structures, entry_time) else {
        return StructureInfo::default();
    };

    let mut state_idx: isize = idx as isize;
    while state_idx >= 0 {
        let tf = &structures[state_idx as usize].timeframe;
        if tf.is_empty() || tf.eq_ignore_ascii_case("M15") {
            break;
        }
        state_idx -= 1;
    }
    if state_idx < 0 {
        return StructureInfo::default();
    }

    let state = &states[state_idx as usize];
    let du = direction.to_uppercase();
    let is_sell = du.contains("SELL") || du.contains("BEAR");
    let is_buy = du.contains("BUY") || du.contains("BULL");

    let latest_type = if is_sell {
        if !state.latest_type_sell.is_empty() {
            state.latest_type_sell.clone()
        } else {
            state.latest_type.clone()
        }
    } else if is_buy {
        if !state.latest_type_buy.is_empty() {
            state.latest_type_buy.clone()
        } else {
            state.latest_type.clone()
        }
    } else {
        state.latest_type.clone()
    };
    let bos_cycle = if is_sell {
        state.bos_cycle_sell
    } else {
        state.bos_cycle_buy
    };

    StructureInfo {
        latest_type,
        bos_cycle,
        bos_cycle_buy: state.bos_cycle_buy,
        bos_cycle_sell: state.bos_cycle_sell,
    }
}

pub fn passes_ea_entry_filters(
    trade: &ReplayTrade,
    m15_candles: &[ReplayCandle],
    h1_candles: &[ReplayCandle],
    h4_candles: &[ReplayCandle],
    params: &EntryFilterParams,
) -> bool {
    let Some(entry_time) = trade.entry_time else {
        return false;
    };
    let is_buy = trade.trade_type.eq_ignore_ascii_case("BUY");
    let m15_idx = find_last_candle_le(m15_candles, entry_time);
    let m15_candle = m15_idx.and_then(|i| if i > 0 { m15_candles.get(i - 1) } else { None });
    let current_price = match trade.entry_price {
        Some(p) if p > 0.0 => p,
        _ => match m15_idx.and_then(|i| m15_candles.get(i)) {
            Some(c) if c.open != 0.0 => c.open,
            Some(c) => c.close,
            None => m15_candle.map(|c| c.close).unwrap_or(0.0),
        },
    };
    let h1_candle = find_last_candle_le(h1_candles, entry_time).and_then(|i| h1_candles.get(i));
    let h4_idx = find_last_candle_le(h4_candles, entry_time);
    let h4_candle = h4_idx.and_then(|i| h4_candles.get(i));

    if params.h1_ema200_filter && !h1_candles.is_empty() && current_price > 0.0 {
        if let Some(ema) = h1_candle.and_then(|c| c.ema200).filter(|e| *e > 0.0) {
            if if is_buy { current_price <= ema } else { current_price >= ema } {
                return false;
            }
        }
    }

    if params.h4_ema_filter && !h4_candles.is_empty() && current_price > 0.0 {
        if let Some(ema) = h4_candle.and_then(|c| c.ema200).filter(|e| *e > 0.0) {
            let gap_threshold = (ema * 0.0025).max(5.0);
            if if is_buy {
                current_price <= ema + gap_threshold
            } else {
                current_price >= ema - gap_threshold
            } {
                return false;
            }
        }
    }

    if params.ema_slope_filter {
        let prev_candle = m15_idx.and_then(|i| if i > 1 { m15_candles.get(i - 2) } else { None });
        let cur_ema = m15_candle.and_then(|c| c.ema200);
        let prev_ema = prev_candle.and_then(|c| c.ema200);
        match (cur_ema, prev_ema) {
            (Some(c), Some(p)) => {
                if if is_buy { c <= p } else { c >= p } {
                    return false;
                }
            }
            _ => return false,
        }
    }

    if params.body_ratio_filter {
        let Some(mc) = m15_candle else {
            return false;
        };
        let range = mc.high - mc.low;
        if range > 0.0 {
            let body_ratio = (mc.close - mc.open).abs() / range;
            let mut effective_min_body_ratio = 0.4;
            let h4_mom_candle = h4_idx.and_then(|i| if i >= 4 { h4_candles.get(i - 4) } else { None });
            if let (Some(hc), Some(hm)) = (h4_candle, h4_mom_candle) {
                if let Some(ema) = hc.ema200 {
                    let h4_gap_pct = ((hc.close - ema) / ema) * 100.0;
                    let h4_mom = hc.close - hm.close;
                    let aligned = if is_buy { h4_gap_pct > 0.0 } else { h4_gap_pct < 0.0 };
                    let mom_aligned = if is_buy { h4_mom > 2.0 } else { h4_mom < -2.0 };
                    let moderate = h4_gap_pct.abs() >= 0.5 && h4_gap_pct.abs() <= 1.8;
                    if moderate && aligned && mom_aligned {
                        effective_min_body_ratio = 0.15;
                    }
                }
            }
            if body_ratio < effective_min_body_ratio {
                return false;
            }
        }
    }

    if params.session_filter && utc_hour(entry_time) == 1 {
        return false;
    }

    true
}

pub fn get_replay_filter_reject_reason(
    trade: &ReplayTrade,
    structures: &[StructureEvent],
    m15_candles: &[ReplayCandle],
    h1_candles: &[ReplayCandle],
    h4_candles: &[ReplayCandle],
    params: &EntryFilterParams,
    states: &[PrecomputedStructureState],
) -> String {
    let Some(entry_time) = trade.entry_time else {
        return "Missing entry time".to_string();
    };

    let info = get_entry_structure_info_fast(entry_time, structures, states, &trade.trade_type);
    if info.latest_type == "CHOCH" && !params.entry_choch {
        return "CHoCH Filter (Disabled)".to_string();
    }
    if info.latest_type == "BOS" {
        if info.bos_cycle == 1 && !params.entry_bos {
            return "BOS 1 Filter (Disabled)".to_string();
        }
        if info.bos_cycle >= 2 && !params.entry_bos_cycle_2_plus {
            return "BOS 2+ Filter (Disabled)".to_string();
        }
        if params.max_bos_cycle > 0 && info.bos_cycle > params.max_bos_cycle {
            return format!("Max BOS Cycle Limit ({})", params.max_bos_cycle);
        }
    }

    let is_buy = trade.trade_type.eq_ignore_ascii_case("BUY");
    let m15_idx = find_last_candle_le(m15_candles, entry_time);
    let m15_candle = m15_idx.and_then(|i| if i > 0 { m15_candles.get(i - 1) } else { None });
    let current_price = match trade.entry_price {
        Some(p) if p > 0.0 => p,
        _ => match m15_idx.and_then(|i| m15_candles.get(i)) {
            Some(c) if c.open != 0.0 => c.open,
            Some(c) => c.close,
            None => m15_candle.map(|c| c.close).unwrap_or(0.0),
        },
    };
    let h1_candle = find_last_candle_le(h1_candles, entry_time).and_then(|i| h1_candles.get(i));
    let h4_candle = find_last_candle_le(h4_candles, entry_time).and_then(|i| h4_candles.get(i));

    if params.session_filter && utc_hour(entry_time) == 1 {
        return "Session Filter (01:00 UTC)".to_string();
    }
    if params.h1_ema200_filter && !h1_candles.is_empty() && current_price > 0.0 {
        if let Some(ema) = h1_candle.and_then(|c| c.ema200).filter(|e| *e > 0.0) {
            if if is_buy { current_price <= ema } else { current_price >= ema } {
                return "H1 EMA200 Filter".to_string();
            }
        }
    }
    if params.h4_ema_filter && !h4_candles.is_empty() && current_price > 0.0 {
        if let Some(ema) = h4_candle.and_then(|c| c.ema200).filter(|e| *e > 0.0) {
            let gap_threshold = (ema * 0.0025).max(5.0);
            if if is_buy {
                current_price <= ema + gap_threshold
            } else {
                current_price >= ema - gap_threshold
            } {
                return "H4 EMA Filter".to_string();
            }
        }
    }
    if params.ema_slope_filter {
        let prev_candle = m15_idx.and_then(|i| if i > 1 { m15_candles.get(i - 2) } else { None });
        let cur_ema = m15_candle.and_then(|c| c.ema200);
        let prev_ema = prev_candle.and_then(|c| c.ema200);
        let invalid = match (cur_ema, prev_ema) {
            (Some(c), Some(p)) => if is_buy { c <= p } else { c >= p },
            _ => true,
        };
        if invalid {
            return "EMA Slope Filter".to_string();
        }
    }
    if params.body_ratio_filter {
        let body_only = EntryFilterParams {
            h1_ema200_filter: false,
            h4_ema_filter: false,
            ema_slope_filter: false,
            session_filter: false,
            ..params.clone()
        };
        if !passes_ea_entry_filters(trade, m15_candles, h1_candles, h4_candles, &body_only) {
            return "Body Ratio Filter".to_string();
        }
    }
    if let Some(r) = trade.reject_reason.as_ref().filter(|s| !s.is_empty() && *s != "N/A") {
        return r.clone();
    }
    "Filter Rejection".to_string()
}

fn matches_structure_filter(info: &StructureInfo, params: &EntryFilterParams) -> bool {
    if info.latest_type == "CHOCH" {
        params.entry_choch
    } else if info.latest_type == "BOS" {
        if info.bos_cycle == 1 {
            params.entry_bos
        } else {
            info.bos_cycle >= 2
                && params.entry_bos_cycle_2_plus
                && (params.max_bos_cycle == 0 || info.bos_cycle <= params.max_bos_cycle)
        }
    } else {
        false
    }
}

/// Exact port of getProcessedReplayTrades in replay-engine.ts.
pub fn get_processed_replay_trades(
    data: &ReplayData,
    m15_candles: &[ReplayCandle],
    h1_candles: &[ReplayCandle],
    h4_candles: &[ReplayCandle],
    params: &EntryFilterParams,
    is_llm_active: bool,
) -> (Vec<ReplayTrade>, Vec<ReplayTrade>) {
    if is_llm_active {
        return (Vec::new(), Vec::new());
    }

    let states = precompute_structure_states(&data.structures);
    let candle_by_time: HashMap<i64, &ReplayCandle> =
        data.candles.iter().map(|c| (c.time, c)).collect();
    let mut seen_event_times = HashSet::new();
    let mut raw_candidates = Vec::new();

    for event in &data.structures {
        let tu = event.event_type.to_uppercase();
        let is_choch = tu.contains("CHOCH");
        let is_bos = tu.contains("BOS");
        if !is_choch && !is_bos {
            continue;
        }
        let event_seconds = get_timestamp_seconds(event.time);
        if event_seconds == 0 || !seen_event_times.insert(event_seconds) {
            continue;
        }
        let Some(candle) = candle_by_time.get(&event_seconds) else {
            continue;
        };
        let dir = event.direction.to_uppercase();
        if !dir.contains("BULL") && !dir.contains("BEAR") {
            continue;
        }
        let is_buy = dir.contains("BULL");
        let spread_points = candle.spread.filter(|s| *s > 0.0).unwrap_or(3.0);
        let entry_price = if is_buy {
            ((candle.close + spread_points * 0.01) * 100.0).round() / 100.0
        } else {
            candle.close
        };

        raw_candidates.push(ReplayTrade {
            ticket: 0,
            trade_type: if is_buy { "BUY".into() } else { "SELL".into() },
            status: Some("EXECUTED".into()),
            reject_reason: None,
            entry_price: Some(entry_price),
            exit_price: None,
            sl: None,
            tp: None,
            net_profit: None,
            session: if is_choch { "CHOCH".into() } else { "BOS".into() },
            entry_time: Some(event_seconds + 900),
            exit_time: None,
            lot_size: Some(0.01),
            spread_cost: None,
            commission: None,
            swap: None,
        });
    }

    let mut seen_buckets = HashSet::new();
    let mut all_candidates = Vec::new();
    for trade in raw_candidates {
        let Some(et) = trade.entry_time else { continue };
        let entry_time = get_timestamp_seconds(et);
        let bucket = ((entry_time as f64 / 900.0).round() as i64) * 900;
        let key = format!("{}_{}", trade.trade_type, bucket);
        if seen_buckets.insert(key) {
            let mut t = trade;
            t.entry_time = Some(entry_time);
            all_candidates.push(t);
        }
    }

    all_candidates.sort_by_key(|t| t.entry_time.unwrap_or(0));
    for (i, t) in all_candidates.iter_mut().enumerate() {
        t.ticket = (i + 1) as i64;
    }

    let mut executed = Vec::new();
    let mut rejected = Vec::new();
    for mut trade in all_candidates {
        let Some(et) = trade.entry_time else { continue };
        let info = get_entry_structure_info_fast(et, &data.structures, &states, &trade.trade_type);
        let ok = matches_structure_filter(&info, params)
            && passes_ea_entry_filters(&trade, m15_candles, h1_candles, h4_candles, params);
        if ok {
            trade.status = Some("EXECUTED".into());
            trade.reject_reason = None;
            executed.push(trade);
        } else {
            let reason = get_replay_filter_reject_reason(
                &trade,
                &data.structures,
                m15_candles,
                h1_candles,
                h4_candles,
                params,
                &states,
            );
            trade.status = Some("REJECTED".into());
            trade.reject_reason = Some(reason);
            rejected.push(trade);
        }
    }

    (executed, rejected)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bos_cycle_and_session_filter_match_ts() {
        let structures = vec![
            StructureEvent { time: 1000, event_type: "CHOCH".into(), direction: "BULLISH".into(), price: 2000.0, timeframe: "M15".into(), status: "".into(), previous_time: None, previous_price: None },
            StructureEvent { time: 2000, event_type: "BOS".into(), direction: "BULLISH".into(), price: 2010.0, timeframe: "M15".into(), status: "".into(), previous_time: None, previous_price: None },
            StructureEvent { time: 3000, event_type: "BOS".into(), direction: "BULLISH".into(), price: 2020.0, timeframe: "M15".into(), status: "".into(), previous_time: None, previous_price: None },
        ];
        let states = precompute_structure_states(&structures);
        let i0 = get_entry_structure_info_fast(1000, &structures, &states, "BUY");
        assert_eq!(i0.latest_type, "CHOCH");
        assert_eq!(i0.bos_cycle, 0);
        let i1 = get_entry_structure_info_fast(2000, &structures, &states, "BUY");
        assert_eq!(i1.latest_type, "BOS");
        assert_eq!(i1.bos_cycle, 1);
        let i2 = get_entry_structure_info_fast(3000, &structures, &states, "BUY");
        assert_eq!(i2.latest_type, "BOS");
        assert_eq!(i2.bos_cycle, 2);

        // 01:00 UTC session filter rejects trade
        let t = ReplayTrade {
            ticket: 1,
            trade_type: "BUY".into(),
            entry_time: Some(1700010000), // 2023-11-15 01:00:00 UTC
            exit_time: None,
            entry_price: Some(2000.0),
            exit_price: None,
            sl: None,
            tp: None,
            lot_size: Some(0.01),
            spread_cost: None,
            commission: None,
            swap: None,
            net_profit: None,
            session: "BOS".into(),
            reject_reason: None,
            status: None,
        };
        let params = EntryFilterParams {
            h1_ema200_filter: false,
            h4_ema_filter: false,
            ema_slope_filter: false,
            body_ratio_filter: false,
            session_filter: true,
            ..Default::default()
        };
        assert!(!passes_ea_entry_filters(&t, &[], &[], &[], &params));
    }
}
