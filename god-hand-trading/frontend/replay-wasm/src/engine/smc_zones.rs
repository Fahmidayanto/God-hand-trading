use std::collections::BTreeMap;

use crate::types::{
    day_start_utc, format_utc_date, utc_hour, LiquidityLevelItem, LiquidityPoolItem, ReplayCandle,
    StructureEvent, SupplyDemandZoneItem,
};

pub fn calculate_supply_demand_zones(
    candles: &[ReplayCandle],
    structures: &[StructureEvent],
    current_candle_time: i64,
    lookback_count: usize,
) -> Vec<SupplyDemandZoneItem> {
    if candles.is_empty() || structures.is_empty() {
        return Vec::new();
    }

    let filtered_events: Vec<&StructureEvent> = structures
        .iter()
        .filter(|s| s.time <= current_candle_time)
        .collect();
    let start_slice = filtered_events.len().saturating_sub(lookback_count);
    let relevant_events = &filtered_events[start_slice..];

    let mut raw_zones: Vec<SupplyDemandZoneItem> = Vec::new();

    for s in relevant_events {
        let type_upper = s.event_type.to_uppercase();
        let dir_upper = s.direction.to_uppercase();

        let is_hh_lh = type_upper.contains("HH") || type_upper.contains("LH");
        let is_hl_ll = type_upper.contains("HL") || type_upper.contains("LL");
        let is_choch_bos = type_upper.contains("CHOCH") || type_upper.contains("BOS");

        if !is_hh_lh && !is_hl_ll && !is_choch_bos {
            continue;
        }
        let is_supply = is_hh_lh || (is_choch_bos && dir_upper.contains("BEAR"));
        let is_demand = is_hl_ll || (is_choch_bos && dir_upper.contains("BULL"));
        if !is_supply && !is_demand {
            continue;
        }

        let mut lo: isize = 0;
        let mut hi: isize = (candles.len() as isize) - 1;
        let mut candle_idx: isize = -1;
        while lo <= hi {
            let mid = (lo + hi) >> 1;
            if candles[mid as usize].time <= s.time {
                candle_idx = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        if candle_idx < 0 {
            candle_idx = 0;
        }
        let c_idx = candle_idx as usize;
        let origin = &candles[c_idx];

        let zone_type = if is_supply { "SUPPLY" } else { "DEMAND" };
        let (top_price, bottom_price) = if is_supply {
            let top = origin.high.max(s.price);
            let body_max = origin.open.max(origin.close);
            let thickness = 1.8f64.max((origin.high - origin.low) * 0.45);
            let mut bot = origin.low.max(body_max.min(top - thickness));
            if top - bot < 1.2 {
                bot = top - 1.8;
            }
            (top, bot)
        } else {
            let bot = origin.low.min(s.price);
            let body_min = origin.open.min(origin.close);
            let thickness = 1.8f64.max((origin.high - origin.low) * 0.45);
            let mut top = origin.high.min(body_min.max(bot + thickness));
            if top - bot < 1.2 {
                top = bot + 1.8;
            }
            (top, bot)
        };

        let mut is_mitigated = false;
        let mut end_time = current_candle_time;
        for c in &candles[(c_idx + 1).min(candles.len())..] {
            if c.time > current_candle_time {
                break;
            }
            if (is_supply && c.high > top_price) || (!is_supply && c.low < bottom_price) {
                is_mitigated = true;
                end_time = c.time;
                break;
            }
        }

        raw_zones.push(SupplyDemandZoneItem {
            id: format!("{}-{}-{:.1}", zone_type, s.time, top_price),
            zone_type: zone_type.to_string(),
            top_price,
            bottom_price,
            start_time: s.time,
            end_time,
            is_mitigated,
            label: format!("{} [{:.1} - {:.1}]", zone_type, bottom_price, top_price),
        });
    }

    raw_zones.sort_by(|a, b| b.start_time.cmp(&a.start_time));
    let mut unique: Vec<SupplyDemandZoneItem> = Vec::new();
    for z in raw_zones {
        let dup = unique.iter().any(|ex| {
            ex.zone_type == z.zone_type
                && (ex.top_price - z.top_price).abs() <= 0.6
                && (ex.bottom_price - z.bottom_price).abs() <= 0.6
        });
        if !dup {
            unique.push(z);
        }
    }
    unique.reverse();
    unique
}

pub fn calculate_liquidity_pools(
    candles: &[ReplayCandle],
    structures: &[StructureEvent],
    current_candle_time: i64,
    lookback_count: usize,
) -> Vec<LiquidityPoolItem> {
    if candles.is_empty() || structures.is_empty() {
        return Vec::new();
    }

    let filtered: Vec<&StructureEvent> = structures
        .iter()
        .filter(|s| s.time <= current_candle_time)
        .collect();
    let start_slice = filtered.len().saturating_sub(lookback_count);
    let relevant = &filtered[start_slice..];

    let mut raw: Vec<LiquidityPoolItem> = Vec::new();

    for (idx, s) in relevant.iter().enumerate() {
        let tu = s.event_type.to_uppercase();
        let is_high = tu.contains("HH") || tu.contains("LH");
        let is_low = tu.contains("LL") || tu.contains("HL");
        if !is_high && !is_low {
            continue;
        }
        let pool_type = if is_high { "BSL" } else { "SSL" };

        let has_equal = relevant.iter().enumerate().any(|(o_idx, other)| {
            if o_idx == idx {
                return false;
            }
            let otu = other.event_type.to_uppercase();
            let same_side = (is_high && (otu.contains("HH") || otu.contains("LH")))
                || (is_low && (otu.contains("LL") || otu.contains("HL")));
            same_side
                && (other.price - s.price).abs() <= 0.30
                && (other.time - s.time).abs() > 1800
        });

        let mut lo: isize = 0;
        let mut hi: isize = (candles.len() as isize) - 1;
        let mut candle_idx: usize = 0;
        while lo <= hi {
            let mid = (lo + hi) >> 1;
            if candles[mid as usize].time <= s.time {
                candle_idx = mid as usize;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }

        let mut is_swept = false;
        let mut end_time = current_candle_time;
        for c in &candles[(candle_idx + 1).min(candles.len())..] {
            if c.time > current_candle_time {
                break;
            }
            if (is_high && c.high >= s.price + 0.15) || (!is_high && c.low <= s.price - 0.15) {
                is_swept = true;
                end_time = c.time;
                break;
            }
        }

        let prefix = if has_equal {
            if is_high { "EQH" } else { "EQL" }
        } else {
            pool_type
        };

        raw.push(LiquidityPoolItem {
            id: format!("{}-{}-{:.2}", pool_type, s.time, s.price),
            pool_type: pool_type.to_string(),
            price: s.price,
            start_time: s.time,
            end_time,
            is_swept,
            label: format!("{} [{:.2}]", prefix, s.price),
        });
    }

    raw.sort_by(|a, b| b.start_time.cmp(&a.start_time));
    let mut unique: Vec<LiquidityPoolItem> = Vec::new();
    for p in raw {
        let dup = unique
            .iter()
            .any(|ex| ex.pool_type == p.pool_type && (ex.price - p.price).abs() <= 0.35);
        if !dup {
            unique.push(p);
        }
    }
    unique.reverse();
    unique
}

fn calculate_period_levels(
    current_candle: &ReplayCandle,
    all_candles: &[ReplayCandle],
    period_candles: &[ReplayCandle],
    prefix_high: &str,
    prefix_low: &str,
    period_tag: &str,
    period_seconds: i64,
) -> Vec<LiquidityLevelItem> {
    if period_candles.len() < 2 {
        return Vec::new();
    }

    let mut active_idx: isize = -1;
    for (i, c) in period_candles.iter().enumerate().rev() {
        if c.time <= current_candle.time {
            active_idx = i as isize;
            break;
        }
    }
    if active_idx < 1 {
        return Vec::new();
    }

    let mut results = Vec::new();
    let total = all_candles.len();
    let mut candle_ptr = 0usize;

    for idx in 1..=(active_idx as usize) {
        let prev = &period_candles[idx - 1];
        let curr = &period_candles[idx];
        let is_active = idx == active_idx as usize;

        let high_price = prev.high;
        let low_price = prev.low;

        while candle_ptr < total && all_candles[candle_ptr].time < prev.time {
            candle_ptr += 1;
        }
        let mut start_time = prev.time;
        if candle_ptr < total && all_candles[candle_ptr].time < curr.time {
            start_time = all_candles[candle_ptr].time;
        }

        let end_time = if is_active {
            current_candle.time
        } else {
            let cutoff = period_candles
                .get(idx + 1)
                .map(|n| n.time)
                .unwrap_or(curr.time + period_seconds);
            let mut last_bar = curr.time;
            let mut e_ptr = candle_ptr;
            while e_ptr < total && all_candles[e_ptr].time < cutoff {
                last_bar = all_candles[e_ptr].time;
                e_ptr += 1;
            }
            last_bar
        };

        let mut max_high = f64::NEG_INFINITY;
        let mut min_low = f64::INFINITY;
        let mut broken_h = false;
        let mut broken_l = false;
        let mut has_candles = false;

        let mut scan_ptr = candle_ptr;
        while scan_ptr < total && all_candles[scan_ptr].time <= end_time {
            let c = &all_candles[scan_ptr];
            has_candles = true;
            if c.high > max_high {
                max_high = c.high;
            }
            if c.low < min_low {
                min_low = c.low;
            }
            if c.close >= high_price {
                broken_h = true;
            }
            if c.close <= low_price {
                broken_l = true;
            }
            scan_ptr += 1;
        }

        if !has_candles && is_active {
            max_high = current_candle.high;
            min_low = current_candle.low;
            broken_h = current_candle.close >= high_price;
            broken_l = current_candle.close <= low_price;
        }

        let status_h = if broken_h {
            "BROKEN"
        } else if max_high >= high_price {
            "SWEPT"
        } else {
            "UNTOUCHED"
        };
        let status_l = if broken_l {
            "BROKEN"
        } else if min_low <= low_price {
            "SWEPT"
        } else {
            "UNTOUCHED"
        };

        let period_label = format!("{}_{}", period_tag, format_utc_date(curr.time));

        results.push(LiquidityLevelItem {
            id: format!("{}-{}-{:.2}", prefix_high, start_time, high_price),
            level_type: prefix_high.to_string(),
            price: high_price,
            start_time,
            end_time,
            status: status_h.to_string(),
            label: format!("{} {:.2}", prefix_high, high_price),
            period_label: period_label.clone(),
        });
        results.push(LiquidityLevelItem {
            id: format!("{}-{}-{:.2}", prefix_low, start_time, low_price),
            level_type: prefix_low.to_string(),
            price: low_price,
            start_time,
            end_time,
            status: status_l.to_string(),
            label: format!("{} {:.2}", prefix_low, low_price),
            period_label,
        });
    }

    results
}

pub fn calculate_daily_liquidity_levels(
    current_candle: &ReplayCandle,
    all_candles: &[ReplayCandle],
    d1_candles: &[ReplayCandle],
) -> Vec<LiquidityLevelItem> {
    calculate_period_levels(current_candle, all_candles, d1_candles, "PDH", "PDL", "D", 86_400)
}

pub fn calculate_weekly_liquidity_levels(
    current_candle: &ReplayCandle,
    all_candles: &[ReplayCandle],
    w1_candles: &[ReplayCandle],
) -> Vec<LiquidityLevelItem> {
    calculate_period_levels(
        current_candle,
        all_candles,
        w1_candles,
        "PWH",
        "PWL",
        "W",
        7 * 86_400,
    )
}

struct SessionBucket {
    session: &'static str,
    type_h: &'static str,
    type_l: &'static str,
    day_key: String,
    day_start: i64,
    start_time: i64,
    session_end_time: i64,
    high: f64,
    low: f64,
}

pub fn calculate_session_liquidity_levels(
    current_candle: &ReplayCandle,
    all_candles: &[ReplayCandle],
) -> Vec<LiquidityLevelItem> {
    if all_candles.is_empty() {
        return Vec::new();
    }

    let cutoff_time = current_candle.time - 7 * 86_400;
    let mut start_idx = 0usize;
    let mut lo: isize = 0;
    let mut hi: isize = (all_candles.len() as isize) - 1;
    while lo <= hi {
        let mid = (lo + hi) >> 1;
        if all_candles[mid as usize].time >= cutoff_time {
            start_idx = mid as usize;
            hi = mid - 1;
        } else {
            lo = mid + 1;
        }
    }

    let mut buckets: BTreeMap<String, SessionBucket> = BTreeMap::new();
    let mut order: Vec<String> = Vec::new();

    for c in &all_candles[start_idx..] {
        if c.time > current_candle.time {
            break;
        }
        let hour = utc_hour(c.time);
        let (sess, th, tl) = if (1..10).contains(&hour) {
            ("ASIA", "ASIA_H", "ASIA_L")
        } else if (10..15).contains(&hour) {
            ("LON", "LON_H", "LON_L")
        } else if (15..24).contains(&hour) {
            ("NY", "NY_H", "NY_L")
        } else {
            continue;
        };

        let day_key = format_utc_date(c.time);
        let bucket_key = format!("{}_{}", day_key, sess);
        if let Some(b) = buckets.get_mut(&bucket_key) {
            if c.high > b.high {
                b.high = c.high;
            }
            if c.low < b.low {
                b.low = c.low;
            }
            b.session_end_time = c.time;
        } else {
            order.push(bucket_key.clone());
            buckets.insert(
                bucket_key,
                SessionBucket {
                    session: sess,
                    type_h: th,
                    type_l: tl,
                    day_key,
                    day_start: day_start_utc(c.time),
                    start_time: c.time,
                    session_end_time: c.time,
                    high: c.high,
                    low: c.low,
                },
            );
        }
    }

    let mut results = Vec::new();
    for key in order {
        let Some(b) = buckets.get(&key) else {
            continue;
        };
        let close_hour: i64 = match b.session {
            "ASIA" => 10,
            "LON" => 15,
            _ => 24,
        };
        let proj_end_time = b.day_start + close_hour * 3600;

        let mut max_high_after = f64::NEG_INFINITY;
        let mut min_low_after = f64::INFINITY;
        let mut broken_h = false;
        let mut broken_l = false;

        for ec in &all_candles[start_idx..] {
            if ec.time > current_candle.time {
                break;
            }
            if ec.time > b.session_end_time {
                if ec.high > max_high_after {
                    max_high_after = ec.high;
                }
                if ec.low < min_low_after {
                    min_low_after = ec.low;
                }
                if ec.close >= b.high {
                    broken_h = true;
                }
                if ec.close <= b.low {
                    broken_l = true;
                }
            }
        }

        let status_h = if broken_h {
            "BROKEN"
        } else if max_high_after >= b.high {
            "SWEPT"
        } else {
            "UNTOUCHED"
        };
        let status_l = if broken_l {
            "BROKEN"
        } else if min_low_after <= b.low {
            "SWEPT"
        } else {
            "UNTOUCHED"
        };

        let period_label = format!("{}_{}", b.day_key, b.session);
        results.push(LiquidityLevelItem {
            id: format!("{}-{}-{:.2}", b.type_h, b.start_time, b.high),
            level_type: b.type_h.to_string(),
            price: b.high,
            start_time: b.start_time,
            end_time: proj_end_time,
            status: status_h.to_string(),
            label: format!("{} H {:.2}", b.session, b.high),
            period_label: period_label.clone(),
        });
        results.push(LiquidityLevelItem {
            id: format!("{}-{}-{:.2}", b.type_l, b.start_time, b.low),
            level_type: b.type_l.to_string(),
            price: b.low,
            start_time: b.start_time,
            end_time: proj_end_time,
            status: status_l.to_string(),
            label: format!("{} L {:.2}", b.session, b.low),
            period_label,
        });
    }

    results
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_candles() -> Vec<ReplayCandle> {
        vec![
            ReplayCandle { time: 1700000000, open: 2000.0, high: 2010.0, low: 1995.0, close: 2005.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 1700000900, open: 2005.0, high: 2018.0, low: 2002.0, close: 2015.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 1700001800, open: 2015.0, high: 2020.0, low: 2008.0, close: 2010.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 1700086400, open: 2010.0, high: 2025.0, low: 2004.0, close: 2022.0, volume: None, ema200: None, spread: None },
            ReplayCandle { time: 1700691200, open: 2022.0, high: 2030.0, low: 2012.0, close: 2018.0, volume: None, ema200: None, spread: None },
        ]
    }

    fn sample_structures() -> Vec<StructureEvent> {
        vec![
            StructureEvent { time: 1700000900, event_type: "HH".into(), direction: "".into(), price: 2018.0, timeframe: "M15".into(), status: "".into(), previous_time: None, previous_price: None },
            StructureEvent { time: 1700001800, event_type: "LL".into(), direction: "".into(), price: 2008.0, timeframe: "M15".into(), status: "".into(), previous_time: None, previous_price: None },
        ]
    }

    #[test]
    fn supply_demand_matches_ts_characterization() {
        let zones = calculate_supply_demand_zones(&sample_candles(), &sample_structures(), 1700691200, 80);
        assert_eq!(zones.len(), 2);
        assert_eq!(zones[0].id, "SUPPLY-1700000900-2018.0");
        assert!((zones[0].bottom_price - 2010.8).abs() < 1e-6);
        assert!(zones[0].is_mitigated);
        assert_eq!(zones[1].id, "DEMAND-1700001800-2013.4");
        assert!((zones[1].top_price - 2013.4).abs() < 1e-6);
        assert!(zones[1].is_mitigated);
    }

    #[test]
    fn liquidity_pools_match_ts_characterization() {
        let pools = calculate_liquidity_pools(&sample_candles(), &sample_structures(), 1700691200, 80);
        assert_eq!(pools.len(), 2);
        assert_eq!(pools[0].id, "BSL-1700000900-2018.00");
        assert!(pools[0].is_swept);
        assert_eq!(pools[1].id, "SSL-1700001800-2008.00");
        assert!(pools[1].is_swept);
    }

    #[test]
    fn daily_weekly_session_levels_match_ts_characterization() {
        let c = sample_candles();
        let last = c.last().unwrap();
        let daily = calculate_daily_liquidity_levels(last, &c, &c);
        assert_eq!(daily.len(), 8);
        assert_eq!(daily[0].id, "PDH-1700000000-2010.00");
        assert_eq!(daily[0].status, "BROKEN");
        assert_eq!(daily[7].id, "PDL-1700086400-2004.00");
        assert_eq!(daily[7].status, "SWEPT");

        let weekly = calculate_weekly_liquidity_levels(last, &c, &c);
        assert_eq!(weekly.len(), 8);
        assert_eq!(weekly[0].id, "PWH-1700000000-2010.00");
        assert_eq!(weekly[7].status, "SWEPT");

        let sess = calculate_session_liquidity_levels(last, &c);
        assert_eq!(sess.len(), 4);
        assert_eq!(sess[0].id, "NY_H-1700086400-2025.00");
        assert_eq!(sess[0].status, "SWEPT");
        assert_eq!(sess[1].status, "UNTOUCHED");
    }
}
