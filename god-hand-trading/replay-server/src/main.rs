mod config;
mod store;

use std::sync::Arc;

use axum::extract::{Query, State};
use axum::http::{header, StatusCode};
use axum::response::{Html, IntoResponse, Json, Response};
use axum::routing::{get, post};
use axum::Router;
use chrono::{DateTime, Datelike, Duration, NaiveDate, TimeZone, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use tower_http::cors::{Any, CorsLayer};
use tower_http::services::ServeDir;

use crate::config::AppConfig;
use crate::store::{CandleDto, HybridStore, MonthItem, StructureDto, TradeDto};

#[derive(Debug, Deserialize)]
struct ReplayQuery {
    year_from: i32,
    month_from: u32,
    year_to: i32,
    month_to: u32,
    #[serde(default = "default_tf")]
    timeframe: String,
    #[serde(default = "default_symbol")]
    symbol: String,
    #[serde(default)]
    candles_only: bool,
}

fn default_tf() -> String {
    "M15".to_string()
}

fn default_symbol() -> String {
    "XAUUSD".to_string()
}

#[derive(Debug, Serialize)]
struct ReplayMeta {
    timeframe: String,
    date_from: String,
    date_to: String,
    total_candles: usize,
    total_structures: usize,
    total_trades: usize,
}

#[derive(Debug, Serialize)]
struct ReplayResponse {
    candles: Vec<CandleDto>,
    structures: Vec<StructureDto>,
    trades: Vec<TradeDto>,
    available_months: Vec<MonthItem>,
    meta: ReplayMeta,
}

fn last_day_of_month(year: i32, month: u32) -> Option<u32> {
    let (ny, nm) = if month == 12 { (year + 1, 1) } else { (year, month + 1) };
    let next_first = NaiveDate::from_ymd_opt(ny, nm, 1)?;
    let last = next_first - Duration::days(1);
    Some(last.day())
}

async fn health() -> impl IntoResponse {
    Json(serde_json::json!({
        "status": "ok",
        "engine": "rust-replay-server"
    }))
}

async fn get_replay(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<ReplayQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };

    let (Some(date_from), Some(last_day)) = (
        NaiveDate::from_ymd_opt(q.year_from, q.month_from, 1),
        last_day_of_month(q.year_to, q.month_to),
    ) else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "detail": "Invalid date range" }))).into_response();
    };
    let Some(date_to) = NaiveDate::from_ymd_opt(q.year_to, q.month_to, last_day) else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "detail": "Invalid date_to" }))).into_response();
    };
    if date_from > date_to {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "detail": "Start date must be before end date" }))).into_response();
    }

    let ts_from = date_from.and_hms_opt(0, 0, 0).unwrap();
    let ts_to_excl = (date_to + Duration::days(1)).and_hms_opt(0, 0, 0).unwrap();
    let tf_upper = q.timeframe.to_uppercase();
    let structure_tf = if matches!(tf_upper.as_str(), "D1" | "DAY" | "W1" | "WEEK") {
        "M15"
    } else {
        tf_upper.as_str()
    };

    let candles = match store.fetch_candles(norm_sym, &tf_upper, ts_from, ts_to_excl).await {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    };

    let (structures, trades, available_months) = if q.candles_only {
        (Vec::new(), Vec::new(), Vec::new())
    } else {
        let (st_res, tr_res) = tokio::join!(
            store.fetch_structures(norm_sym, structure_tf, ts_from, ts_to_excl),
            store.fetch_trades(norm_sym, ts_from, ts_to_excl),
        );
        let months = HybridStore::build_available_months(&candles);
        (st_res.unwrap_or_default(), tr_res.unwrap_or_default(), months)
    };

    let resp = ReplayResponse {
        meta: ReplayMeta {
            timeframe: tf_upper,
            date_from: date_from.to_string(),
            date_to: date_to.to_string(),
            total_candles: candles.len(),
            total_structures: structures.len(),
            total_trades: trades.len(),
        },
        candles,
        structures,
        trades,
        available_months,
    };

    (StatusCode::OK, Json(resp)).into_response()
}

/// Standalone pure Rust/WASM HTML page (zero React, zero Node, zero Python!).
async fn standalone_replay_html() -> Html<&'static str> {
    Html(
        r#"<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>God Hand Replay · 100% Pure Rust</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-[#f4f8ff] text-slate-900 m-0 p-0">
  <div id="replay-wasm-root"></div>
  <script type="module">
    import init, { mount_replay_app } from "/replay-wasm/replay_wasm.js";
    const params = new URLSearchParams(window.location.search);
    const symbol = params.get("symbol") || "XAUUSD";
    const apiBase = window.location.origin + "/api/v1";
    await init({ module_or_path: "/replay-wasm/replay_wasm_bg.wasm" });
    mount_replay_app("replay-wasm-root", apiBase, symbol);
  </script>
</body>
</html>"#,
    )
}

fn month_name(m: u32) -> &'static str {
    match m {
        1 => "January", 2 => "February", 3 => "March", 4 => "April",
        5 => "May", 6 => "June", 7 => "July", 8 => "August",
        9 => "September", 10 => "October", 11 => "November", 12 => "December",
        _ => "Unknown",
    }
}

fn ts_to_iso(ts: Option<i64>) -> Option<String> {
    ts.and_then(|s| DateTime::<Utc>::from_timestamp(s, 0).map(|d| d.to_rfc3339()))
}

#[derive(Debug, Deserialize)]
struct SymbolQuery {
    #[serde(default = "default_symbol")]
    symbol: String,
}

