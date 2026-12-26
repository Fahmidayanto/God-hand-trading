use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};

use arrow_array::{
    Array, Date32Array, Float32Array, Float64Array, Int32Array, Int64Array, RecordBatch,
    StringArray, TimestampMicrosecondArray, TimestampMillisecondArray, TimestampNanosecondArray,
    TimestampSecondArray,
};
use bytes::Bytes;
use chrono::{Datelike, NaiveDate, NaiveDateTime, TimeZone, Utc};
use futures_util::future::join_all;
use object_store::aws::AmazonS3Builder;
use object_store::path::Path as ObjPath;
use object_store::ObjectStore;
use parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder;
use rustls::ClientConfig;
use serde::{Deserialize, Serialize};
use tokio_postgres::Client;
use tokio_postgres_rustls::MakeRustlsConnect;

use crate::config::AppConfig;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CandleDto {
    pub time: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub volume: i64,
    pub ema200: Option<f64>,
    pub spread: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StructureDto {
    #[serde(rename = "type")]
    pub event_type: String,
    pub direction: String,
    pub price: f64,
    pub time: i64,
    pub timeframe: String,
    pub status: Option<String>,
    pub previous_price: Option<f64>,
    pub previous_time: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TradeDto {
    pub ticket: i64,
    #[serde(rename = "type")]
    pub trade_type: String,
    pub status: String,
    pub reject_reason: Option<String>,
    pub entry_price: Option<f64>,
    pub exit_price: Option<f64>,
    pub sl: Option<f64>,
    pub tp: Option<f64>,
    pub net_profit: Option<f64>,
    pub session: Option<String>,
    pub entry_time: Option<i64>,
    pub exit_time: Option<i64>,
    pub lot_size: Option<f64>,
    pub spread_cost: f64,
    pub commission: f64,
    pub swap: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthItem {
    pub year: i32,
    pub month: u32,
}

pub struct HybridStore {
    pub cfg: AppConfig,
    s3: Option<Arc<dyn ObjectStore>>,
    candle_cache: Mutex<HashMap<String, Vec<CandleDto>>>,
    parquet_bytes_cache: Mutex<HashMap<String, Bytes>>,
}

impl HybridStore {
    pub fn new(cfg: AppConfig) -> Self {
        let s3 = if cfg.minio_configured() {
            let scheme = if cfg.minio_secure { "https" } else { "http" };
            let ep = if cfg.minio_endpoint.starts_with("http://")
                || cfg.minio_endpoint.starts_with("https://")
            {
                cfg.minio_endpoint.clone()
            } else {
                format!("{}://{}", scheme, cfg.minio_endpoint)
            };
            match AmazonS3Builder::new()
                .with_endpoint(&ep)
                .with_bucket_name(&cfg.minio_bucket)
                .with_access_key_id(&cfg.minio_access_key)
                .with_secret_access_key(&cfg.minio_secret_key)
                .with_allow_http(!cfg.minio_secure)
                .with_region("us-east-1")
                .build()
            {
                Ok(b) => Some(Arc::new(b) as Arc<dyn ObjectStore>),
                Err(e) => {
                    eprintln!("[minio] builder error: {}", e);
                    None
                }
            }
        } else {
            eprintln!("[minio] not configured");
            None
        };

        Self {
            cfg,
            s3,
            candle_cache: Mutex::new(HashMap::new()),
            parquet_bytes_cache: Mutex::new(HashMap::new()),
        }
    }

    pub fn normalize_symbol(symbol: &str) -> Result<&'static str, String> {
        match symbol.trim().to_uppercase().as_str() {
            "XAUUSD" => Ok("XAUUSD"),
            "EURUSD" | "EURUSD.SML" => Ok("EURUSD"),
            other => Err(format!("Unsupported symbol: {}", other)),
        }
    }

    fn table_for(tf: &str) -> &'static str {
        match tf {
            "M1" => "marketdata_xauusd_m1",
            "M5" => "marketdata_xauusd_m5",
            "M15" => "marketdata_xauusd_m15",
            "M30" => "marketdata_xauusd_m30",
            "H1" => "marketdata_xauusd_h1",
            "H4" => "marketdata_xauusd_h4",
            _ => "marketdata_xauusd_m15",
        }
    }

    fn active_month() -> (i32, u32) {
        let now = Utc::now();
        (now.year(), now.month())
    }

    fn iter_months(start: NaiveDateTime, end_excl: NaiveDateTime) -> Vec<(i32, u32)> {
        if end_excl <= start {
            return Vec::new();
        }
        let mut out = Vec::new();
        let mut y = start.year();
        let mut m = start.month();
        loop {
            let Some(cur) = NaiveDate::from_ymd_opt(y, m, 1).and_then(|d| d.and_hms_opt(0, 0, 0))
            else {
                break;
            };
            if cur >= end_excl {
                break;
            }
            out.push((y, m));
            if m == 12 {
                y += 1;
                m = 1;
            } else {
                m += 1;
            }
        }
        out
    }

    pub async fn connect_neon(&self) -> Result<Client, String> {
        if !self.cfg.neon_configured() {
            return Err("NeonDB not configured".to_string());
        }
        let conn_str = format!(
            "host={} dbname={} user={} password={} sslmode={}",
            self.cfg.pg_host,
            self.cfg.pg_database,
            self.cfg.pg_user,
            self.cfg.pg_password,
            self.cfg.pg_sslmode
        );

        let mut root_store = rustls::RootCertStore::empty();
        root_store.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
        let tls_cfg = ClientConfig::builder_with_provider(Arc::new(rustls::crypto::ring::default_provider()))
            .with_safe_default_protocol_versions()
            .map_err(|e| format!("TLS protocol error: {}", e))?
            .with_root_certificates(root_store)
            .with_no_client_auth();
        let tls = MakeRustlsConnect::new(tls_cfg);

        let (client, connection) = tokio_postgres::connect(&conn_str, tls)
            .await
            .map_err(|e| format!("NeonDB connect error: {}", e))?;

        tokio::spawn(async move {
            let _ = connection.await;
        });

        Ok(client)
    }

    async fn get_parquet_bytes(&self, key: &str) -> Result<Option<Bytes>, String> {
        let Some(ref s3) = self.s3 else {
            return Ok(None);
        };
        if let Some(cached) = self.parquet_bytes_cache.lock().ok().and_then(|m| m.get(key).cloned()) {
            return Ok(Some(cached));
        }
        let path = ObjPath::from(key);
        match s3.get(&path).await {
            Ok(res) => {
                let bytes = res
                    .bytes()
                    .await
                    .map_err(|e| format!("MinIO read bytes failed ({}): {}", key, e))?;
                if let Ok(mut m) = self.parquet_bytes_cache.lock() {
                    if m.len() > 64 {
                        m.clear();
                    }
                    m.insert(key.to_string(), bytes.clone());
                }
                Ok(Some(bytes))
            }
            Err(object_store::Error::NotFound { .. }) => Ok(None),
            Err(e) => Err(format!("MinIO get failed ({}): {}", key, e)),
        }
    }

    fn read_batches(bytes: Bytes) -> Result<Vec<RecordBatch>, String> {
        let builder = ParquetRecordBatchReaderBuilder::try_new(bytes)
            .map_err(|e| format!("Parquet builder error: {}", e))?;
        let reader = builder
            .build()
            .map_err(|e| format!("Parquet reader error: {}", e))?;
        let mut batches = Vec::new();
        for batch in reader {
            batches.push(batch.map_err(|e| format!("Parquet batch error: {}", e))?);
        }
        Ok(batches)
    }

    async fn read_minio_candles_month(
        &self,
        symbol: &str,
        tf: &str,
        year: i32,
        month: u32,
    ) -> Result<Vec<CandleDto>, String> {
        let key = format!(
            "candles/symbol={}/timeframe={}/year={}/month={:02}/candles.parquet",
            symbol, tf, year, month
        );
        if let Some(cached) = self.candle_cache.lock().ok().and_then(|m| m.get(&key).cloned()) {
            return Ok(cached);
        }
        let Some(bytes) = self.get_parquet_bytes(&key).await? else {
            return Ok(Vec::new());
        };
        let batches = Self::read_batches(bytes)?;
        let mut rows = Vec::new();
        for batch in &batches {
            let t_col = col_by_name_ci(batch, &["time"]);
            let o_col = col_by_name_ci(batch, &["open"]);
            let h_col = col_by_name_ci(batch, &["high"]);
            let l_col = col_by_name_ci(batch, &["low"]);
            let c_col = col_by_name_ci(batch, &["close"]);
            let v_col = col_by_name_ci(batch, &["volume"]);
            let s_col = col_by_name_ci(batch, &["spread"]);
            let e_col = col_by_name_ci(batch, &["ema200"]);

            for i in 0..batch.num_rows() {
                let Some(ts) = t_col.and_then(|a| get_timestamp_sec(a, i)) else {
                    continue;
                };
                rows.push(CandleDto {
                    time: ts,
                    open: o_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                    high: h_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                    low: l_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                    close: c_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                    volume: v_col.and_then(|a| get_i64(a, i)).unwrap_or(0),
                    ema200: e_col.and_then(|a| get_f64(a, i)),
                    spread: s_col.and_then(|a| get_i64(a, i)).unwrap_or(4),
                });
            }
        }
        rows.sort_by_key(|r| r.time);
        rows.dedup_by_key(|r| r.time);

        if let Ok(mut m) = self.candle_cache.lock() {
            if m.len() > 256 {
                m.clear();
            }
            m.insert(key, rows.clone());
        }
        Ok(rows)
    }

    async fn read_neon_candles(
        &self,
        tf: &str,
        start: NaiveDateTime,
        end_excl: NaiveDateTime,
    ) -> Result<Vec<CandleDto>, String> {
        let client = self.connect_neon().await?;
        let table = Self::table_for(tf);
        let sql = format!(
            "SELECT time, open::float8, high::float8, low::float8, close::float8, volume, spread, ema200::float8 \
             FROM {} WHERE time >= $1 AND time < $2 ORDER BY time ASC",
            table
        );
        let rows = client
            .query(&sql, &[&start, &end_excl])
            .await
            .map_err(|e| format!("NeonDB candle query error: {}", e))?;

        let mut out = Vec::with_capacity(rows.len());
        for r in rows {
            let Ok(dt) = r.try_get::<_, NaiveDateTime>(0) else {
                continue;
            };
            let ts = Utc.from_utc_datetime(&dt).timestamp();
            let Some(open) = r.try_get::<_, f64>(1).ok() else { continue; };
            let Some(high) = r.try_get::<_, f64>(2).ok() else { continue; };
            let Some(low) = r.try_get::<_, f64>(3).ok() else { continue; };
            let Some(close) = r.try_get::<_, f64>(4).ok() else { continue; };
            let volume: i64 = r.try_get::<_, i64>(5).or_else(|_| r.try_get::<_, i32>(5).map(i64::from)).unwrap_or(0);
            let spread: i64 = r.try_get::<_, Option<i32>>(6).ok().flatten().map(i64::from)
                .or_else(|| r.try_get::<_, Option<i64>>(6).ok().flatten())
                .unwrap_or(4);
            let ema200: Option<f64> = r.try_get(7).ok().flatten();
            out.push(CandleDto {
                time: ts,
                open,
                high,
                low,
                close,
                volume,
                ema200,
                spread,
            });
        }
        Ok(out)
    }

    pub async fn fetch_candles(
        &self,
        symbol: &str,
        tf: &str,
        start: NaiveDateTime,
        end_excl: NaiveDateTime,
    ) -> Result<Vec<CandleDto>, String> {
        if symbol == "XAUUSD" && matches!(tf, "D1" | "DAY" | "W1" | "WEEK") {
            let source_candles = self.fetch_candles_raw(symbol, "H4", start, end_excl).await?;
            let is_week = matches!(tf, "W1" | "WEEK");
            return Ok(aggregate_candles(&source_candles, is_week));
        }
        self.fetch_candles_raw(symbol, tf, start, end_excl).await
    }

    async fn fetch_candles_raw(
        &self,
        symbol: &str,
        tf: &str,
        start: NaiveDateTime,
        end_excl: NaiveDateTime,
    ) -> Result<Vec<CandleDto>, String> {
        let months = Self::iter_months(start, end_excl);
        if months.is_empty() {
            return Ok(Vec::new());
        }
        let (ay, am) = Self::active_month();
        let start_ts = Utc.from_utc_datetime(&start).timestamp();
        let end_ts = Utc.from_utc_datetime(&end_excl).timestamp();

        let mut minio_futs = Vec::new();
        let mut neon_months = Vec::new();

        for (y, m) in months {
            if symbol == "EURUSD" || (y, m) < (ay, am) {
                minio_futs.push(self.read_minio_candles_month(symbol, tf, y, m));
            } else {
                neon_months.push((y, m));
            }
        }

        let mut all = Vec::new();
        if !minio_futs.is_empty() {
            for res in join_all(minio_futs).await {
                match res {
                    Ok(rows) => all.extend(rows),
                    Err(e) => eprintln!("[fetch_candles minio] {}", e),
                }
            }
        }
        if !neon_months.is_empty() && symbol == "XAUUSD" && self.cfg.neon_configured() {
            match self.read_neon_candles(tf, start, end_excl).await {
                Ok(rows) => all.extend(rows),
                Err(e) => eprintln!("[fetch_candles neon] {}", e),
            }
        }

        all.retain(|c| c.time >= start_ts && c.time < end_ts);
        all.sort_by_key(|c| c.time);
        all.dedup_by_key(|c| c.time);
        Ok(all)
    }

    pub async fn fetch_structures(
        &self,
        symbol: &str,
        tf: &str,
        start: NaiveDateTime,
        end_excl: NaiveDateTime,
    ) -> Result<Vec<StructureDto>, String> {
        let start_ts = Utc.from_utc_datetime(&start).timestamp();
        let end_ts = Utc.from_utc_datetime(&end_excl).timestamp();
        let tf_upper = tf.to_uppercase();
        let mut out = Vec::new();

        // Historical from MinIO Parquet
        let key = format!("market_structure/symbol={}/dataset=dev_bot_v1/llhhbos_events.parquet", symbol);
        match self.get_parquet_bytes(&key).await {
            Ok(Some(bytes)) => match Self::read_batches(bytes) {
                Ok(batches) => {
                    for batch in &batches {
                        let t_col = col_by_name_ci(batch, &["Time"]);
                        let type_col = col_by_name_ci(batch, &["Type"]);
                        let dir_col = col_by_name_ci(batch, &["Direction/Action", "Direction"]);
                        let price_col = col_by_name_ci(batch, &["Price"]);
                        let tf_col = col_by_name_ci(batch, &["Timeframe"]);
                        let status_col = col_by_name_ci(batch, &["Status"]);
                        let pp_col = col_by_name_ci(batch, &["PreviousPrice"]);
                        let pt_col = col_by_name_ci(batch, &["PreviousTime"]);

                        for i in 0..batch.num_rows() {
                            let Some(ts) = t_col.and_then(|a| get_timestamp_sec(a, i)) else { continue };
                            if ts < start_ts || ts >= end_ts {
                                continue;
                            }
                            let row_tf = tf_col.and_then(|a| get_str(a, i)).unwrap_or_default();
                            if !row_tf.eq_ignore_ascii_case(&tf_upper) {
                                continue;
                            }
                            out.push(StructureDto {
                                event_type: type_col.and_then(|a| get_str(a, i)).unwrap_or_default().trim().to_string(),
                                direction: dir_col.and_then(|a| get_str(a, i)).unwrap_or_default().trim().to_string(),
                                price: price_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                                time: ts,
                                timeframe: row_tf,
                                status: status_col.and_then(|a| get_str(a, i)),
                                previous_price: pp_col.and_then(|a| get_f64(a, i)),
                                previous_time: pt_col.and_then(|a| get_timestamp_sec(a, i)),
                            });
                        }
                    }
                }
                Err(e) => eprintln!("[fetch_structures parquet] {}", e),
            },
            Ok(None) => eprintln!("[fetch_structures] key not found: {}", key),
            Err(e) => eprintln!("[fetch_structures minio] {}", e),
        }

        // Active month from NeonDB for XAUUSD
        let (ay, am) = Self::active_month();
        if let Some(active_start) = NaiveDate::from_ymd_opt(ay, am, 1).and_then(|d| d.and_hms_opt(0, 0, 0)) {
            if symbol == "XAUUSD" && end_excl > active_start && self.cfg.neon_configured() {
                let neon_start = start.max(active_start);
                if let Ok(client) = self.connect_neon().await {
                    let sql = "SELECT type, direction_action, price, time, timeframe, status, previous_price, previous_time \
                               FROM llhhbosdata_xauusd WHERE time >= $1 AND time < $2 AND timeframe = $3 ORDER BY time ASC";
                    if let Ok(rows) = client.query(sql, &[&neon_start, &end_excl, &tf_upper]).await {
                        for r in rows {
                            let dt: NaiveDateTime = r.get(3);
                            let pt: Option<NaiveDateTime> = r.try_get(7).ok().flatten();
                            out.push(StructureDto {
                                event_type: r.try_get::<_, Option<String>>(0).ok().flatten().unwrap_or_default().trim().to_string(),
                                direction: r.try_get::<_, Option<String>>(1).ok().flatten().unwrap_or_default().trim().to_string(),
                                price: r.try_get::<_, Option<f64>>(2).ok().flatten().unwrap_or(0.0),
                                time: Utc.from_utc_datetime(&dt).timestamp(),
                                timeframe: r.try_get::<_, Option<String>>(4).ok().flatten().unwrap_or_default(),
                                status: r.try_get::<_, Option<String>>(5).ok().flatten(),
                                previous_price: r.try_get::<_, Option<f64>>(6).ok().flatten(),
                                previous_time: pt.map(|d| Utc.from_utc_datetime(&d).timestamp()),
                            });
                        }
                    }
                }
            }
        }

        out.sort_by_key(|s| s.time);
        Ok(out)
    }

    pub async fn fetch_trades(
        &self,
        symbol: &str,
        start: NaiveDateTime,
        end_excl: NaiveDateTime,
    ) -> Result<Vec<TradeDto>, String> {
        let start_ts = Utc.from_utc_datetime(&start).timestamp();
        let end_ts = Utc.from_utc_datetime(&end_excl).timestamp();
        let filename = if symbol == "XAUUSD" {
            "backtest_results_history.parquet"
        } else {
            "backtest_results.parquet"
        };
        let key = format!("backtest_results/symbol={}/dataset=dev_bot_v1/{}", symbol, filename);
        let mut out = Vec::new();

        if let Ok(Some(bytes)) = self.get_parquet_bytes(&key).await {
            if let Ok(batches) = Self::read_batches(bytes) {
                for batch in &batches {
                    let ticket_col = col_by_name_ci(batch, &["Ticket"]);
                    let type_col = col_by_name_ci(batch, &["Type"]);
                    let status_col = col_by_name_ci(batch, &["Status"]);
                    let reject_col = col_by_name_ci(batch, &["Reject_Reason"]);
                    let ep_col = col_by_name_ci(batch, &["EntryPrice"]);
                    let xp_col = col_by_name_ci(batch, &["ExitPrice"]);
                    let sl_col = col_by_name_ci(batch, &["SL"]);
                    let tp_col = col_by_name_ci(batch, &["TP"]);
                    let np_col = col_by_name_ci(batch, &["Net_Profit"]);
                    let sess_col = col_by_name_ci(batch, &["Session"]);
                    let et_col = col_by_name_ci(batch, &["EntryTime"]);
                    let xt_col = col_by_name_ci(batch, &["ExitTime"]);
                    let lot_col = col_by_name_ci(batch, &["LotSize"]);
                    let sp_col = col_by_name_ci(batch, &["Spread_Cost"]);
                    let cm_col = col_by_name_ci(batch, &["Commission"]);
                    let sw_col = col_by_name_ci(batch, &["Swap"]);

                    for i in 0..batch.num_rows() {
                        let Some(et) = et_col.and_then(|a| get_timestamp_sec(a, i)) else { continue };
                        if et < start_ts || et >= end_ts {
                            continue;
                        }
                        out.push(TradeDto {
                            ticket: ticket_col.and_then(|a| get_i64(a, i)).unwrap_or(0),
                            trade_type: type_col.and_then(|a| get_str(a, i)).unwrap_or_default(),
                            status: status_col.and_then(|a| get_str(a, i)).unwrap_or_else(|| "EXECUTED".into()).trim().to_string(),
                            reject_reason: reject_col.and_then(|a| get_str(a, i)).map(|s| s.trim().to_string()),
                            entry_price: ep_col.and_then(|a| get_f64(a, i)),
                            exit_price: xp_col.and_then(|a| get_f64(a, i)),
                            sl: sl_col.and_then(|a| get_f64(a, i)),
                            tp: tp_col.and_then(|a| get_f64(a, i)),
                            net_profit: np_col.and_then(|a| get_f64(a, i)),
                            session: sess_col.and_then(|a| get_str(a, i)),
                            entry_time: Some(et),
                            exit_time: xt_col.and_then(|a| get_timestamp_sec(a, i)),
                            lot_size: lot_col.and_then(|a| get_f64(a, i)),
                            spread_cost: sp_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                            commission: cm_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                            swap: sw_col.and_then(|a| get_f64(a, i)).unwrap_or(0.0),
                        });
                    }
                }
            }
        }

        let (ay, am) = Self::active_month();
        if let Some(active_start) = NaiveDate::from_ymd_opt(ay, am, 1).and_then(|d| d.and_hms_opt(0, 0, 0)) {
            if symbol == "XAUUSD" && end_excl > active_start && self.cfg.neon_configured() {
                let neon_start = start.max(active_start);
                if let Ok(client) = self.connect_neon().await {
                    let sql = "SELECT ticket, type, status, reject_reason, entry_price, exit_price, sl, tp, \
                               net_profit, session, entry_time, exit_time, lot_size, spread_cost, commission, swap \
                               FROM backtest_results_xauusd WHERE entry_time >= $1 AND entry_time < $2 ORDER BY entry_time ASC";
                    if let Ok(rows) = client.query(sql, &[&neon_start, &end_excl]).await {
                        for r in rows {
                            let et: Option<NaiveDateTime> = r.try_get(10).ok().flatten();
                            let xt: Option<NaiveDateTime> = r.try_get(11).ok().flatten();
                            out.push(TradeDto {
                                ticket: r.try_get::<_, i64>(0).or_else(|_| r.try_get::<_, i32>(0).map(i64::from)).unwrap_or(0),
                                trade_type: r.try_get::<_, Option<String>>(1).ok().flatten().unwrap_or_default(),
                                status: r.try_get::<_, Option<String>>(2).ok().flatten().unwrap_or_else(|| "EXECUTED".into()).trim().to_string(),
                                reject_reason: r.try_get::<_, Option<String>>(3).ok().flatten().map(|s| s.trim().to_string()),
                                entry_price: r.try_get::<_, Option<f64>>(4).ok().flatten(),
                                exit_price: r.try_get::<_, Option<f64>>(5).ok().flatten(),
                                sl: r.try_get::<_, Option<f64>>(6).ok().flatten(),
                                tp: r.try_get::<_, Option<f64>>(7).ok().flatten(),
                                net_profit: r.try_get::<_, Option<f64>>(8).ok().flatten(),
                                session: r.try_get::<_, Option<String>>(9).ok().flatten(),
                                entry_time: et.map(|d| Utc.from_utc_datetime(&d).timestamp()),
                                exit_time: xt.map(|d| Utc.from_utc_datetime(&d).timestamp()),
                                lot_size: r.try_get::<_, Option<f64>>(12).ok().flatten(),
                                spread_cost: r.try_get::<_, Option<f64>>(13).ok().flatten().unwrap_or(0.0),
                                commission: r.try_get::<_, Option<f64>>(14).ok().flatten().unwrap_or(0.0),
                                swap: r.try_get::<_, Option<f64>>(15).ok().flatten().unwrap_or(0.0),
                            });
                        }
                    }
                }
            }
        }

        out.sort_by_key(|t| t.entry_time.unwrap_or(0));
        Ok(out)
    }

    pub fn clear_cache(&self) {
        if let Ok(mut m) = self.candle_cache.lock() {
            m.clear();
        }
    }

    pub fn build_available_months(candles: &[CandleDto]) -> Vec<MonthItem> {
        let mut seen = HashSet::new();
        let mut items = Vec::new();
        for c in candles {
            if let Some(dt) = Utc.timestamp_opt(c.time, 0).single() {
                let key = (dt.year(), dt.month());
                if seen.insert(key) {
                    items.push(MonthItem { year: key.0, month: key.1 });
                }
            }
        }
        items.sort_by_key(|m| (m.year, m.month));
        items
    }
}

fn col_by_name_ci<'a>(batch: &'a RecordBatch, candidates: &[&str]) -> Option<&'a Arc<dyn Array>> {
    let schema = batch.schema();
    for cand in candidates {
        for (idx, field) in schema.fields().iter().enumerate() {
            if field.name().eq_ignore_ascii_case(cand) {
                return Some(batch.column(idx));
            }
        }
    }
    None
}

