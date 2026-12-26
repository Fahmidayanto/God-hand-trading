use crate::types::{LiquidityPoolItem, ReplayCandle, StructureEvent};

pub const EQH_EQL_TOLERANCE_USD: f64 = 1.5;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Side {
    High,
    Low,
}

struct Cluster {
    side: Side,
    times: Vec<i64>,
    lower_price: f64,
    upper_price: f64,
    swept_at: Option<i64>,
    discarded: bool,
}

fn get_swing_side(event_type: &str) -> Option<Side> {
    let first = event_type
        .trim()
        .to_uppercase()
        .split('_')
        .next()
        .unwrap_or("")
        .to_string();
    match first.as_str() {
        "HH" | "LH" => Some(Side::High),
        "LL" | "HL" => Some(Side::Low),
        _ => None,
    }
}

fn is_confirmed(status: &str) -> bool {
    if status.trim().is_empty() {
        return true;
    }
    let u = status.trim().to_uppercase();
    u == "ACCEPTED" || u == "CONFIRMED"
}

fn format_price_range(lo: f64, hi: f64) -> String {
    if (hi - lo).abs() < 0.005 {
        format!("{:.2}", lo)
    } else {
        format!("{:.2} - {:.2}", lo, hi)
    }
}

/// Exact port of calculateEqualHighLowPools in equal-high-low.ts.
pub fn calculate_equal_high_low_pools(
    candles: &[ReplayCandle],
    structures: &[StructureEvent],
    current_candle_time: i64,
    lookback_count: usize,
    tolerance: f64,
) -> Vec<LiquidityPoolItem> {
    if candles.is_empty() || structures.is_empty() || tolerance < 0.0 || lookback_count < 2 {
        return Vec::new();
    }

    let mut swings: Vec<&StructureEvent> = structures
        .iter()
        .filter(|e| {
            e.time <= current_candle_time
                && e.price.is_finite()
                && is_confirmed(&e.status)
                && get_swing_side(&e.event_type).is_some()
        })
        .collect();
    swings.sort_by_key(|e| e.time);
    let start = swings.len().saturating_sub(lookback_count);
    let swings = &swings[start..];
    if swings.len() < 2 {
        return Vec::new();
    }

    let mut replay_candles: Vec<&ReplayCandle> = candles
        .iter()
        .filter(|c| c.time <= current_candle_time)
        .collect();
    replay_candles.sort_by_key(|c| c.time);

    let mut clusters: Vec<Cluster> = Vec::new();
    let mut c_idx = 0usize;

    let update_states = |clusters: &mut [Cluster], c: &ReplayCandle| {
        for cl in clusters.iter_mut() {
            if cl.swept_at.is_some() || cl.discarded {
                continue;
            }
            let last_t = *cl.times.last().unwrap_or(&0);
            if c.time <= last_t {
                continue;
            }
            if cl.times.len() >= 2 {
                let swept = match cl.side {
                    Side::High => c.high > cl.upper_price,
                    Side::Low => c.low < cl.lower_price,
                };
                if swept {
                    cl.swept_at = Some(c.time);
                }
            } else {
                let outside = match cl.side {
                    Side::High => c.high > cl.upper_price + tolerance,
                    Side::Low => c.low < cl.lower_price - tolerance,
                };
                if outside {
                    cl.discarded = true;
                }
            }
        }
    };

    for s in swings {
        while c_idx < replay_candles.len() && replay_candles[c_idx].time < s.time {
            update_states(&mut clusters, replay_candles[c_idx]);
            c_idx += 1;
        }
        let Some(side) = get_swing_side(&s.event_type) else {
            continue;
        };

        let mut best_pos: Option<usize> = None;
        let mut best_dist = f64::INFINITY;
        let mut best_last_t = i64::MIN;
        for (i, cl) in clusters.iter().enumerate() {
            if cl.side != side || cl.swept_at.is_some() || cl.discarded {
                continue;
            }
            let next_lo = cl.lower_price.min(s.price);
            let next_hi = cl.upper_price.max(s.price);
            if next_hi - next_lo > tolerance {
                continue;
            }
            let center = (cl.lower_price + cl.upper_price) * 0.5;
            let dist = (s.price - center).abs();
            let last_t = *cl.times.last().unwrap_or(&0);
            if dist < best_dist || (dist == best_dist && last_t > best_last_t) {
                best_pos = Some(i);
                best_dist = dist;
                best_last_t = last_t;
            }
        }

        if let Some(pos) = best_pos {
            let cl = &mut clusters[pos];
            if cl.times.last().copied() != Some(s.time) {
                cl.times.push(s.time);
                cl.lower_price = cl.lower_price.min(s.price);
                cl.upper_price = cl.upper_price.max(s.price);
            }
        } else {
            clusters.push(Cluster {
                side,
                times: vec![s.time],
                lower_price: s.price,
                upper_price: s.price,
                swept_at: None,
                discarded: false,
            });
        }

        while c_idx < replay_candles.len() && replay_candles[c_idx].time == s.time {
            update_states(&mut clusters, replay_candles[c_idx]);
            c_idx += 1;
        }
    }

    while c_idx < replay_candles.len() {
        update_states(&mut clusters, replay_candles[c_idx]);
        c_idx += 1;
    }

    let mut out: Vec<LiquidityPoolItem> = clusters
        .into_iter()
        .filter(|cl| cl.times.len() >= 2)
        .map(|cl| {
            let is_high = cl.side == Side::High;
            let kind = if is_high { "EQH" } else { "EQL" };
            let count = cl.times.len();
            let price = if is_high {
                cl.upper_price
            } else {
                cl.lower_price
            };
            LiquidityPoolItem {
                id: format!("{}-{}-{:.2}", kind, cl.times[0], price),
                pool_type: if is_high { "BSL".into() } else { "SSL".into() },
                price,
                start_time: cl.times[0],
                end_time: cl.swept_at.unwrap_or(current_candle_time),
                is_swept: cl.swept_at.is_some(),
                label: format!("{} x{} [{}]", kind, count, format_price_range(cl.lower_price, cl.upper_price)),
            }
        })
        .collect();
    out.sort_by_key(|p| p.start_time);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clusters_equal_highs_within_tolerance() {
        let candles = vec![
            ReplayCandle { time: 1, open: 2000.0, high: 2010.0, low: 1995.0, close: 2005.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 2, open: 2005.0, high: 2010.8, low: 2000.0, close: 2004.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 3, open: 2004.0, high: 2008.0, low: 2001.0, close: 2003.0, volume: None, ema200: None, spread: None },
        ];
        let structures = vec![
            StructureEvent { time: 1, event_type: "HH".into(), direction: "BULLISH".into(), price: 2010.0, timeframe: "M15".into(), status: "ACCEPTED".into(), previous_time: None, previous_price: None },
            StructureEvent { time: 2, event_type: "LH".into(), direction: "BEARISH".into(), price: 2010.8, timeframe: "M15".into(), status: "ACCEPTED".into(), previous_time: None, previous_price: None },
        ];
        let pools = calculate_equal_high_low_pools(&candles, &structures, 3, 80, EQH_EQL_TOLERANCE_USD);
        assert_eq!(pools.len(), 1);
        assert!(pools[0].label.starts_with("EQH x2"));
        assert!(!pools[0].is_swept);
    }
}