#[derive(Debug, Deserialize)]
struct ChartDataQuery {
    #[serde(default = "default_symbol")]
    symbol: String,
    #[serde(default = "default_tf")]
    timeframe: String,
    #[serde(default = "default_count")]
    count: usize,
}
fn default_count() -> usize { 100 }

#[derive(Debug, Deserialize)]
struct BacktestChartQuery {
    #[serde(default = "default_symbol")]
    symbol: String,
    #[serde(default = "default_tf")]
    timeframe: String,
    from_date: Option<String>,
    #[serde(default = "default_mode")]
    mode: String,
    center_date: Option<String>,
}
fn default_mode() -> String { "recent".to_string() }

#[derive(Debug, Deserialize)]
struct TradesHistoryQuery {
    #[serde(default = "default_days")]
    days: i64,
    #[serde(default = "default_symbol")]
    symbol: String,
}
fn default_days() -> i64 { 30 }

#[derive(Debug, Deserialize)]
struct MonthlyPnlQuery {
    #[serde(default = "default_symbol")]
    symbol: String,
    year: Option<i32>,
    month: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct MonthlyTradesQuery {
    #[serde(default = "default_symbol")]
    symbol: String,
    year: i32,
    month: u32,
}

fn tz_json() -> serde_json::Value {
    serde_json::json!({
        "broker_offset_hours": 0,
        "display_mode": "utc",
        "candle_times_are_utc": true,
    })
}

async fn get_replay_months(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<SymbolQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let start = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_candles(norm_sym, "H4", start, end_excl).await {
        Ok(candles) => (StatusCode::OK, Json(HybridStore::build_available_months(&candles))).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

async fn get_chart_data(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<ChartDataQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let count = q.count.clamp(1, 6000);
    let tf_upper = q.timeframe.to_uppercase();
    let days_back = match tf_upper.as_str() {
        "M1" => 10, "M5" => 40, "M15" => 90, "M30" => 180, _ => 365,
    };
    let end_excl = (Utc::now().date_naive() + Duration::days(2)).and_hms_opt(0, 0, 0).unwrap();
    let start = end_excl - Duration::days(days_back);
    match store.fetch_candles(norm_sym, &tf_upper, start, end_excl).await {
        Ok(mut candles) => {
            if candles.len() > count {
                let drop = candles.len() - count;
                candles.drain(0..drop);
            }
            (StatusCode::OK, Json(serde_json::json!({
                "symbol": norm_sym,
                "timeframe": q.timeframe,
                "candles": candles,
                "ema_periods": { "ema200": 200 },
                "timezone": tz_json(),
            }))).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

async fn get_backtest_chart_data(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<BacktestChartQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let tf_upper = q.timeframe.to_uppercase();
    let (start_date, end_date, mode_out) = if let Some(ref cd) = q.center_date {
        let Ok(c) = NaiveDate::parse_from_str(cd, "%Y-%m-%d") else {
            return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "detail": "Invalid center_date" }))).into_response();
        };
        (c - Duration::days(90), c + Duration::days(90), "window".to_string())
    } else if q.mode == "full" {
        let fd = q.from_date.as_deref().unwrap_or("2020-01-01");
        let s = NaiveDate::parse_from_str(fd, "%Y-%m-%d").unwrap_or_else(|_| NaiveDate::from_ymd_opt(2020, 1, 1).unwrap());
        (s, Utc::now().date_naive() + Duration::days(30), "full".to_string())
    } else {
        let s = q.from_date.as_deref()
            .and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok())
            .unwrap_or_else(|| Utc::now().date_naive() - Duration::days(180));
        (s, Utc::now().date_naive() + Duration::days(30), q.mode.clone())
    };
    let start = start_date.and_hms_opt(0, 0, 0).unwrap();
    let end_excl = end_date.and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_candles(norm_sym, &tf_upper, start, end_excl).await {
        Ok(candles) => {
            if candles.is_empty() {
                return (StatusCode::NOT_FOUND, Json(serde_json::json!({ "detail": format!("No candles for {} from {}", norm_sym, start_date) }))).into_response();
            }
            (StatusCode::OK, Json(serde_json::json!({
                "symbol": norm_sym,
                "timeframe": q.timeframe,
                "candles": candles,
                "ema_periods": { "ema200": 200 },
                "mode": mode_out,
                "candles_count": candles.len(),
                "timezone": tz_json(),
            }))).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

async fn get_backtest_chart_data_stream(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<BacktestChartQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let tf_upper = q.timeframe.to_uppercase();
    let fd = q.from_date.as_deref().unwrap_or("2020-01-01");
    let start_date = NaiveDate::parse_from_str(fd, "%Y-%m-%d").unwrap_or_else(|_| NaiveDate::from_ymd_opt(2020, 1, 1).unwrap());
    let start = start_date.and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(30)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_candles(norm_sym, &tf_upper, start, end_excl).await {
        Ok(candles) => {
            let total = candles.len();
            let p1 = serde_json::json!({ "type": "progress", "percent": 50, "step": "Loaded from Rust/MinIO", "total_estimated": total });
            let p2 = serde_json::json!({
                "type": "complete",
                "data": {
                    "symbol": norm_sym,
                    "timeframe": q.timeframe,
                    "candles": candles,
                    "ema_periods": { "ema200": 200 },
                    "mode": q.mode,
                    "timezone": tz_json(),
                }
            });
            let body = format!("{}\n{}\n", p1, p2);
            Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, "application/x-ndjson")
                .body(axum::body::Body::from(body))
                .unwrap()
                .into_response()
        }
        Err(e) => {
            let line = format!("{}\n", serde_json::json!({ "type": "error", "message": e }));
            Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, "application/x-ndjson")
                .body(axum::body::Body::from(line))
                .unwrap()
                .into_response()
        }
    }
}

async fn get_trades_history(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<TradesHistoryQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let start = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    let _days = q.days.clamp(1, 365);
    match store.fetch_trades(norm_sym, start, end_excl).await {
        Ok(rows) => {
            let mut trades: Vec<serde_json::Value> = rows.into_iter()
                .filter(|t| t.status.eq_ignore_ascii_case("EXECUTED"))
                .map(|t| {
                    let np = ((t.net_profit.unwrap_or(0.0)) * 100.0).round() / 100.0;
                    serde_json::json!({
                        "ticket": t.ticket.to_string(),
                        "symbol": norm_sym,
                        "type": t.trade_type.trim(),
                        "volume": t.lot_size.unwrap_or(0.0),
                        "open_price": t.entry_price.unwrap_or(0.0),
                        "close_price": t.exit_price.unwrap_or(0.0),
                        "profit": np,
                        "open_time": ts_to_iso(t.entry_time).unwrap_or_default(),
                        "close_time": ts_to_iso(t.exit_time).unwrap_or_default(),
                        "comment": t.reject_reason.clone().unwrap_or_default(),
                        "_sort_ts": t.exit_time.or(t.entry_time).unwrap_or(0),
                    })
                })
                .collect();
            trades.sort_by(|a, b| b["_sort_ts"].as_i64().unwrap_or(0).cmp(&a["_sort_ts"].as_i64().unwrap_or(0)));
            let total_trades = trades.len();
            let wins = trades.iter().filter(|t| t["profit"].as_f64().unwrap_or(0.0) > 0.0).count();
            let total_pnl = (trades.iter().map(|t| t["profit"].as_f64().unwrap_or(0.0)).sum::<f64>() * 100.0).round() / 100.0;
            let win_rate = if total_trades > 0 { ((wins as f64 / total_trades as f64) * 1000.0).round() / 10.0 } else { 0.0 };
            (StatusCode::OK, Json(serde_json::json!({
                "trades": trades,
                "total_trades": total_trades,
                "win_rate": win_rate,
                "total_pnl": total_pnl,
                "open_positions": 0,
            }))).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

async fn get_monthly_pnl(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<MonthlyPnlQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let start = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_trades(norm_sym, start, end_excl).await {
        Ok(rows) => {
            #[derive(Default)]
            struct Bucket { trades: usize, executed: usize, wins: usize, losses: usize, profit: f64, loss: f64, net: f64 }
            let mut map: BTreeMap<(i32, u32), Bucket> = BTreeMap::new();
            for t in rows {
                let Some(et) = t.entry_time.and_then(|s| DateTime::<Utc>::from_timestamp(s, 0)) else { continue; };
                let (y, m) = (et.year(), et.month());
                if q.year.is_some_and(|fy| fy != y) || q.month.is_some_and(|fm| fm != m) { continue; }
                let b = map.entry((y, m)).or_default();
                b.trades += 1;
                if t.status.eq_ignore_ascii_case("EXECUTED") {
                    let np = t.net_profit.unwrap_or(0.0);
                    b.executed += 1;
                    b.net += np;
                    if np > 0.0 { b.wins += 1; b.profit += np; }
                    else if np < 0.0 { b.losses += 1; b.loss += np; }
                }
            }
            let data: Vec<serde_json::Value> = map.into_iter().map(|((y, m), b)| {
                let mn = month_name(m);
                let wr = if b.executed > 0 { ((b.wins as f64 / b.executed as f64) * 1000.0).round() / 10.0 } else { 0.0 };
                serde_json::json!({
                    "month": mn,
                    "year": y,
                    "month_num": m,
                    "month_label": format!("{} {}", &mn[..3], y),
                    "trades": b.trades,
                    "executed_trades": b.executed,
                    "profit": (b.profit * 100.0).round() / 100.0,
                    "loss": (b.loss * 100.0).round() / 100.0,
                    "net_profit": (b.net * 100.0).round() / 100.0,
                    "win_rate": wr,
                    "winning_trades": b.wins,
                    "losing_trades": b.losses,
                })
            }).collect();
            let total_net = (data.iter().map(|d| d["net_profit"].as_f64().unwrap_or(0.0)).sum::<f64>() * 100.0).round() / 100.0;
            let total_trades: u64 = data.iter().map(|d| d["executed_trades"].as_u64().unwrap_or(0)).sum();
            let avg_monthly = if !data.is_empty() { ((total_net / data.len() as f64) * 100.0).round() / 100.0 } else { 0.0 };
            let best = data.iter().max_by(|a, b| a["net_profit"].as_f64().unwrap_or(0.0).partial_cmp(&b["net_profit"].as_f64().unwrap_or(0.0)).unwrap_or(std::cmp::Ordering::Equal))
                .map(|d| format!("{} {}", d["month"].as_str().unwrap_or(""), d["year"].as_i64().unwrap_or(0)));
            let worst = data.iter().min_by(|a, b| a["net_profit"].as_f64().unwrap_or(0.0).partial_cmp(&b["net_profit"].as_f64().unwrap_or(0.0)).unwrap_or(std::cmp::Ordering::Equal))
                .map(|d| format!("{} {}", d["month"].as_str().unwrap_or(""), d["year"].as_i64().unwrap_or(0)));
            (StatusCode::OK, Json(serde_json::json!({
                "data": data,
                "total_net_profit": total_net,
                "total_trades": total_trades,
                "avg_monthly_profit": avg_monthly,
                "best_month": best,
                "worst_month": worst,
            }))).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

async fn get_backtest_monthly_trades(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<MonthlyTradesQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let (Some(start_date), Some(last_day)) = (
        NaiveDate::from_ymd_opt(q.year, q.month, 1),
        last_day_of_month(q.year, q.month),
    ) else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "detail": "Invalid year/month" }))).into_response();
    };
    let start = start_date.and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (NaiveDate::from_ymd_opt(q.year, q.month, last_day).unwrap() + Duration::days(1)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_trades(norm_sym, start, end_excl).await {
        Ok(rows) => {
            let count = rows.len();
            (StatusCode::OK, Json(serde_json::json!({ "data": rows, "count": count }))).into_response()
        }
        Err(e) => (StatusCode::OK, Json(serde_json::json!({ "error": e, "data": [] }))).into_response(),
    }
}

#[derive(Debug, Deserialize)]
struct PerformanceStatsQuery {
    #[serde(default = "default_perf_days")]
    days: i64,
    #[serde(default = "default_symbol")]
    symbol: String,
}
fn default_perf_days() -> i64 { 180 }

async fn get_performance_stats(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<PerformanceStatsQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let days = q.days.clamp(1, 3650);
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    let start = (Utc::now().date_naive() - Duration::days(days)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_trades(norm_sym, start, end_excl).await {
        Ok(rows) => {
            let mut total_trades = 0usize;
            let mut winning_trades = 0usize;
            let mut losing_trades = 0usize;
            let mut total_profit = 0.0_f64;
            let mut total_loss = 0.0_f64;
            let mut net_profit = 0.0_f64;
            let mut largest_win = 0.0_f64;
            let mut largest_loss = 0.0_f64;
            let mut peak = 0.0_f64;
            let mut equity = 0.0_f64;
            let mut max_dd = 0.0_f64;
            let mut dur_sum = 0.0_f64;
            let mut dur_cnt = 0usize;

            for t in rows {
                if !t.status.eq_ignore_ascii_case("EXECUTED") {
                    continue;
                }
                let np = t.net_profit.unwrap_or(0.0);
                total_trades += 1;
                net_profit += np;
                equity += np;
                if equity > peak { peak = equity; }
                let dd = peak - equity;
                if dd > max_dd { max_dd = dd; }
                if np > 0.0 {
                    winning_trades += 1;
                    total_profit += np;
                    if np > largest_win { largest_win = np; }
                } else if np < 0.0 {
                    losing_trades += 1;
                    total_loss += np.abs();
                    if np < largest_loss { largest_loss = np; }
                }
                if let (Some(et), Some(xt)) = (t.entry_time, t.exit_time) {
                    if xt > et {
                        dur_sum += (xt - et) as f64;
                        dur_cnt += 1;
                    }
                }
            }
            let r2 = |v: f64| (v * 100.0).round() / 100.0;
            let win_rate = if total_trades > 0 { r2((winning_trades as f64 / total_trades as f64) * 100.0) } else { 0.0 };
            let profit_factor = if total_loss > 0.0 { r2(total_profit / total_loss) } else if total_profit > 0.0 { 99.99 } else { 0.0 };
            let avg_win = if winning_trades > 0 { r2(total_profit / winning_trades as f64) } else { 0.0 };
            let avg_loss = if losing_trades > 0 { r2(-total_loss / losing_trades as f64) } else { 0.0 };
            let avg_dur = if dur_cnt > 0 { r2(dur_sum / dur_cnt as f64) } else { 0.0 };
            (StatusCode::OK, Json(serde_json::json!({
                "total_trades": total_trades,
                "winning_trades": winning_trades,
                "losing_trades": losing_trades,
                "win_rate": win_rate,
                "total_profit": r2(total_profit),
                "total_loss": r2(total_loss),
                "net_profit": r2(net_profit),
                "profit_factor": profit_factor,
                "sharpe_ratio": serde_json::Value::Null,
                "max_drawdown": r2(max_dd),
                "avg_win": avg_win,
                "avg_loss": avg_loss,
                "largest_win": r2(largest_win),
                "largest_loss": r2(largest_loss),
                "avg_trade_duration": avg_dur,
            }))).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

async fn get_backtest_available_years(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<SymbolQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let start = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_trades(norm_sym, start, end_excl).await {
        Ok(rows) => {
            let mut years: Vec<i32> = rows.into_iter()
                .filter_map(|t| t.entry_time.and_then(|s| DateTime::<Utc>::from_timestamp(s, 0)).map(|d| d.year()))
                .collect();
            years.sort();
            years.dedup();
            let latest_year = years.last().copied();
            (StatusCode::OK, Json(serde_json::json!({
                "years": years,
                "latest_year": latest_year,
            }))).into_response()
        }
        Err(e) => (StatusCode::OK, Json(serde_json::json!({ "years": [], "error": e }))).into_response(),
    }
}

async fn get_backtest_summary(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<MonthlyPnlQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let start = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_trades(norm_sym, start, end_excl).await {
        Ok(rows) => {
            let mut total_trades = 0usize;
            let mut winning_trades = 0usize;
            let mut losing_trades = 0usize;
            let mut total_profit = 0.0_f64;
            let mut gross_win = 0.0_f64;
            let mut gross_loss = 0.0_f64;
            let mut peak = 0.0_f64;
            let mut equity = 0.0_f64;
            let mut max_dd = 0.0_f64;
            let mut per_year: BTreeMap<String, f64> = BTreeMap::new();

            for t in rows {
                if !t.status.eq_ignore_ascii_case("EXECUTED") { continue; }
                let Some(et) = t.entry_time.and_then(|s| DateTime::<Utc>::from_timestamp(s, 0)) else { continue; };
                let y = et.year();
                if q.year.is_some_and(|fy| fy != y) { continue; }
                let np = t.net_profit.unwrap_or(0.0);
                total_trades += 1;
                total_profit += np;
                equity += np;
                if equity > peak { peak = equity; }
                if peak - equity > max_dd { max_dd = peak - equity; }
                if np > 0.0 { winning_trades += 1; gross_win += np; }
                else if np < 0.0 { losing_trades += 1; gross_loss += np.abs(); }
                *per_year.entry(y.to_string()).or_insert(0.0) += np;
            }
            let r2 = |v: f64| (v * 100.0).round() / 100.0;
            let per_year_rounded: serde_json::Map<String, serde_json::Value> = per_year.into_iter()
                .map(|(k, v)| (k, serde_json::json!(r2(v)))).collect();
            let wr = if total_trades > 0 { r2((winning_trades as f64 / total_trades as f64) * 100.0) } else { 0.0 };
            let pf = if gross_loss > 0.0 { r2(gross_win / gross_loss) } else if gross_win > 0.0 { 99.99 } else { 0.0 };
            (StatusCode::OK, Json(serde_json::json!({
                "max_drawdown": r2(max_dd),
                "profit_factor": pf,
                "win_rate": wr,
                "total_trades": total_trades,
                "winning_trades": winning_trades,
                "losing_trades": losing_trades,
                "total_profit": r2(total_profit),
                "per_year": per_year_rounded,
            }))).into_response()
        }
        Err(e) => (StatusCode::OK, Json(serde_json::json!({ "error": e }))).into_response(),
    }
}

async fn get_rongsokan_trades(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<SymbolQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let start = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    match store.fetch_trades(norm_sym, start, end_excl).await {
        Ok(rows) => {
            let count = rows.len();
            (StatusCode::OK, Json(serde_json::json!({ "symbol": norm_sym, "trades": rows, "count": count }))).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

async fn get_rongsokan_structure_lines(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<BacktestChartQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let fd = q.from_date.as_deref().unwrap_or("2020-01-01");
    let start_date = NaiveDate::parse_from_str(fd, "%Y-%m-%d").unwrap_or_else(|_| NaiveDate::from_ymd_opt(2020, 1, 1).unwrap());
    let start = start_date.and_hms_opt(0, 0, 0).unwrap();
    let end_excl = (Utc::now().date_naive() + Duration::days(32)).and_hms_opt(0, 0, 0).unwrap();
    let tf_upper = q.timeframe.to_uppercase();
    match store.fetch_structures(norm_sym, &tf_upper, start, end_excl).await {
        Ok(events) => (StatusCode::OK, Json(serde_json::json!({
            "symbol": norm_sym,
            "events": events,
            "count": events.len(),
        }))).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    }
}

#[derive(Debug, Deserialize)]
struct NeonPreviewQuery {
    table: String,
    #[serde(default = "default_preview_limit")]
    limit: i64,
}
fn default_preview_limit() -> i64 { 50 }

async fn get_neon_preview(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<NeonPreviewQuery>,
) -> impl IntoResponse {
    let allowed = [
        "csv_load_log", "llhhbosdata_xauusd", "sessionzone_xauusd", "backtest_results_xauusd",
        "marketdata_xauusd_m15", "marketdata_xauusd_h1", "marketdata_xauusd_h4",
        "marketdata_xauusd_d1", "marketdata_xauusd_m5", "marketdata_xauusd_m30", "marketdata_xauusd_m1",
    ];
    let tbl = q.table.trim().to_lowercase();
    if !allowed.contains(&tbl.as_str()) {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "detail": "Invalid table name" }))).into_response();
    }
    let sort_col = if tbl == "csv_load_log" { "id" }
        else if tbl == "backtest_results_xauusd" { "entry_time" }
        else { "time" };
    let limit = q.limit.clamp(1, 100);
    let client = match store.connect_neon().await {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let sql = format!("SELECT row_to_json(t)::text FROM (SELECT * FROM {} ORDER BY {} DESC LIMIT {}) t", tbl, sort_col, limit);
    match client.query(&sql, &[]).await {
        Ok(rows) => {
            let mut parsed_rows: Vec<serde_json::Value> = Vec::with_capacity(rows.len());
            let mut columns: Vec<String> = Vec::new();
            for r in rows {
                if let Ok(raw) = r.try_get::<_, String>(0) {
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                        if columns.is_empty() {
                            if let Some(obj) = val.as_object() {
                                columns = obj.keys().cloned().collect();
                            }
                        }
                        parsed_rows.push(val);
                    }
                }
            }
            (StatusCode::OK, Json(serde_json::json!({
                "table": tbl,
                "columns": columns,
                "rows": parsed_rows,
            }))).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": format!("Database error: {}", e) }))).into_response(),
    }
}

async fn get_scenarios(
    State(store): State<Arc<HybridStore>>,
) -> impl IntoResponse {
    let client = match store.connect_neon().await {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let sql = "SELECT row_to_json(t)::text FROM (SELECT * FROM strategy_scenarios ORDER BY id DESC) t";
    match client.query(sql, &[]).await {
        Ok(rows) => {
            let mut items: Vec<serde_json::Value> = Vec::with_capacity(rows.len());
            for r in rows {
                if let Ok(raw) = r.try_get::<_, String>(0) {
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                        items.push(val);
                    }
                }
            }
            (StatusCode::OK, Json(items)).into_response()
        }
        Err(_) => (StatusCode::OK, Json(Vec::<serde_json::Value>::new())).into_response(),
    }
}

async fn clear_replay_cache(
    State(store): State<Arc<HybridStore>>,
) -> impl IntoResponse {
    store.clear_cache();
    (StatusCode::OK, Json(serde_json::json!({ "status": "ok", "engine": "rust-replay-server" }))).into_response()
}

#[derive(Debug, Deserialize)]
struct PatternCandlesQuery {
    timestamp: String,
    #[serde(default = "default_tf")]
    timeframe: String,
    #[serde(default = "default_symbol")]
    symbol: String,
}

async fn get_pattern_candles(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<PatternCandlesQuery>,
) -> impl IntoResponse {
    let norm_sym = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::UNPROCESSABLE_ENTITY, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let raw_ts = q.timestamp.trim().replace('Z', "");
    let dt = chrono::NaiveDateTime::parse_from_str(&raw_ts, "%Y-%m-%dT%H:%M:%S")
        .or_else(|_| chrono::NaiveDateTime::parse_from_str(&raw_ts, "%Y-%m-%d %H:%M:%S"))
        .or_else(|_| chrono::NaiveDateTime::parse_from_str(&raw_ts, "%Y.%m.%d %H:%M:%S"))
        .or_else(|_| DateTime::parse_from_rfc3339(&q.timestamp).map(|d| d.naive_utc()));
    let Ok(center) = dt else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "detail": format!("Invalid timestamp: {}", q.timestamp) }))).into_response();
    };
    let tf_upper = q.timeframe.to_uppercase();
    let tf_key = if matches!(tf_upper.as_str(), "M1" | "M5" | "M15" | "M30" | "H1" | "H4") { tf_upper.as_str() } else { "M15" };
    let sec_per_bar: i64 = match tf_key { "M1" => 60, "M5" => 300, "M15" => 900, "M30" => 1800, "H1" => 3600, "H4" => 14400, _ => 900 };
    let start = center - Duration::seconds(sec_per_bar * 60);
    let end_excl = center + Duration::seconds(sec_per_bar * 30);
    let candles = match store.fetch_candles(norm_sym, tf_key, start, end_excl).await {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "detail": e }))).into_response(),
    };
    let structures = store.fetch_structures(norm_sym, tf_key, start, end_excl).await.unwrap_or_default();
    (StatusCode::OK, Json(serde_json::json!({
        "symbol": norm_sym,
        "timeframe": tf_key,
        "candles": candles,
        "structures": structures,
    }))).into_response()
}

