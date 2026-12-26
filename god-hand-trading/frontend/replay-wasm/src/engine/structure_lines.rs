use crate::types::{ReplayCandle, ReplayData, StructureEvent, StructureLineItem};

const LINE_STYLE_SOLID: u8 = 0;
const LINE_STYLE_DOTTED: u8 = 1;
const LINE_STYLE_DASHED: u8 = 2;

pub fn get_simple_moving_average(
    candles: &[ReplayCandle],
    end_index: usize,
    period: usize,
) -> Option<f64> {
    if period == 0 || end_index + 1 < period || end_index >= candles.len() {
        return None;
    }
    let start = end_index + 1 - period;
    let total: f64 = candles[start..=end_index].iter().map(|c| c.close).sum();
    Some(total / (period as f64))
}

pub fn get_last_accepted_ll(entry_time: i64, structures: &[StructureEvent]) -> Option<f64> {
    let mut last = None;
    for event in structures {
        if event.time > entry_time {
            break;
        }
        if event.event_type.eq_ignore_ascii_case("LL") {
            last = Some(event.price);
        }
    }
    last
}

pub fn get_last_accepted_hh(entry_time: i64, structures: &[StructureEvent]) -> Option<f64> {
    let mut last = None;
    for event in structures {
        if event.time > entry_time {
            break;
        }
        if event.event_type.eq_ignore_ascii_case("HH") {
            last = Some(event.price);
        }
    }
    last
}

