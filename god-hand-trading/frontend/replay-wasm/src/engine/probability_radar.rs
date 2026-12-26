use serde::{Deserialize, Serialize};

use crate::engine::fair_value_gap::FairValueGapZone;
use crate::types::{LiquidityLevelItem, LiquidityPoolItem, ReplayCandle, StructureEvent};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DirectionalBias {
    pub direction: String, // "BULLISH" | "BEARISH" | "NEUTRAL"
    pub score: i32,
    pub bullish_share: i32,
    pub bearish_share: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RankedTargetMagnet {
    pub label: String,
    pub source: String,
    pub side: String, // "UP" | "DOWN"
    pub price: f64,
    pub distance: f64,
    pub distance_atr: f64,
    pub target_probability: i32,
    pub stop_probability: i32,
    pub usable_samples: usize,
    pub sample_sufficient: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProbabilityRadarSnapshot {
    pub bias: DirectionalBias,
    pub atr: f64,
    pub current_price: f64,
    pub up_targets: Vec<RankedTargetMagnet>,
    pub down_targets: Vec<RankedTargetMagnet>,
}

fn atr_at(candles: &[ReplayCandle], idx: usize, period: usize) -> Option<f64> {
    if period == 0 || idx < period || idx >= candles.len() {
        return None;
    }
    let mut total = 0.0;
    for cur in (idx + 1 - period)..=idx {
        let c = &candles[cur];
        let pc = candles[cur - 1].close;
        total += (c.high - c.low)
            .max((c.high - pc).abs())
            .max((c.low - pc).abs());
    }
    Some(total / (period as f64))
}

fn structure_direction(ev: &StructureEvent) -> Option<&'static str> {
    let combined = format!("{} {}", ev.direction, ev.event_type).to_uppercase();
    if combined.contains("BULL") || combined.contains("HH") || combined.contains("HL") {
        Some("BULLISH")
    } else if combined.contains("BEAR") || combined.contains("LL") || combined.contains("LH") {
        Some("BEARISH")
    } else {
        None
    }
}

pub fn build_directional_bias(
    current_time: i64,
    current_candle: &ReplayCandle,
    atr: f64,
    structures: &[StructureEvent],
) -> DirectionalBias {
    let mut bull_w = 0.0_f64;
    let mut bear_w = 0.0_f64;

    for (tf, weight) in [("H4", 3.0), ("H1", 2.0), ("M15", 1.0)] {
        if let Some(latest) = structures
            .iter()
            .rev()
            .find(|s| {
                s.time <= current_time
                    && (if s.timeframe.is_empty() { "M15" } else { &s.timeframe })
                        .eq_ignore_ascii_case(tf)
            })
        {
            match structure_direction(latest) {
                Some("BULLISH") => bull_w += weight,
                Some("BEARISH") => bear_w += weight,
                _ => {}
            }
        }
    }

    if let Some(ema) = current_candle.ema200.filter(|v| v.is_finite()) {
        if current_candle.close >= ema {
            bull_w += 1.0;
        } else {
            bear_w += 1.0;
        }
    }

    let body = (current_candle.close - current_candle.open).abs();
    if atr > 0.0 && body >= atr * 0.5 && (current_candle.close - current_candle.open).abs() > 0.0 {
        if current_candle.close > current_candle.open {
            bull_w += 1.0;
        } else {
            bear_w += 1.0;
        }
    }

    let total_w = bull_w + bear_w;
    let score = if total_w > 0.0 {
        (((bull_w - bear_w) / total_w) * 100.0).round() as i32
    } else {
        0
    };
    let bullish_share = if total_w > 0.0 {
        ((bull_w / total_w) * 100.0).round() as i32
    } else {
        50
    };
    let direction = if score >= 15 {
        "BULLISH"
    } else if score <= -15 {
        "BEARISH"
    } else {
        "NEUTRAL"
    };

    DirectionalBias {
        direction: direction.to_string(),
        score,
        bullish_share,
        bearish_share: 100 - bullish_share,
    }
}

pub fn estimate_barrier_probability(
    candles: &[ReplayCandle],
    playhead_idx: usize,
    is_up: bool,
    target_atr_dist: f64,
    stop_atr_dist: f64,
    horizon_bars: usize,
) -> (i32, i32, usize, bool) {
    let atr_period = 14usize;
    let stride = (horizon_bars / 4).max(1);
    let max_samples = 240usize;
    let min_samples = 20usize;

    let visible_len = (playhead_idx + 1).min(candles.len());
    if visible_len <= horizon_bars + atr_period + 1 {
        return (33, 33, 0, false);
    }

    let mut target_first = 0usize;
    let mut stop_first = 0usize;
    let mut neither = 0usize;
    let mut sampled = 0usize;

    let mut start: isize = (visible_len - horizon_bars - 1) as isize;
    while start >= atr_period as isize && sampled < max_samples {
        let s = start as usize;
        if let Some(h_atr) = atr_at(candles, s, atr_period).filter(|a| *a > 0.0) {
            sampled += 1;
            let entry = candles[s].close;
            let (target, stop) = if is_up {
                (entry + target_atr_dist * h_atr, entry - stop_atr_dist * h_atr)
            } else {
                (entry - target_atr_dist * h_atr, entry + stop_atr_dist * h_atr)
            };

            let mut outcome = 0u8; // 0=neither, 1=target, 2=stop, 3=ambiguous
            for c in &candles[(s + 1)..=(s + horizon_bars)] {
                let t_hit = if is_up { c.high >= target } else { c.low <= target };
                let s_hit = if is_up { c.low <= stop } else { c.high >= stop };
                if t_hit && s_hit {
                    outcome = 3;
                    break;
                } else if t_hit {
                    outcome = 1;
                    break;
                } else if s_hit {
                    outcome = 2;
                    break;
                }
            }
            match outcome {
                1 => target_first += 1,
                2 => stop_first += 1,
                0 => neither += 1,
                _ => {}
            }
        }
        start -= stride as isize;
    }

    let usable = target_first + stop_first + neither;
    let denom = (usable + 3) as f64;
    let t_prob = (((target_first + 1) as f64 / denom) * 100.0).round() as i32;
    let s_prob = (((stop_first + 1) as f64 / denom) * 100.0).round() as i32;
    (t_prob, s_prob, usable, usable >= min_samples)
}

pub fn evaluate_probability_radar(
    candles: &[ReplayCandle],
    playhead_idx: usize,
    timeframe: &str,
    structures: &[StructureEvent],
    daily_levels: &[LiquidityLevelItem],
    weekly_levels: &[LiquidityLevelItem],
    session_levels: &[LiquidityLevelItem],
    eq_pools: &[LiquidityPoolItem],
    clear_swings: &[LiquidityPoolItem],
    fvg_zones: &[FairValueGapZone],
) -> Option<ProbabilityRadarSnapshot> {
    let cur = candles.get(playhead_idx)?;
    let atr = atr_at(candles, playhead_idx, 14)
        .filter(|a| *a > 0.0)
        .unwrap_or_else(|| (cur.close.abs() * 0.001).max(0.01));
    let bias = build_directional_bias(cur.time, cur, atr, structures);
    let horizon = match timeframe.to_uppercase().as_str() {
        "M15" => 96,
        "H1" => 24,
        "H4" => 6,
        "D1" => 5,
        _ => 24,
    };

    let mut raw: Vec<(String, String, f64)> = Vec::new();
    for lv in daily_levels.iter().chain(weekly_levels.iter()).chain(session_levels.iter()) {
        if lv.status == "UNTOUCHED" {
            raw.push((lv.label.clone(), lv.level_type.clone(), lv.price));
        }
    }
    for p in eq_pools.iter().chain(clear_swings.iter()) {
        if !p.is_swept {
            raw.push((p.label.clone(), p.pool_type.clone(), p.price));
        }
    }
    for z in fvg_zones {
        raw.push((z.label.clone(), "FVG".to_string(), z.ce_price));
    }

    let mut up = Vec::new();
    let mut down = Vec::new();
    for (label, source, price) in raw {
        let diff = price - cur.close;
        if diff.abs() < 0.05 {
            continue;
        }
        let is_up = diff > 0.0;
        let dist = diff.abs();
        let dist_atr = dist / atr;
        let stop_atr = dist_atr.clamp(0.5, 2.0);
        let (t_prob, s_prob, usable, sufficient) =
            estimate_barrier_probability(candles, playhead_idx, is_up, dist_atr, stop_atr, horizon);
        let magnet = RankedTargetMagnet {
            label,
            source,
            side: if is_up { "UP".into() } else { "DOWN".into() },
            price,
            distance: dist,
            distance_atr: dist_atr,
            target_probability: t_prob,
            stop_probability: s_prob,
            usable_samples: usable,
            sample_sufficient: sufficient,
        };
        if is_up {
            up.push(magnet);
        } else {
            down.push(magnet);
        }
    }

    up.sort_by(|a, b| a.distance.partial_cmp(&b.distance).unwrap_or(std::cmp::Ordering::Equal));
    down.sort_by(|a, b| a.distance.partial_cmp(&b.distance).unwrap_or(std::cmp::Ordering::Equal));
    up.truncate(4);
    down.truncate(4);

    Some(ProbabilityRadarSnapshot {
        bias,
        atr,
        current_price: cur.close,
        up_targets: up,
        down_targets: down,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bias_scoring_matches_ts_weights() {
        let c = ReplayCandle { time: 200, open: 2000.0, high: 2012.0, low: 1999.0, close: 2010.0, volume: None, ema200: Some(1990.0), spread: None };
        let st = vec![
            StructureEvent { time: 100, event_type: "HH".into(), direction: "BULLISH".into(), price: 2005.0, timeframe: "H4".into(), status: "".into(), previous_time: None, previous_price: None },
            StructureEvent { time: 150, event_type: "BOS".into(), direction: "BULLISH".into(), price: 2008.0, timeframe: "H1".into(), status: "".into(), previous_time: None, previous_price: None },
        ];
        let b = build_directional_bias(200, &c, 5.0, &st);
        assert_eq!(b.direction, "BULLISH");
        assert_eq!(b.score, 100);
        assert_eq!(b.bullish_share, 100);
    }
}
