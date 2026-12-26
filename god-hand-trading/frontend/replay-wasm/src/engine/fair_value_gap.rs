use serde::{Deserialize, Serialize};

use crate::types::ReplayCandle;

pub const DEFAULT_FVG_MIN_GAP_ATR: f64 = 0.3;
pub const DEFAULT_FVG_LOOKBACK: usize = 200;
pub const MAX_FVG_PER_DIRECTION: usize = 5;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FairValueGapZone {
    pub id: String,
    pub kind: String, // "BULLISH" | "BEARISH"
    pub bottom_price: f64,
    pub top_price: f64,
    pub original_bottom_price: f64,
    pub original_top_price: f64,
    pub ce_price: f64,
    pub start_time: i64,
    pub end_time: i64,
    pub fill_percent: f64,
    pub timeframe: String,
    pub label: String,
}

fn is_valid_candle(c: &ReplayCandle) -> bool {
    c.open.is_finite()
        && c.high.is_finite()
        && c.low.is_finite()
        && c.close.is_finite()
        && c.high >= c.low
}

fn calc_atr_tail(candles: &[ReplayCandle], period: usize) -> Option<f64> {
    if candles.len() < period + 1 || period == 0 {
        return None;
    }
    let start = candles.len() - period;
    let mut sum = 0.0;
    for i in start..candles.len() {
        let c = &candles[i];
        let pc = candles[i - 1].close;
        sum += (c.high - c.low)
            .max((c.high - pc).abs())
            .max((c.low - pc).abs());
    }
    Some(sum / (period as f64))
}

/// Exact port of calculateFairValueGaps in fair-value-gap.ts.
pub fn calculate_fair_value_gaps(
    candles: &[ReplayCandle],
    current_candle_time: i64,
    timeframe: &str,
    min_gap_atr: f64,
    lookback_bars: usize,
    max_per_direction: usize,
) -> Vec<FairValueGapZone> {
    let tf = timeframe.trim().to_uppercase();
    if tf.is_empty() || min_gap_atr < 0.0 || lookback_bars < 3 || max_per_direction == 0 {
        return Vec::new();
    }

    let mut visible: Vec<&ReplayCandle> = candles
        .iter()
        .filter(|c| c.time <= current_candle_time)
        .collect();
    if visible.iter().any(|c| !is_valid_candle(c)) {
        return Vec::new();
    }
    visible.sort_by_key(|c| c.time);
    if visible.len() < 3 {
        return Vec::new();
    }

    let owned_for_atr: Vec<ReplayCandle> = visible.iter().map(|c| (*c).clone()).collect();
    let atr = calc_atr_tail(&owned_for_atr, 14)
        .unwrap_or_else(|| visible[visible.len() - 1].close.abs() * 0.001);
    let min_gap = atr * min_gap_atr;
    let first_mid = visible.len().saturating_sub(lookback_bars).max(1);

    let mut bullish = Vec::new();
    let mut bearish = Vec::new();

    for mid in first_mid..(visible.len() - 1) {
        let first = visible[mid - 1];
        let disp = visible[mid];
        let third = visible[mid + 1];
        let form_idx = mid + 1;

        let bull_gap = third.low - first.high;
        if disp.close > disp.open && bull_gap > min_gap {
            let orig_bot = first.high;
            let orig_top = third.low;
            let mut rem_top = orig_top;
            let mut filled = false;
            for c in &visible[(form_idx + 1)..] {
                if c.low <= orig_bot {
                    filled = true;
                    break;
                }
                rem_top = rem_top.min(c.low);
            }
            if !filled {
                let fp = ((orig_top - rem_top) / (orig_top - orig_bot)).clamp(0.0, 1.0);
                bullish.push(FairValueGapZone {
                    id: format!("FVG-BULL-{}-{}-{:.2}", tf, third.time, orig_bot),
                    kind: "BULLISH".to_string(),
                    bottom_price: orig_bot,
                    top_price: rem_top,
                    original_bottom_price: orig_bot,
                    original_top_price: orig_top,
                    ce_price: (orig_bot + orig_top) * 0.5,
                    start_time: third.time,
                    end_time: current_candle_time,
                    fill_percent: fp,
                    timeframe: tf.clone(),
                    label: format!("{} Bull FVG", tf),
                });
            }
        }

        let bear_gap = first.low - third.high;
        if disp.close < disp.open && bear_gap > min_gap {
            let orig_bot = third.high;
            let orig_top = first.low;
            let mut rem_bot = orig_bot;
            let mut filled = false;
            for c in &visible[(form_idx + 1)..] {
                if c.high >= orig_top {
                    filled = true;
                    break;
                }
                rem_bot = rem_bot.max(c.high);
            }
            if !filled {
                let fp = ((rem_bot - orig_bot) / (orig_top - orig_bot)).clamp(0.0, 1.0);
                bearish.push(FairValueGapZone {
                    id: format!("FVG-BEAR-{}-{}-{:.2}", tf, third.time, orig_top),
                    kind: "BEARISH".to_string(),
                    bottom_price: rem_bot,
                    top_price: orig_top,
                    original_bottom_price: orig_bot,
                    original_top_price: orig_top,
                    ce_price: (orig_bot + orig_top) * 0.5,
                    start_time: third.time,
                    end_time: current_candle_time,
                    fill_percent: fp,
                    timeframe: tf.clone(),
                    label: format!("{} Bear FVG", tf),
                });
            }
        }
    }

    let cur_price = visible[visible.len() - 1].close;
    let take_nearest = |mut zones: Vec<FairValueGapZone>| -> Vec<FairValueGapZone> {
        zones.sort_by(|a, b| {
            let da = ((a.bottom_price + a.top_price) * 0.5 - cur_price).abs();
            let db = ((b.bottom_price + b.top_price) * 0.5 - cur_price).abs();
            da.partial_cmp(&db).unwrap_or(std::cmp::Ordering::Equal)
        });
        zones.truncate(max_per_direction);
        zones
    };

    let mut out = take_nearest(bullish);
    out.extend(take_nearest(bearish));
    out.sort_by_key(|z| z.start_time);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_unfilled_bullish_fvg() {
        let candles = vec![
            ReplayCandle { time: 1, open: 2000.0, high: 2002.0, low: 1999.0, close: 2001.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 2, open: 2001.0, high: 2015.0, low: 2001.0, close: 2014.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 3, open: 2014.0, high: 2018.0, low: 2010.0, close: 2017.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 4, open: 2017.0, high: 2019.0, low: 2015.0, close: 2016.0, volume: None, ema200: None, spread: None },
        ];
        let zones = calculate_fair_value_gaps(&candles, 4, "M15", 0.3, 200, 5);
        assert_eq!(zones.len(), 1);
        assert_eq!(zones[0].kind, "BULLISH");
        assert!((zones[0].bottom_price - 2002.0).abs() < 1e-6);
        assert!((zones[0].top_price - 2010.0).abs() < 1e-6);
        assert_eq!(zones[0].fill_percent, 0.0);
    }
}