fn get_f64(arr: &Arc<dyn Array>, i: usize) -> Option<f64> {
    if arr.is_null(i) {
        return None;
    }
    if let Some(a) = arr.as_any().downcast_ref::<Float64Array>() {
        Some(a.value(i))
    } else if let Some(a) = arr.as_any().downcast_ref::<Float32Array>() {
        Some(a.value(i) as f64)
    } else if let Some(a) = arr.as_any().downcast_ref::<Int64Array>() {
        Some(a.value(i) as f64)
    } else if let Some(a) = arr.as_any().downcast_ref::<Int32Array>() {
        Some(a.value(i) as f64)
    } else {
        None
    }
}

fn get_i64(arr: &Arc<dyn Array>, i: usize) -> Option<i64> {
    if arr.is_null(i) {
        return None;
    }
    if let Some(a) = arr.as_any().downcast_ref::<Int64Array>() {
        Some(a.value(i))
    } else if let Some(a) = arr.as_any().downcast_ref::<Int32Array>() {
        Some(a.value(i) as i64)
    } else if let Some(a) = arr.as_any().downcast_ref::<Float64Array>() {
        Some(a.value(i) as i64)
    } else {
        None
    }
}

fn aggregate_candles(candles: &[CandleDto], is_week: bool) -> Vec<CandleDto> {
    let mut map: std::collections::BTreeMap<i64, CandleDto> = std::collections::BTreeMap::new();
    for c in candles {
        let day = c.time.div_euclid(86_400);
        let bucket_ts = if is_week {
            // Monday-based UTC week start (1970-01-01 was Thursday, offset = +3)
            let dow_mon0 = (day + 3).rem_euclid(7);
            (day - dow_mon0) * 86_400
        } else {
            day * 86_400
        };
        map.entry(bucket_ts)
            .and_modify(|acc| {
                if c.high > acc.high { acc.high = c.high; }
                if c.low < acc.low { acc.low = c.low; }
                acc.close = c.close;
                acc.volume += c.volume;
                acc.ema200 = c.ema200.or(acc.ema200);
            })
            .or_insert(CandleDto {
                time: bucket_ts,
                open: c.open,
                high: c.high,
                low: c.low,
                close: c.close,
                volume: c.volume,
                ema200: c.ema200,
                spread: c.spread,
            });
    }
    map.into_values().collect()
}