async fn get_database_stats(
    State(store): State<Arc<HybridStore>>,
) -> impl IntoResponse {
    let tables = [
        "csv_load_log", "llhhbosdata_xauusd", "sessionzone_xauusd", "backtest_results_xauusd",
        "marketdata_xauusd_m15", "marketdata_xauusd_h1", "marketdata_xauusd_h4",
        "marketdata_xauusd_d1", "marketdata_xauusd_m5", "marketdata_xauusd_m30", "marketdata_xauusd_m1",
    ];
    let mut neon_counts = serde_json::Map::new();
    if let Ok(client) = store.connect_neon().await {
        for t in tables {
            let sql = format!("SELECT COUNT(*)::bigint FROM {}", t);
            let cnt = client.query_one(&sql, &[]).await
                .ok()
                .and_then(|r| r.try_get::<_, i64>(0).ok())
                .unwrap_or(0);
            neon_counts.insert(t.to_string(), serde_json::json!(cnt));
        }
    } else {
        for t in tables {
            neon_counts.insert(t.to_string(), serde_json::json!(0));
        }
    }
    (StatusCode::OK, Json(serde_json::json!({
        "neon_stats": neon_counts,
        "lancedb_active": false,
        "lancedb_collections": [],
    }))).into_response()
}

#[derive(Debug, Deserialize)]
struct CasesQuery {
    #[serde(default = "default_symbol")]
    symbol: String,
    #[serde(default = "default_case_year")]
    year: i32,
}
fn default_case_year() -> i32 { 2026 }

