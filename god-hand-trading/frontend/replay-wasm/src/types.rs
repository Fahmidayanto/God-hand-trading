use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ReplayCandle {
    pub time: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    #[serde(default)]
    pub volume: Option<f64>,
    #[serde(default)]
    pub ema200: Option<f64>,
    #[serde(default)]
    pub spread: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StructureEvent {
    pub time: i64,
    #[serde(rename = "type", default)]
    pub event_type: String,
    #[serde(default)]
    pub direction: String,
    pub price: f64,
    #[serde(default)]
    pub timeframe: String,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub previous_time: Option<i64>,
    #[serde(default)]
    pub previous_price: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ReplayTrade {
    pub ticket: i64,
    #[serde(rename = "type", default)]
    pub trade_type: String,
    #[serde(default)]
    pub entry_time: Option<i64>,
    #[serde(default)]
    pub exit_time: Option<i64>,
    #[serde(default)]
    pub entry_price: Option<f64>,
    #[serde(default)]
    pub exit_price: Option<f64>,
    #[serde(default)]
    pub sl: Option<f64>,
    #[serde(default)]
    pub tp: Option<f64>,
    #[serde(default)]
    pub lot_size: Option<f64>,
    #[serde(default)]
    pub spread_cost: Option<f64>,
    #[serde(default)]
    pub commission: Option<f64>,
    #[serde(default)]
    pub swap: Option<f64>,
    #[serde(rename = "Net_Profit", alias = "net_profit", default)]
    pub net_profit: Option<f64>,
    #[serde(default)]
    pub session: String,
    #[serde(default)]
    pub reject_reason: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReplayData {
    #[serde(default)]
    pub candles: Vec<ReplayCandle>,
    #[serde(default)]
    pub structures: Vec<StructureEvent>,
    #[serde(default)]
    pub trades: Vec<ReplayTrade>,
    #[serde(default)]
    pub h1_candles: Vec<ReplayCandle>,
    #[serde(default)]
    pub h4_candles: Vec<ReplayCandle>,
    #[serde(default)]
    pub d1_candles: Vec<ReplayCandle>,
    #[serde(default)]
    pub w1_candles: Vec<ReplayCandle>,
    #[serde(default)]
    pub symbol: Option<String>,
    #[serde(default)]
    pub timeframe: Option<String>,
}

/// Exact match to DEFAULT_ENTRY_FILTER_PARAMS in replay-engine.ts.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct EntryFilterParams {
    pub entry_choch: bool,
    pub entry_bos: bool,
    pub entry_bos_cycle_2_plus: bool,
    pub max_bos_cycle: usize,
    pub h1_ema200_filter: bool,
    pub h4_ema_filter: bool,
    pub ema_slope_filter: bool,
    pub body_ratio_filter: bool,
    pub session_filter: bool,
    pub ema_stretch_filter: bool,
    pub bos_cycle_filter: bool,
}

impl Default for EntryFilterParams {
    fn default() -> Self {
        Self {
            entry_choch: true,
            entry_bos: true,
            entry_bos_cycle_2_plus: true,
            max_bos_cycle: 2,
            h1_ema200_filter: true,
            h4_ema_filter: true,
            ema_slope_filter: true,
            body_ratio_filter: false,
            session_filter: false,
            ema_stretch_filter: true,
            bos_cycle_filter: true,
        }
    }
}

/// Exact match to DEFAULT_STRATEGY_PARAMS in replay-engine.ts.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StrategyParams {
    pub trailing_distance: f64,
    pub tp_trigger: f64,
    pub tp_ekspansi: f64,
    pub max_ekspansi: usize,
    pub enable_breakeven: bool,
    pub breakeven_trigger: f64,
    pub breakeven_buffer: f64,
    pub lot_override: f64,
    pub initial_tp_dist: f64,
    pub sl_safety_buffer: f64,
    pub min_sl_dist: f64,
    pub max_sl_dist: f64,
    pub force_24h_close: bool,
    pub enable_profit_target_exit: bool,
    pub profit_target_exit_usd: f64,
    pub use_atr_sltp: bool,
    pub atr_period: usize,
    pub atr_sl_multiplier: f64,
    pub atr_tp_multiplier: f64,
    pub use_price_ratio_scaling: bool,
    pub base_reference_price: f64,
}

impl Default for StrategyParams {
    fn default() -> Self {
        Self {
            trailing_distance: 30.0,
            tp_trigger: 10.0,
            tp_ekspansi: 20.0,
            max_ekspansi: 0,
            enable_breakeven: false,
            breakeven_trigger: 15.0,
            breakeven_buffer: 1.0,
            lot_override: 0.05,
            initial_tp_dist: 30.0,
            sl_safety_buffer: 10.0,
            min_sl_dist: 15.0,
            max_sl_dist: 30.0,
            force_24h_close: true,
            enable_profit_target_exit: false,
            profit_target_exit_usd: 300.0,
            use_atr_sltp: false,
            atr_period: 14,
            atr_sl_multiplier: 1.5,
            atr_tp_multiplier: 2.0,
            use_price_ratio_scaling: true,
            base_reference_price: 2000.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StructureLineItem {
    pub price: f64,
    #[serde(rename = "startTime")]
    pub start_time: i64,
    #[serde(rename = "endTime")]
    pub end_time: i64,
    pub color: String,
    #[serde(rename = "lineWidth")]
    pub line_width: f64,
    /// 0 = Solid, 1 = Dotted, 2 = Dashed (matches lightweight-charts LineStyle)
    #[serde(rename = "lineStyle")]
    pub line_style: u8,
    pub label: String,
    #[serde(rename = "isResistance")]
    pub is_resistance: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SupplyDemandZoneItem {
    pub id: String,
    #[serde(rename = "type")]
    pub zone_type: String,
    #[serde(rename = "topPrice")]
    pub top_price: f64,
    #[serde(rename = "bottomPrice")]
    pub bottom_price: f64,
    #[serde(rename = "startTime")]
    pub start_time: i64,
    #[serde(rename = "endTime")]
    pub end_time: i64,
    #[serde(rename = "isMitigated")]
    pub is_mitigated: bool,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LiquidityPoolItem {
    pub id: String,
    #[serde(rename = "type")]
    pub pool_type: String,
    pub price: f64,
    #[serde(rename = "startTime")]
    pub start_time: i64,
    #[serde(rename = "endTime")]
    pub end_time: i64,
    #[serde(rename = "isSwept")]
    pub is_swept: bool,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LiquidityLevelItem {
    pub id: String,
    #[serde(rename = "type")]
    pub level_type: String,
    pub price: f64,
    #[serde(rename = "startTime")]
    pub start_time: i64,
    #[serde(rename = "endTime")]
    pub end_time: i64,
    pub status: String,
    pub label: String,
    #[serde(rename = "periodLabel")]
    pub period_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TrailingSimResult {
    pub initial_sl: f64,
    pub initial_tp: Option<f64>,
    pub sl: f64,
    pub tp: Option<f64>,
    pub sl_history: Vec<f64>,
    pub tp_history: Vec<f64>,
    pub close_reason: Option<String>,
    pub be_triggered: bool,
    pub is_closed_simulated: bool,
    pub exit_price_simulated: Option<f64>,
    pub exit_time_simulated: Option<i64>,
    pub protection_activated_time: Option<i64>,
    pub expansion_count: usize,
    pub max_favorable_points: i64,
    pub max_adverse_points: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ActivePositionItem {
    pub ticket: i64,
    pub trade_type: String,
    pub entry_time: i64,
    pub exit_time: Option<i64>,
    pub lot_size: f64,
    pub entry_price: f64,
    pub current_price: f64,
    pub sl: Option<f64>,
    pub tp: Option<f64>,
    pub original_sl: Option<f64>,
    pub original_tp: Option<f64>,
    pub sl_history: Vec<f64>,
    pub tp_history: Vec<f64>,
    pub expansion_count: usize,
    pub is_be_active: bool,
    pub protection_activated_time: Option<i64>,
    pub max_favorable_points: i64,
    pub max_adverse_points: i64,
    pub status: String,
    pub close_reason: Option<String>,
    /// Strict Net Profit (includes commission & swap)
    pub net_profit: f64,
    pub is_closed: bool,
    pub is_rejected: bool,
    pub reject_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TradeStats {
    pub total: usize,
    pub wins: usize,
    pub losses: usize,
    pub rejected: usize,
    pub three_brain_exits: usize,
    pub running_net_profit: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct LayerToggles {
    pub structure_lines: bool,
    pub supply_demand: bool,
    pub liquidity_pools: bool,
    pub equal_hl: bool,
    pub clear_swings: bool,
    pub fvg: bool,
    pub pdh_pdl: bool,
    pub pwh_pwl: bool,
    pub sessions: bool,
    pub ma20: bool,
    pub ma50: bool,
    pub trades_overlay: bool,
}

impl Default for LayerToggles {
    fn default() -> Self {
        Self {
            structure_lines: true,
            supply_demand: true,
            liquidity_pools: false,
            equal_hl: false,
            clear_swings: false,
            fvg: false,
            pdh_pdl: true,
            pwh_pwl: false,
            sessions: true,
            ma20: true,
            ma50: true,
            trades_overlay: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct PositionPlanner {
    pub is_long: bool,
    pub entry_price: f64,
    pub sl_price: f64,
    pub tp_price: f64,
    pub lot_size: f64,
    pub start_idx: usize,
    pub duration_bars: usize,
}

impl PositionPlanner {
    pub fn risk_distance(&self) -> f64 {
        (self.entry_price - self.sl_price).abs()
    }
    pub fn reward_distance(&self) -> f64 {
        (self.tp_price - self.entry_price).abs()
    }
    pub fn risk_reward_ratio(&self) -> f64 {
        let r = self.risk_distance();
        if r > 0.0 { self.reward_distance() / r } else { 0.0 }
    }
    pub fn risk_usd(&self, contract_size: f64) -> f64 {
        self.risk_distance() * self.lot_size * contract_size
    }
    pub fn reward_usd(&self, contract_size: f64) -> f64 {
        self.reward_distance() * self.lot_size * contract_size
    }
}

pub const INITIAL_BALANCE: f64 = 1000.0;

pub fn get_timestamp_seconds(ts: i64) -> i64 {
    if ts > 1_000_000_000_000 {
        ts / 1000
    } else {
        ts
    }
}

pub fn format_mt5_time(ts: i64) -> String {
    if ts <= 0 {
        return String::new();
    }
    let days = ts.div_euclid(86_400);
    let secs = ts.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    let hour = secs / 3600;
    let minute = (secs % 3600) / 60;
    let second = secs % 60;
    format!(
        "{:04}.{:02}.{:02} {:02}:{:02}:{:02}",
        year, month, day, hour, minute, second
    )
}

pub fn format_utc_date(ts: i64) -> String {
    let days = ts.div_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    format!("{:04}-{:02}-{:02}", year, month, day)
}

pub fn utc_hour(ts: i64) -> u32 {
    (ts.rem_euclid(86_400) / 3600) as u32
}

/// 0 = Sunday, 1 = Monday, ..., 4 = Thursday, ..., 6 = Saturday (matches JS Date.getUTCDay()).
pub fn utc_weekday(ts: i64) -> u32 {
    let days = ts.div_euclid(86_400);
    // 1970-01-01 (day 0) was Thursday (4)
    (days + 4).rem_euclid(7) as u32
}

pub fn day_start_utc(ts: i64) -> i64 {
    ts.div_euclid(86_400) * 86_400
}

/// Howard Hinnant's civil_from_days algorithm (no external chrono crate needed).
pub fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = if m <= 2 { y + 1 } else { y };
    (y, m, d)
}