fn get_str(arr: &Arc<dyn Array>, i: usize) -> Option<String> {
    if arr.is_null(i) {
        return None;
    }
    if let Some(a) = arr.as_any().downcast_ref::<StringArray>() {
        Some(a.value(i).to_string())
    } else if let Some(a) = arr.as_any().downcast_ref::<arrow_array::LargeStringArray>() {
        Some(a.value(i).to_string())
    } else {
        None
    }
}

fn get_timestamp_sec(arr: &Arc<dyn Array>, i: usize) -> Option<i64> {
    if arr.is_null(i) {
        return None;
    }
    if let Some(a) = arr.as_any().downcast_ref::<TimestampSecondArray>() {
        Some(a.value(i))
    } else if let Some(a) = arr.as_any().downcast_ref::<TimestampMillisecondArray>() {
        Some(a.value(i) / 1_000)
    } else if let Some(a) = arr.as_any().downcast_ref::<TimestampMicrosecondArray>() {
        Some(a.value(i) / 1_000_000)
    } else if let Some(a) = arr.as_any().downcast_ref::<TimestampNanosecondArray>() {
        Some(a.value(i) / 1_000_000_000)
    } else if let Some(a) = arr.as_any().downcast_ref::<Date32Array>() {
        Some(a.value(i) as i64 * 86_400)
    } else if let Some(a) = arr.as_any().downcast_ref::<Int64Array>() {
        let v = a.value(i);
        Some(if v > 1_000_000_000_000 { v / 1000 } else { v })
    } else {
        None
    }
}
