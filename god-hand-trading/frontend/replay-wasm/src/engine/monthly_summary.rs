use std::collections::BTreeMap;

use crate::types::{civil_from_days, ActivePositionItem};

const MONTH_NAMES: [&str; 12] = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];

#[derive(Debug, Clone, PartialEq)]
pub struct MonthlySummaryRow {
    pub year: i64,
    pub month: u32,
    pub month_label: String,
    pub trades: usize,
    pub wins: usize,
    pub losses: usize,
    pub win_rate: f64,
    pub profit: f64,
    pub loss: f64,
    pub net_profit: f64,
    pub return_pct: f64,
}

pub fn entry_year_month(ts: i64) -> (i64, u32) {
    let days = ts.div_euclid(86_400);
    let (year, month, _) = civil_from_days(days);
    (year, month)
}

/// Group non-rejected positions by entry (year, month) using strict Net_Profit.
pub fn compute_monthly_summary(
    positions: &[ActivePositionItem],
    initial_balance: f64,
) -> Vec<MonthlySummaryRow> {
    let base = if initial_balance > 0.0 {
        initial_balance
    } else {
        1000.0
    };

    let mut buckets: BTreeMap<(i64, u32), (usize, usize, usize, f64, f64, f64)> = BTreeMap::new();

    for p in positions {
        if p.is_rejected {
            continue;
        }
        let key = entry_year_month(p.entry_time);
        let entry = buckets.entry(key).or_insert((0, 0, 0, 0.0, 0.0, 0.0));
        entry.0 += 1; // trades
        if p.net_profit > 0.0 {
            entry.1 += 1; // wins
            entry.3 += p.net_profit; // profit
        } else if p.net_profit < 0.0 {
            entry.2 += 1; // losses
            entry.4 += p.net_profit; // loss (negative)
        }
        entry.5 += p.net_profit; // net_profit
    }

    buckets
        .into_iter()
        .map(|((year, month), (trades, wins, losses, profit, loss, net_profit))| {
            let month_name = MONTH_NAMES
                .get((month as usize).saturating_sub(1))
                .copied()
                .unwrap_or("Unknown");
            let win_rate = if trades > 0 {
                (wins as f64 / trades as f64) * 100.0
            } else {
                0.0
            };
            let return_pct = (net_profit / base) * 100.0;
            MonthlySummaryRow {
                year,
                month,
                month_label: format!("{} {}", month_name, year),
                trades,
                wins,
                losses,
                win_rate,
                profit: (profit * 100.0).round() / 100.0,
                loss: (loss * 100.0).round() / 100.0,
                net_profit: (net_profit * 100.0).round() / 100.0,
                return_pct,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mk_pos(ticket: i64, entry_time: i64, net_profit: f64, is_rejected: bool) -> ActivePositionItem {
        ActivePositionItem {
            ticket,
            trade_type: "BUY".into(),
            entry_time,
            exit_time: Some(entry_time + 900),
            lot_size: 0.1,
            entry_price: 2000.0,
            current_price: 2005.0,
            sl: None,
            tp: None,
            original_sl: None,
            original_tp: None,
            sl_history: vec![],
            tp_history: vec![],
            expansion_count: 0,
            is_be_active: false,
            protection_activated_time: None,
            max_favorable_points: 0,
            max_adverse_points: 0,
            status: "Closed".into(),
            close_reason: Some("TP".into()),
            net_profit,
            is_closed: true,
            is_rejected,
            reject_reason: None,
        }
    }

    #[test]
    fn groups_by_month_and_skips_rejected() {
        let positions = vec![
            mk_pos(1, 1735689600, 120.0, false), // 2025-01-01
            mk_pos(2, 1735776000, -40.0, false), // 2025-01-02
            mk_pos(3, 1735862400, 999.0, true),  // rejected -> skipped
            mk_pos(4, 1738368000, 50.0, false),  // 2025-02-01
        ];
        let rows = compute_monthly_summary(&positions, 1000.0);
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].month_label, "January 2025");
        assert_eq!(rows[0].trades, 2);
        assert_eq!(rows[0].wins, 1);
        assert_eq!(rows[0].losses, 1);
        assert!((rows[0].win_rate - 50.0).abs() < 1e-6);
        assert!((rows[0].net_profit - 80.0).abs() < 1e-6);
        assert!((rows[0].return_pct - 8.0).abs() < 1e-6);
        assert_eq!(rows[1].month_label, "February 2025");
        assert!((rows[1].net_profit - 50.0).abs() < 1e-6);
    }
}