#[derive(Debug, Deserialize)]
struct CaseChartQuery {
    #[serde(default = "default_symbol")]
    symbol: String,
    anchor_time: i64,
    bos_time: i64,
    #[serde(default = "default_case_pad")]
    bars_left: usize,
    #[serde(default = "default_case_pad")]
    bars_right: usize,
}
fn default_case_pad() -> usize { 80 }

#[derive(Debug, Serialize)]
struct CaseTradeItem {
    ticket: i64,
    direction: String,
    entry_time: i64,
    exit_time: Option<i64>,
    entry_price: f64,
    exit_price: Option<f64>,
    sl: Option<f64>,
    tp: Option<f64>,
    net_profit: f64,
    session: Option<String>,
    choch_time: i64,
    choch_price: f64,
    choch_anchor_time: i64,
    bos_time: i64,
    bos_price: f64,
    bos_anchor_time: i64,
    bars_choch_to_bos: i64,
    pre_move_usd: f64,
    mfe_usd: f64,
    mfe_ratio_pct: f64,
}

fn calc_ema(closes: &[f64], period: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; closes.len()];
    if closes.is_empty() || period == 0 {
        return out;
    }
    let k = 2.0 / (period as f64 + 1.0);
    let mut ema = closes[0];
    out[0] = Some(ema);
    for i in 1..closes.len() {
        ema = closes[i] * k + ema * (1.0 - k);
        out[i] = Some(ema);
    }
    out
}