fn lower_bound_time(candles: &[ReplayCandle], target: i64) -> usize {
    let mut lo = 0usize;
    let mut hi = candles.len();
    while lo < hi {
        let mid = (lo + hi) >> 1;
        if candles[mid].time < target {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    lo
}

fn is_level_broken_at_playhead(
    structures: &[StructureEvent],
    h: &StructureEvent,
    playhead_time: i64,
) -> bool {
    let h_type = h.event_type.to_uppercase();
    if !matches!(h_type.as_str(), "HH" | "LL" | "LH" | "HL") {
        return false;
    }
    let is_high = h_type == "HH" || h_type == "LH";

    structures.iter().any(|b| {
        let b_type = b.event_type.to_uppercase();
        if b_type != "BOS" && b_type != "CHOCH" {
            return false;
        }
        if b.time <= h.time || b.time > playhead_time {
            return false;
        }
        let b_dir = b.direction.to_uppercase();
        let price_match = (b.price - h.price).abs() <= 0.08
            || b.previous_price.map(|p| (p - h.price).abs() <= 0.0).unwrap_or(false);
        (is_high && b_dir == "BULLISH" && price_match)
            || (!is_high && b_dir == "BEARISH" && price_match)
    })
}

fn find_peak_valley_formation_time(
    candles: &[ReplayCandle],
    price: f64,
    stype: &str,
    event_time: i64,
) -> i64 {
    let is_high = stype == "HH" || stype == "LH";
    let start_idx = lower_bound_time(candles, event_time);
    if start_idx < candles.len() && candles[start_idx].time == event_time {
        let val = if is_high {
            candles[start_idx].high
        } else {
            candles[start_idx].low
        };
        if (val - price).abs() <= 0.08 {
            return event_time;
        }
    }
    let floor_idx = start_idx.saturating_sub(400);
    let mut i = start_idx;
    loop {
        if i < candles.len() {
            let c = &candles[i];
            let val = if is_high { c.high } else { c.low };
            if (val - price).abs() <= 0.08 {
                return c.time;
            }
        }
        if i <= floor_idx {
            break;
        }
        i -= 1;
    }
    event_time
}

fn find_level_formation_time(
    candles: &[ReplayCandle],
    structures: &[StructureEvent],
    level_price: f64,
    direction: &str,
    event_time: i64,
    timeframe: &str,
) -> Option<i64> {
    let is_bullish = direction.eq_ignore_ascii_case("BULLISH");
    let mut best_time: Option<i64> = None;
    let mut has_candle_match = false;

    for item in structures {
        let item_type = item.event_type.to_uppercase();
        let target_ok = if is_bullish {
            item_type == "HH" || item_type == "LH"
        } else {
            item_type == "LL" || item_type == "HL"
        };
        if target_ok
            && item.time < event_time
            && item.timeframe == timeframe
            && (item.price - level_price).abs() <= 0.08
        {
            let c_idx = lower_bound_time(candles, item.time);
            let is_exact_peak = candles.get(c_idx).is_some_and(|candle| {
                candle.time == item.time
                    && (if is_bullish {
                        (candle.high - level_price).abs() <= 0.08
                    } else {
                        (candle.low - level_price).abs() <= 0.08
                    })
            });
            if is_exact_peak {
                if !has_candle_match || best_time.is_some_and(|bt| item.time > bt) {
                    best_time = Some(item.time);
                    has_candle_match = true;
                }
            } else if !has_candle_match && (best_time.is_none() || best_time.is_some_and(|bt| item.time > bt)) {
                best_time = Some(item.time);
            }
        }
    }

    if !has_candle_match {
        let start_search_idx = lower_bound_time(candles, event_time);
        for offset in 1..=start_search_idx.min(400) {
            let c = &candles[start_search_idx - offset];
            let matched = if is_bullish {
                (c.high - level_price).abs() <= 0.08
            } else {
                (c.low - level_price).abs() <= 0.08
            };
            if matched {
                return Some(c.time);
            }
        }
    }

    best_time
}

pub fn compute_structure_lines_for_playhead(
    data: &ReplayData,
    current_candle_time: i64,
) -> Vec<StructureLineItem> {
    if data.candles.is_empty() || data.structures.is_empty() {
        return Vec::new();
    }

    let mut lines_to_draw: Vec<StructureLineItem> = Vec::new();

    for s in &data.structures {
        let type_upper = s.event_type.to_uppercase();
        let dir_upper = s.direction.to_uppercase();
        let is_bullish = dir_upper == "BULLISH";

        if type_upper == "BOS" || type_upper == "CHOCH" {
            if current_candle_time < s.time {
                continue;
            }
            let level_formation_time = find_level_formation_time(
                &data.candles,
                &data.structures,
                s.price,
                &s.direction,
                s.time,
                &s.timeframe,
            );
            let start_time = level_formation_time
                .or(s.previous_time)
                .unwrap_or(s.time - 900);
            let mut end_time = s.time;

            let start_idx = lower_bound_time(&data.candles, start_time + 1);
            let end_idx = lower_bound_time(&data.candles, end_time);
            for c in &data.candles[start_idx..end_idx.min(data.candles.len())] {
                let crossed = if is_bullish {
                    c.close > s.price
                } else {
                    c.close < s.price
                };
                if crossed {
                    end_time = c.time;
                    break;
                }
            }

            if start_time < end_time {
                lines_to_draw.push(StructureLineItem {
                    price: s.price,
                    start_time,
                    end_time,
                    color: if is_bullish {
                        "#10b981".to_string()
                    } else {
                        "#ef4444".to_string()
                    },
                    line_width: 2.0,
                    line_style: if type_upper == "BOS" {
                        LINE_STYLE_SOLID
                    } else {
                        LINE_STYLE_DASHED
                    },
                    label: format!("{} {:.2}", type_upper, s.price),
                    is_resistance: is_bullish,
                });
            }
        } else if matches!(type_upper.as_str(), "HH" | "LL" | "LH" | "HL") {
            if is_level_broken_at_playhead(&data.structures, s, current_candle_time) {
                continue;
            }
            let start_time =
                find_peak_valley_formation_time(&data.candles, s.price, &type_upper, s.time);
            if start_time > current_candle_time {
                continue;
            }

            let break_event = data.structures.iter().find(|b| {
                let b_type = b.event_type.to_uppercase();
                if b_type != "BOS" && b_type != "CHOCH" {
                    return false;
                }
                if b.time <= start_time || b.time > current_candle_time {
                    return false;
                }
                let prev_match = b
                    .previous_price
                    .map(|p| (p - s.price).abs() <= 0.08)
                    .unwrap_or(false);
                let price_match = (b.price - s.price).abs() <= 0.08;
                prev_match || price_match
            });

            let start_idx = lower_bound_time(&data.candles, start_time + 1);
            let max_idx = (start_idx + 20).min(data.candles.len());
            let mut end_time = current_candle_time;
            let mut broke = false;

            if let Some(be) = break_event {
                end_time = be.time.min(current_candle_time);
            } else {
                let is_high = type_upper == "HH" || type_upper == "LH";
                for c in &data.candles[start_idx.min(data.candles.len())..max_idx] {
                    if c.time > current_candle_time {
                        break;
                    }
                    let crossed = if is_high {
                        c.close > s.price
                    } else {
                        c.close < s.price
                    };
                    if crossed {
                        end_time = c.time;
                        broke = true;
                        break;
                    }
                }
                if !broke && max_idx > start_idx {
                    end_time = data.candles[max_idx - 1].time.min(current_candle_time);
                }
            }

            if start_time < end_time {
                let is_high = type_upper == "HH" || type_upper == "LH";
                lines_to_draw.push(StructureLineItem {
                    price: s.price,
                    start_time,
                    end_time,
                    color: if is_high {
                        "#60a5fa".to_string()
                    } else {
                        "#fb923c".to_string()
                    },
                    line_width: 1.5,
                    line_style: LINE_STYLE_DOTTED,
                    label: format!("{} [M15] {:.2}", type_upper, s.price),
                    is_resistance: is_high,
                });
            }
        }
    }

    lines_to_draw.sort_by_key(|l| l.start_time);
    let mut filtered: Vec<StructureLineItem> = Vec::new();

    for line in lines_to_draw {
        let is_hh = line.label.starts_with("HH") || line.label.starts_with("LH");
        let is_ll = line.label.starts_with("LL") || line.label.starts_with("HL");

        if is_hh {
            if filtered.iter().any(|ex| {
                (ex.label.starts_with("HH") || ex.label.starts_with("LH"))
                    && (ex.price - line.price).abs() <= 0.08
                    && ex.start_time == line.start_time
            }) {
                continue;
            }
            if let Some(pos) = filtered.iter().position(|ex| {
                (ex.label.starts_with("HH") || ex.label.starts_with("LH"))
                    && line.start_time <= ex.end_time
                    && line.end_time >= ex.start_time
            }) {
                if line.price <= filtered[pos].price {
                    continue;
                } else {
                    filtered[pos] = line;
                    continue;
                }
            }
        } else if is_ll {
            if filtered.iter().any(|ex| {
                (ex.label.starts_with("LL") || ex.label.starts_with("HL"))
                    && (ex.price - line.price).abs() <= 0.08
                    && ex.start_time == line.start_time
            }) {
                continue;
            }
            if let Some(pos) = filtered.iter().position(|ex| {
                (ex.label.starts_with("LL") || ex.label.starts_with("HL"))
                    && line.start_time <= ex.end_time
                    && line.end_time >= ex.start_time
            }) {
                if line.price >= filtered[pos].price {
                    continue;
                } else {
                    filtered[pos] = line;
                    continue;
                }
            }
        }

        filtered.push(line);
    }

    filtered
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> ReplayData {
        ReplayData {
            candles: vec![
                ReplayCandle { time: 1700000000, open: 2000.0, high: 2010.0, low: 1995.0, close: 2005.0, volume: None, ema200: None, spread: None },
                ReplayCandle { time: 1700000900, open: 2005.0, high: 2018.0, low: 2002.0, close: 2015.0, volume: None, ema200: None, spread: None },
                ReplayCandle { time: 1700001800, open: 2015.0, high: 2020.0, low: 2008.0, close: 2010.0, volume: None, ema200: None, spread: None },
                ReplayCandle { time: 1700086400, open: 2010.0, high: 2025.0, low: 2004.0, close: 2022.0, volume: None, ema200: None, spread: None },
                ReplayCandle { time: 1700691200, open: 2022.0, high: 2030.0, low: 2012.0, close: 2018.0, volume: None, ema200: None, spread: None },
            ],
            structures: vec![
                StructureEvent { time: 1700000900, event_type: "HH".into(), direction: "".into(), price: 2018.0, timeframe: "M15".into(), status: "".into(), previous_time: None, previous_price: None },
                StructureEvent { time: 1700001800, event_type: "LL".into(), direction: "".into(), price: 2008.0, timeframe: "M15".into(), status: "".into(), previous_time: None, previous_price: None },
            ],
            ..Default::default()
        }
    }

    #[test]
    fn matches_ts_characterization_lines() {
        let lines = compute_structure_lines_for_playhead(&sample(), 1700691200);
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0].label, "HH [M15] 2018.00");
        assert_eq!(lines[0].start_time, 1700000900);
        assert_eq!(lines[0].end_time, 1700086400);
        assert_eq!(lines[0].line_style, 1);
        assert_eq!(lines[1].label, "LL [M15] 2008.00");
        assert_eq!(lines[1].start_time, 1700001800);
        assert_eq!(lines[1].end_time, 1700691200);
        assert_eq!(lines[1].line_style, 1);
    }

    #[test]
    fn sma_and_last_accepted() {
        let d = sample();
        assert_eq!(
            get_simple_moving_average(&d.candles, 2, 3),
            Some((2005.0 + 2015.0 + 2010.0) / 3.0)
        );
        assert_eq!(get_simple_moving_average(&d.candles, 0, 3), None);
        assert_eq!(get_last_accepted_hh(1700001000, &d.structures), Some(2018.0));
        assert_eq!(get_last_accepted_ll(1700001000, &d.structures), None);
        assert_eq!(get_last_accepted_ll(1700001800, &d.structures), Some(2008.0));
    }
}
