use crate::types::{LiquidityPoolItem, ReplayCandle};

pub const CLEAR_SWING_STRENGTH: usize = 2;
pub const MAX_CLEAR_SWINGS_PER_SIDE: usize = 5;

fn is_supported_tf(tf: &str) -> bool {
    matches!(tf, "M1" | "M5" | "M15" | "M30" | "H1" | "H4")
}

/// Exact port of removeEqualHighLowOverlaps in clear-swing-liquidity.ts.
pub fn remove_equal_high_low_overlaps(
    clear_levels: Vec<LiquidityPoolItem>,
    equal_levels: &[LiquidityPoolItem],
) -> Vec<LiquidityPoolItem> {
    clear_levels
        .into_iter()
        .filter(|cl| {
            !equal_levels.iter().any(|eq| {
                eq.pool_type == cl.pool_type
                    && (eq.label.starts_with("EQH") || eq.label.starts_with("EQL"))
                    && (cl.price - eq.price).abs() <= 1.5
            })
        })
        .collect()
}

/// Exact port of calculateClearSwingLiquidity in clear-swing-liquidity.ts.
pub fn calculate_clear_swing_liquidity(
    candles: &[ReplayCandle],
    current_candle_time: i64,
    timeframe: &str,
    max_per_side: usize,
) -> Vec<LiquidityPoolItem> {
    let tf = timeframe.trim().to_uppercase();
    if !is_supported_tf(&tf) || max_per_side == 0 {
        return Vec::new();
    }

    let mut replay: Vec<&ReplayCandle> = candles
        .iter()
        .filter(|c| c.time <= current_candle_time)
        .collect();
    replay.sort_by_key(|c| c.time);

    let s = CLEAR_SWING_STRENGTH;
    if replay.len() < s * 2 + 1 {
        return Vec::new();
    }

    let n = replay.len();
    let mut max_after = vec![f64::NEG_INFINITY; n];
    let mut min_after = vec![f64::INFINITY; n];
    let mut fut_h = f64::NEG_INFINITY;
    let mut fut_l = f64::INFINITY;
    for i in (0..n).rev() {
        max_after[i] = fut_h;
        min_after[i] = fut_l;
        fut_h = fut_h.max(replay[i].high);
        fut_l = fut_l.min(replay[i].low);
    }

    let mut bsl = Vec::new();
    let mut ssl = Vec::new();
    for i in s..(n - s) {
        let p = replay[i];
        let is_high = replay[(i - s)..i].iter().all(|c| p.high > c.high)
            && replay[(i + 1)..=(i + s)].iter().all(|c| p.high > c.high);
        let is_low = replay[(i - s)..i].iter().all(|c| p.low < c.low)
            && replay[(i + 1)..=(i + s)].iter().all(|c| p.low < c.low);

        if is_high && max_after[i] <= p.high {
            bsl.push(LiquidityPoolItem {
                id: format!("CLEAR-BSL-{}-{}-{:.2}", tf, p.time, p.high),
                pool_type: "BSL".to_string(),
                price: p.high,
                start_time: p.time,
                end_time: current_candle_time,
                is_swept: false,
                label: format!("{} BSL", tf),
            });
        }
        if is_low && min_after[i] >= p.low {
            ssl.push(LiquidityPoolItem {
                id: format!("CLEAR-SSL-{}-{}-{:.2}", tf, p.time, p.low),
                pool_type: "SSL".to_string(),
                price: p.low,
                start_time: p.time,
                end_time: current_candle_time,
                is_swept: false,
                label: format!("{} SSL", tf),
            });
        }
    }

    let cur_price = replay[n - 1].close;
    let take_nearest = |mut levels: Vec<LiquidityPoolItem>| -> Vec<LiquidityPoolItem> {
        levels.sort_by(|a, b| {
            (a.price - cur_price)
                .abs()
                .partial_cmp(&(b.price - cur_price).abs())
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        levels.truncate(max_per_side);
        levels
    };

    let mut out = take_nearest(bsl);
    out.extend(take_nearest(ssl));
    out.sort_by_key(|l| l.start_time);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_unswept_swing_high_pivot() {
        let candles = vec![
            ReplayCandle { time: 1, open: 10.0, high: 12.0, low: 9.0, close: 11.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 2, open: 11.0, high: 14.0, low: 10.0, close: 13.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 3, open: 13.0, high: 20.0, low: 12.0, close: 18.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 4, open: 18.0, high: 16.0, low: 13.0, close: 14.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 5, open: 14.0, high: 15.0, low: 12.0, close: 13.0, volume: None, ema200: None, spread: None },
        ];
        let res = calculate_clear_swing_liquidity(&candles, 5, "M15", 5);
        assert_eq!(res.len(), 1);
        assert_eq!(res[0].pool_type, "BSL");
        assert!((res[0].price - 20.0).abs() < 1e-6);
    }
}
