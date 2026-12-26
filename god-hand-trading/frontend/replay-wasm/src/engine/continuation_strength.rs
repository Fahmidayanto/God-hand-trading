use serde::{Deserialize, Serialize};

use crate::types::{ReplayCandle, StructureEvent};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ContinuationState {
    StrongContinuation,
    HealthyPullback,
    MomentumExhaustion,
    ReversalConfirmed,
    Uncertain,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ContinuationTrendStatus {
    Improving,
    Stable,
    Declining,
    RapidDecline,
    InsufficientData,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContinuationStrengthConfig {
    pub bos_follow_through_atr: f64,
    pub maximum_structure_age_candles: Option<usize>,
    pub momentum_lookback: usize,
    pub directional_mode: String, // "single" | "average" | "majority" | "strict" | "smoothed"
    pub directional_lookback: usize,
    pub directional_body_threshold: f64,
    pub directional_close_threshold: f64,
    pub directional_range_atr_threshold: f64,
    pub directional_weight: f64,
    pub ema_slope_lookback: usize,
    pub ema_slope_method: String, // "endpoint" | "average" | "confirmation" | "atr-normalized"
    pub ema_minimum_distance_atr: f64,
    pub ema_weight: f64,
    pub volume_lookback: usize,
    pub volume_method: String, // "average" | "median" | "ema" | "trimmed-mean"
    pub volume_low_threshold: f64,
    pub volume_strong_threshold: f64,
    pub volume_impulse_threshold: f64,
    pub volume_mode: String, // "independent" | "directional" | "penalty" | "confirmation"
    pub volume_weight: f64,
}

impl Default for ContinuationStrengthConfig {
    fn default() -> Self {
        Self {
            bos_follow_through_atr: 0.5,
            maximum_structure_age_candles: Some(4),
            momentum_lookback: 3,
            directional_mode: "single".to_string(),
            directional_lookback: 1,
            directional_body_threshold: 0.7,
            directional_close_threshold: 0.8,
            directional_range_atr_threshold: 1.0,
            directional_weight: 20.0,
            ema_slope_lookback: 3,
            ema_slope_method: "endpoint".to_string(),
            ema_minimum_distance_atr: 0.0,
            ema_weight: 15.0,
            volume_lookback: 20,
            volume_method: "average".to_string(),
            volume_low_threshold: 0.8,
            volume_strong_threshold: 1.2,
            volume_impulse_threshold: 1.6,
            volume_mode: "directional".to_string(),
            volume_weight: 15.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ContinuationStrengthResult {
    pub score: i32,
    pub status: &'static str, // "STRONG" | "NEUTRAL" | "WEAK"
    pub reversal_score: i32,
    pub state: ContinuationState,
    pub confidence: i32,
}

pub fn classify_continuation_trend(scores: &[f64]) -> (ContinuationTrendStatus, f64) {
    let start = scores.len().saturating_sub(3);
    let recent = &scores[start..];
    let change = if recent.len() >= 2 {
        recent[recent.len() - 1] - recent[0]
    } else {
        0.0
    };
    if recent.len() < 3 {
        return (ContinuationTrendStatus::InsufficientData, change);
    }
    let (first, second, third) = (recent[0], recent[1], recent[2]);
    if change <= -20.0 {
        (ContinuationTrendStatus::RapidDecline, change)
    } else if first > second && second > third {
        (ContinuationTrendStatus::Declining, change)
    } else if first < second && second < third {
        (ContinuationTrendStatus::Improving, change)
    } else {
        (ContinuationTrendStatus::Stable, change)
    }
}

pub fn classify_continuation_state(
    continuation_score: f64,
    reversal_score: f64,
    trend_status: ContinuationTrendStatus,
) -> (ContinuationState, i32) {
    let confidence = ((continuation_score - reversal_score).abs().round() as i32).min(100);
    if continuation_score >= 70.0
        && reversal_score <= 30.0
        && trend_status != ContinuationTrendStatus::RapidDecline
    {
        return (ContinuationState::StrongContinuation, confidence);
    }
    if continuation_score <= 30.0
        && reversal_score >= 70.0
        && trend_status == ContinuationTrendStatus::RapidDecline
    {
        return (ContinuationState::ReversalConfirmed, confidence);
    }
    if continuation_score >= 45.0 && reversal_score < 45.0 {
        return (ContinuationState::HealthyPullback, confidence);
    }
    if continuation_score < 45.0 && reversal_score >= 45.0 {
        return (ContinuationState::MomentumExhaustion, confidence);
    }
    (ContinuationState::Uncertain, confidence)
}

fn evaluate_structure_strength(
    direction: &str,
    current_candle: &ReplayCandle,
    atr: Option<f64>,
    structure: Option<&StructureEvent>,
    config: &ContinuationStrengthConfig,
) -> (f64, bool) {
    let Some(st) = structure else {
        return (5.0, false);
    };
    let dir_upper = direction.to_uppercase();
    let st_dir = format!("{} {}", st.direction, st.event_type).to_uppercase();
    let aligned = if dir_upper.contains("BUY") {
        st_dir.contains("BULL") || st_dir.contains("BUY")
    } else {
        st_dir.contains("BEAR") || st_dir.contains("SELL")
    };
    if !aligned {
        return (0.0, false);
    }

    if let Some(max_age) = config.maximum_structure_age_candles {
        let age_seconds = (current_candle.time - st.time).max(0);
        if age_seconds > (max_age as i64) * 15 * 60 {
            return (10.0, false);
        }
    }

    let accepted = st.status.is_empty() || st.status.eq_ignore_ascii_case("ACCEPTED");
    if !accepted {
        return (10.0, false);
    }

    let tu = st.event_type.to_uppercase();
    if tu.contains("CHOCH") {
        return (15.0, true);
    }
    if !tu.contains("BOS") {
        return (10.0, false);
    }

    let follow_through = if dir_upper.contains("BUY") {
        current_candle.close - st.price
    } else {
        st.price - current_candle.close
    };
    let ratio = atr.filter(|a| *a > 0.0).map(|a| follow_through / a).unwrap_or(0.0);
    if ratio >= config.bos_follow_through_atr {
        (30.0, true)
    } else {
        (22.0, true)
    }
}

struct DirectionalEvidence {
    score: f64,
    aligned: bool,
    body_ratio: f64,
}

fn get_directional_evidence(
    candle: &ReplayCandle,
    is_buy: bool,
    atr: Option<f64>,
    config: &ContinuationStrengthConfig,
) -> DirectionalEvidence {
    let range = (candle.high - candle.low).max(0.0);
    let body_ratio = if range > 0.0 {
        (candle.close - candle.open).abs() / range
    } else {
        0.0
    };
    let range_atr = atr.filter(|a| *a > 0.0).map(|a| range / a).unwrap_or(0.0);
    let aligned = if is_buy {
        candle.close > candle.open
    } else {
        candle.close < candle.open
    };
    let close_loc = if range > 0.0 {
        if is_buy {
            (candle.close - candle.low) / range
        } else {
            (candle.high - candle.close) / range
        }
    } else {
        0.5
    };

    let bt = config.directional_body_threshold;
    let ct = config.directional_close_threshold;
    let rt = config.directional_range_atr_threshold;

    let score = if body_ratio < 0.1 {
        5.0
    } else if !aligned {
        if body_ratio >= 0.5 { 0.0 } else { 5.0 }
    } else if body_ratio >= bt && close_loc >= ct && range_atr >= rt {
        20.0
    } else if body_ratio >= bt.min(0.5) && close_loc >= ct.min(0.65) {
        15.0
    } else {
        10.0
    };

    DirectionalEvidence {
        score,
        aligned,
        body_ratio,
    }
}

fn get_volume_baseline(values: &[f64], method: &str) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    match method {
        "median" => {
            let mut sorted = values.to_vec();
            sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
            let mid = sorted.len() / 2;
            Some(if sorted.len() % 2 == 0 {
                (sorted[mid - 1] + sorted[mid]) / 2.0
            } else {
                sorted[mid]
            })
        }
        "ema" => {
            let mult = 2.0 / ((values.len() + 1) as f64);
            Some(
                values[1..]
                    .iter()
                    .fold(values[0], |acc, cur| cur * mult + acc * (1.0 - mult)),
            )
        }
        "trimmed-mean" if values.len() >= 3 => {
            let mut sorted = values.to_vec();
            sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
            let trimmed = &sorted[1..sorted.len() - 1];
            Some(trimmed.iter().sum::<f64>() / (trimmed.len() as f64))
        }
        _ => Some(values.iter().sum::<f64>() / (values.len() as f64)),
    }
}

pub fn evaluate_continuation_strength(
    direction: &str,
    entry_price: f64,
    current_candle: &ReplayCandle,
    previous_candles: &[ReplayCandle],
    atr: Option<f64>,
    structure: Option<&StructureEvent>,
    config: &ContinuationStrengthConfig,
) -> ContinuationStrengthResult {
    let is_buy = direction.to_uppercase().contains("BUY");

    // 1. Momentum ATR
    let mom_lookback = config.momentum_lookback.max(1);
    let mom_ref = if previous_candles.len() >= mom_lookback {
        Some(previous_candles[previous_candles.len() - mom_lookback].close)
    } else {
        None
    };
    let local_move = mom_ref
        .map(|r| if is_buy { current_candle.close - r } else { r - current_candle.close })
        .unwrap_or(0.0);
    let mom_atr_ratio = atr.filter(|a| *a > 0.0).map(|a| local_move / a).unwrap_or(0.0);
    let momentum_score = if mom_atr_ratio >= 1.0 {
        20.0
    } else if mom_atr_ratio >= 0.5 {
        15.0
    } else if mom_atr_ratio >= 0.25 {
        10.0
    } else if mom_atr_ratio > 0.0 {
        5.0
    } else {
        0.0
    };

    // 2. Directional candle
    let dir_lookback = config.directional_lookback.max(1);
    let prev_slice_start = previous_candles.len().saturating_sub(dir_lookback - 1);
    let mut dir_ev: Vec<DirectionalEvidence> = previous_candles[prev_slice_start..]
        .iter()
        .map(|c| get_directional_evidence(c, is_buy, atr, config))
        .collect();
    dir_ev.push(get_directional_evidence(current_candle, is_buy, atr, config));
    let cur_dir = dir_ev.last().unwrap();
    let aligned_count = dir_ev.iter().filter(|e| e.aligned).count();
    let avg_dir = dir_ev.iter().map(|e| e.score).sum::<f64>() / (dir_ev.len() as f64);
    let directional_score = match config.directional_mode.as_str() {
        "single" => cur_dir.score,
        "majority" if aligned_count < dir_ev.len().div_ceil(2) => avg_dir.min(5.0),
        "strict" if dir_ev.iter().rev().take(2).any(|e| !e.aligned) => avg_dir.min(5.0),
        _ => avg_dir.round(),
    };

    // 3. EMA200 trend
    let ema_lookback = config.ema_slope_lookback.max(1);
    let prev_ema = if previous_candles.len() >= ema_lookback {
        previous_candles[previous_candles.len() - ema_lookback].ema200
    } else {
        None
    };
    let trend_aligned = current_candle.ema200.is_some_and(|e| {
        if is_buy {
            current_candle.close > e
        } else {
            current_candle.close < e
        }
    });
    let ema_dist_ratio = match (current_candle.ema200, atr.filter(|a| *a > 0.0)) {
        (Some(e), Some(a)) => (current_candle.close - e).abs() / a,
        _ => 0.0,
    };
    let ema_slope_ratio = match (current_candle.ema200, prev_ema, atr.filter(|a| *a > 0.0)) {
        (Some(ce), Some(pe), Some(a)) => {
            (if is_buy { ce - pe } else { pe - ce }) / a
        }
        _ => 0.0,
    };
    let ema_slice_start = previous_candles.len().saturating_sub(ema_lookback);
    let ema_slice = &previous_candles[ema_slice_start..];
    let ema_changes: Vec<f64> = ema_slice
        .iter()
        .enumerate()
        .map(|(idx, c)| {
            let next_ema = if idx + 1 == ema_slice.len() {
                current_candle.ema200
            } else {
                ema_slice[idx + 1].ema200
            };
            match (c.ema200, next_ema) {
                (Some(a), Some(b)) => if is_buy { b - a } else { a - b },
                _ => 0.0,
            }
        })
        .collect();
    let effective_slope = match (config.ema_slope_method.as_str(), atr.filter(|a| *a > 0.0)) {
        ("average", Some(a)) if !ema_changes.is_empty() => {
            ema_changes.iter().sum::<f64>() / (ema_changes.len() as f64) / a
        }
        ("confirmation", _) => {
            let pos = ema_changes.iter().rev().take(3).filter(|v| **v > 0.0).count();
            if pos >= 2 { ema_slope_ratio.max(0.01) } else { ema_slope_ratio.min(0.0) }
        }
        _ => ema_slope_ratio,
    };
    let trend_score = if !trend_aligned || ema_dist_ratio < config.ema_minimum_distance_atr {
        0.0
    } else if ema_dist_ratio < 0.2 {
        5.0
    } else if ema_dist_ratio > 2.0 {
        if effective_slope > 0.0 { 12.0 } else { 8.0 }
    } else if effective_slope >= 0.5 {
        15.0
    } else if effective_slope > 0.0 {
        12.0
    } else {
        8.0
    };

    // 4. Volume / market activity
    let vol_start = previous_candles.len().saturating_sub(config.volume_lookback.max(1));
    let vols: Vec<f64> = previous_candles[vol_start..]
        .iter()
        .map(|c| c.volume.unwrap_or(0.0))
        .collect();
    let avg_vol = get_volume_baseline(&vols, &config.volume_method);
    let vol_ratio = avg_vol
        .filter(|v| *v > 0.0)
        .map(|v| current_candle.volume.unwrap_or(0.0) / v)
        .unwrap_or(0.0);
    let vol_dir_confirmed = dir_ev.iter().rev().take(3).filter(|e| e.aligned).count() >= 2;
    let vol_positive = config.volume_mode == "independent"
        || if config.volume_mode == "confirmation" {
            vol_dir_confirmed
        } else {
            cur_dir.aligned
        };
    let activity_score = match avg_vol {
        None => 0.0,
        Some(_) if vol_ratio < config.volume_low_threshold => 3.0,
        Some(_) if !vol_positive || directional_score < 10.0 => {
            if vol_ratio >= config.volume_strong_threshold { 0.0 } else { 3.0 }
        }
        Some(_) if vol_ratio >= config.volume_impulse_threshold && directional_score == 20.0 => 15.0,
        Some(_) if vol_ratio >= config.volume_strong_threshold => 12.0,
        Some(_) => 7.0,
    };

    // 5. Structure strength
    let (st_score, st_passed) =
        evaluate_structure_strength(direction, current_candle, atr, structure, config);

    let dw = config.directional_weight.max(0.0);
    let ew = config.ema_weight.max(0.0);
    let vw = config.volume_weight.max(0.0);
    let total_w = 50.0 + dw + ew + vw;
    let scale = if total_w > 0.0 { 100.0 / total_w } else { 1.0 };

    let score = ((st_score
        + momentum_score
        + (directional_score / 20.0 * dw)
        + (trend_score / 15.0 * ew)
        + (activity_score / 15.0 * vw))
        * scale)
        .round() as i32;
    let status = if score >= 70 {
        "STRONG"
    } else if score >= 40 {
        "NEUTRAL"
    } else {
        "WEAK"
    };

    let adv_st = if st_passed {
        0.0
    } else if st_score == 0.0 {
        30.0
    } else {
        15.0
    };
    let adv_mom = if mom_atr_ratio <= -1.0 {
        20.0
    } else if mom_atr_ratio <= -0.5 {
        15.0
    } else if mom_atr_ratio < 0.0 {
        8.0
    } else {
        0.0
    };
    let adv_dir = if !cur_dir.aligned && cur_dir.body_ratio >= 0.5 {
        20.0
    } else if !cur_dir.aligned {
        10.0
    } else {
        0.0
    } / 20.0
        * dw;
    let adv_trend = if !trend_aligned {
        15.0
    } else if effective_slope < 0.0 {
        8.0
    } else {
        0.0
    } / 15.0
        * ew;
    let adv_act = if !cur_dir.aligned && vol_ratio >= config.volume_strong_threshold {
        15.0
    } else if !cur_dir.aligned && vol_ratio >= config.volume_low_threshold {
        7.0
    } else {
        0.0
    } / 15.0
        * vw;
    let reversal_score = ((adv_st + adv_mom + adv_dir + adv_trend + adv_act) * scale).round() as i32;

    let p_start = previous_candles.len().saturating_sub(2);
    let mut trend_scores: Vec<f64> = previous_candles[p_start..]
        .iter()
        .map(|pc| {
            let d = if is_buy { pc.close - entry_price } else { entry_price - pc.close };
            match atr.filter(|a| *a > 0.0) {
                Some(a) => (50.0 + d / a * 10.0).clamp(0.0, 100.0),
                None => 50.0,
            }
        })
        .collect();
    trend_scores.push(score as f64);
    let (trend_status, _) = classify_continuation_trend(&trend_scores);
    let (state, confidence) =
        classify_continuation_state(score as f64, reversal_score as f64, trend_status);

    ContinuationStrengthResult {
        score,
        status,
        reversal_score,
        state,
        confidence,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trend_and_state_classification_match_ts() {
        assert_eq!(
            classify_continuation_trend(&[80.0, 65.0, 50.0]).0,
            ContinuationTrendStatus::RapidDecline
        );
        assert_eq!(
            classify_continuation_trend(&[30.0, 40.0, 55.0]).0,
            ContinuationTrendStatus::Improving
        );
        assert_eq!(
            classify_continuation_state(75.0, 20.0, ContinuationTrendStatus::Stable).0,
            ContinuationState::StrongContinuation
        );
        assert_eq!(
            classify_continuation_state(25.0, 75.0, ContinuationTrendStatus::RapidDecline).0,
            ContinuationState::ReversalConfirmed
        );
    }
}