async fn get_late_bos_cases(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<CasesQuery>,
) -> impl IntoResponse {
    let symbol = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "error": e }))).into_response(),
    };
    let Some(start) = NaiveDate::from_ymd_opt(q.year, 1, 1).and_then(|d| d.and_hms_opt(0, 0, 0)) else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "error": "invalid year" }))).into_response();
    };
    let Some(end_excl) = NaiveDate::from_ymd_opt(q.year + 1, 1, 1).and_then(|d| d.and_hms_opt(0, 0, 0)) else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "error": "invalid year" }))).into_response();
    };

    let (candles_res, structs_res, trades_res) = tokio::join!(
        store.fetch_candles(symbol, "M15", start, end_excl),
        store.fetch_structures(symbol, "M15", start, end_excl),
        store.fetch_backtest_results(symbol, start, end_excl),
    );
    let candles = match candles_res { Ok(v) => v, Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e }))).into_response() };
    let structs = match structs_res { Ok(v) => v, Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e }))).into_response() };
    let trades = match trades_res { Ok(v) => v, Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e }))).into_response() };

    let mut time_to_idx: HashMap<i64, usize> = HashMap::with_capacity(candles.len());
    for (i, c) in candles.iter().enumerate() {
        time_to_idx.insert(c.time, i);
    }

    let mut trade_by_entry: HashMap<i64, &store::TradeDto> = HashMap::new();
    for t in &trades {
        if !t.status.eq_ignore_ascii_case("EXECUTED") { continue; }
        let is_bos1 = t.entry_structure.as_deref().map(|s| s.eq_ignore_ascii_case("BoS_1")).unwrap_or(false);
        if !is_bos1 { continue; }
        if let Some(et) = t.entry_time {
            trade_by_entry.insert(et, t);
        }
    }

    let mut last_hh_time: Option<(i64, f64)> = None;
    let mut last_ll_time: Option<(i64, f64)> = None;
    let mut last_choch: Option<(&store::StructureDto, i64)> = None;
    let mut bos_anchor: Option<i64> = None;
    let mut cases: Vec<CaseTradeItem> = Vec::new();
    let mut total_bos1 = 0usize;

    for s in &structs {
        let etype = s.event_type.to_uppercase();
        if etype == "HH" {
            last_hh_time = Some((s.time, s.price));
            if let Some((ch, _)) = last_choch {
                if ch.direction.eq_ignore_ascii_case("BULLISH") {
                    bos_anchor = Some(s.time);
                }
            }
        } else if etype == "LL" {
            last_ll_time = Some((s.time, s.price));
            if let Some((ch, _)) = last_choch {
                if ch.direction.eq_ignore_ascii_case("BEARISH") {
                    bos_anchor = Some(s.time);
                }
            }
        } else if etype == "CHOCH" {
            let anchor = if s.direction.eq_ignore_ascii_case("BULLISH") {
                last_hh_time.map(|(t, _)| t).unwrap_or(s.time)
            } else {
                last_ll_time.map(|(t, _)| t).unwrap_or(s.time)
            };
            last_choch = Some((s, anchor));
            bos_anchor = None;
        } else if etype == "BOS" {
            if let Some((ch, ch_anchor)) = last_choch {
                if ch.direction.eq_ignore_ascii_case(&s.direction) {
                    if let (Some(&ic), Some(&ib)) = (time_to_idx.get(&ch.time), time_to_idx.get(&s.time)) {
                        let entry_ts = candles.get(ib + 1).map(|c| c.time);
                        if let Some(et) = entry_ts {
                            if let Some(tr) = trade_by_entry.get(&et) {
                                total_bos1 += 1;
                                let entry_price = tr.entry_price.unwrap_or(0.0);
                                let is_bull = s.direction.eq_ignore_ascii_case("BULLISH");
                                let pre_move = if is_bull { entry_price - ch.price } else { ch.price - entry_price };
                                let mfe = tr.max_favorable_points.unwrap_or(0.0) / 100.0;
                                if pre_move > 0.0 && mfe < pre_move * 0.5 {
                                    let b_anchor = bos_anchor.unwrap_or_else(|| {
                                        if is_bull { last_hh_time.map(|(t, _)| t).unwrap_or(s.time) }
                                        else { last_ll_time.map(|(t, _)| t).unwrap_or(s.time) }
                                    });
                                    let bars_choch_to_swing = time_to_idx
                                        .get(&b_anchor)
                                        .map(|&isw| (isw as i64) - (ic as i64))
                                        .unwrap_or((ib as i64) - (ic as i64));
                                    cases.push(CaseTradeItem {
                                        ticket: tr.ticket,
                                        direction: if is_bull { "BUY".into() } else { "SELL".into() },
                                        entry_time: et,
                                        exit_time: tr.exit_time,
                                        entry_price,
                                        exit_price: tr.exit_price,
                                        sl: tr.sl,
                                        tp: tr.tp,
                                        net_profit: tr.net_profit.unwrap_or(0.0),
                                        session: tr.session.clone(),
                                        choch_time: ch.time,
                                        choch_price: ch.price,
                                        choch_anchor_time: ch_anchor,
                                        bos_time: s.time,
                                        bos_price: s.price,
                                        bos_anchor_time: b_anchor,
                                        bars_choch_to_bos: bars_choch_to_swing,
                                        pre_move_usd: (pre_move * 100.0).round() / 100.0,
                                        mfe_usd: (mfe * 100.0).round() / 100.0,
                                        mfe_ratio_pct: ((mfe / pre_move) * 100.0).round(),
                                    });
                                }
                            }
                        }
                    }
                    last_choch = None;
                    bos_anchor = None;
                }
            }
        }
    }

    let wins = cases.iter().filter(|c| c.net_profit > 0.0).count();
    let total_net: f64 = cases.iter().map(|c| c.net_profit).sum();
    (StatusCode::OK, Json(serde_json::json!({
        "symbol": symbol,
        "year": q.year,
        "total_bos1": total_bos1,
        "count": cases.len(),
        "wins": wins,
        "losses": cases.len().saturating_sub(wins),
        "total_net_profit": (total_net * 100.0).round() / 100.0,
        "cases": cases,
    }))).into_response()
}

async fn get_case_chart(
    State(store): State<Arc<HybridStore>>,
    Query(q): Query<CaseChartQuery>,
) -> impl IntoResponse {
    let symbol = match HybridStore::normalize_symbol(&q.symbol) {
        Ok(s) => s,
        Err(e) => return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "error": e }))).into_response(),
    };
    let pad_left_sec = (q.bars_left as i64 + 260) * 900 + 4 * 86400; // weekend + EMA200 warmup
    let pad_right_sec = (q.bars_right as i64 + 10) * 900 + 4 * 86400;
    let start_ts = q.anchor_time.min(q.bos_time) - pad_left_sec;
    let end_ts = q.anchor_time.max(q.bos_time) + pad_right_sec;

    let Some(start) = Utc.timestamp_opt(start_ts, 0).single().map(|d| d.naive_utc()) else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "error": "invalid anchor_time" }))).into_response();
    };
    let Some(end_excl) = Utc.timestamp_opt(end_ts, 0).single().map(|d| d.naive_utc()) else {
        return (StatusCode::BAD_REQUEST, Json(serde_json::json!({ "error": "invalid bos_time" }))).into_response();
    };

    let candles = match store.fetch_candles(symbol, "M15", start, end_excl).await {
        Ok(v) => v,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e }))).into_response(),
    };
    if candles.is_empty() {
        return (StatusCode::OK, Json(serde_json::json!({ "candles": [] }))).into_response();
    }

    let closes: Vec<f64> = candles.iter().map(|c| c.close).collect();
    let ema20 = calc_ema(&closes, 20);
    let ema50 = calc_ema(&closes, 50);
    let ema200_calc = calc_ema(&closes, 200);

    let anchor_idx = candles.iter().position(|c| c.time >= q.anchor_time).unwrap_or(0);
    let bos_idx = candles.iter().position(|c| c.time >= q.bos_time).unwrap_or(candles.len().saturating_sub(1));
    let slice_start = anchor_idx.saturating_sub(q.bars_left);
    let slice_end = (bos_idx + q.bars_right + 1).min(candles.len());

    let out: Vec<serde_json::Value> = (slice_start..slice_end).map(|i| {
        let c = &candles[i];
        let e200 = c.ema200.or(ema200_calc[i]);
        serde_json::json!({
            "time": c.time,
            "open": c.open,
            "high": c.high,
            "low": c.low,
            "close": c.close,
            "ema20": ema20[i],
            "ema50": ema50[i],
            "ema200": e200,
        })
    }).collect();

    (StatusCode::OK, Json(serde_json::json!({
        "symbol": symbol,
        "timeframe": "M15",
        "candles": out,
    }))).into_response()
}

#[tokio::main]
async fn main() {
    let cfg = AppConfig::load();
    println!(
        "[config] neon_configured={} minio_configured={} bucket={} secure={} wasm_dir={}",
        cfg.neon_configured(),
        cfg.minio_configured(),
        cfg.minio_bucket,
        cfg.minio_secure,
        cfg.wasm_dir.display()
    );
    let port = cfg.port;
    let wasm_dir = cfg.wasm_dir.clone();
    let store = Arc::new(HybridStore::new(cfg));

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/", get(standalone_replay_html))
        .route("/replay", get(standalone_replay_html))
        .route("/api/v1/health", get(health))
        .route("/api/v1/trading/replay", get(get_replay))
        .route("/api/v1/trading/replay/clear-cache", post(clear_replay_cache))
        .route("/api/v1/cases/late-bos-exhaustion", get(get_late_bos_cases))
        .route("/api/v1/cases/chart", get(get_case_chart))
        .route("/api/v1/trading/pattern-candles", get(get_pattern_candles))
        .route("/api/v1/scenarios", get(get_scenarios))
        .route("/api/v1/database/stats", get(get_database_stats))
        .route("/api/v1/trading/replay/months", get(get_replay_months))
        .route("/api/v1/trading/chart/data", get(get_chart_data))
        .route("/api/v1/trading/chart/backtest-data", get(get_backtest_chart_data))
        .route("/api/v1/trading/chart/backtest-data-stream", get(get_backtest_chart_data_stream))
        .route("/api/v1/trading/chart/rongsokan-data", get(get_backtest_chart_data))
        .route("/api/v1/trading/chart/rongsokan-data-stream", get(get_backtest_chart_data_stream))
        .route("/api/v1/trading/rongsokan-trades", get(get_rongsokan_trades))
        .route("/api/v1/trading/rongsokan-structure-lines", get(get_rongsokan_structure_lines))
        .route("/api/v1/trading/trades/history", get(get_trades_history))
        .route("/api/v1/performance/monthly-pnl", get(get_monthly_pnl))
        .route("/api/v1/performance/stats", get(get_performance_stats))
        .route("/api/v1/performance/backtest/available-years", get(get_backtest_available_years))
        .route("/api/v1/performance/backtest/summary", get(get_backtest_summary))
        .route("/api/v1/performance/backtest/monthly-trades", get(get_backtest_monthly_trades))
        .route("/api/v1/database/neon/preview", get(get_neon_preview))
        .nest_service("/replay-wasm", ServeDir::new(wasm_dir))
        .layer(cors)
        .with_state(store);

    let addr = format!("0.0.0.0:{}", port);
    println!("rust-replay-server listening on http://127.0.0.1:{}/replay", port);
    let listener = tokio::net::TcpListener::bind(&addr).await.expect("bind port");
    axum::serve(listener, app).await.expect("serve axum");
}
