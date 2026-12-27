use std::env;
use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct AppConfig {
    pub port: u16,
    pub wasm_dir: PathBuf,
    pub pg_host: String,
    pub pg_database: String,
    pub pg_user: String,
    pub pg_password: String,
    pub pg_sslmode: String,
    pub minio_endpoint: String,
    pub minio_access_key: String,
    pub minio_secret_key: String,
    pub minio_bucket: String,
    pub minio_secure: bool,
}

impl AppConfig {
    pub fn load() -> Self {
        // Load god-hand-trading/backend/.env first (contains both PG* and MINIO_*), then fallback to ../.env (never log secrets)
        if dotenvy::from_filename("../backend/.env").is_err() {
            if let Ok(text) = std::fs::read_to_string("../backend/.env") {
                for line in text.lines() {
                    let t = line.trim();
                    if t.is_empty() || t.starts_with('#') {
                        continue;
                    }
                    if let Some((k, v)) = t.split_once('=') {
                        let k = k.trim();
                        let v = v.trim().trim_matches('"').trim_matches('\'');
                        if !k.is_empty() && env::var_os(k).is_none() {
                            env::set_var(k, v);
                        }
                    }
                }
            }
        }
        let _ = dotenvy::from_filename("../.env");
        let _ = dotenvy::dotenv();

        let port = env::var("REPLAY_SERVER_PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(8090);

        let wasm_dir = env::var("REPLAY_WASM_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("../frontend/public/replay-wasm"));

        Self {
            port,
            wasm_dir,
            pg_host: env::var("PGHOST").unwrap_or_default(),
            pg_database: env::var("PGDATABASE").unwrap_or_else(|_| "neondb".to_string()),
            pg_user: env::var("PGUSER").unwrap_or_default(),
            pg_password: env::var("PGPASSWORD").unwrap_or_default(),
            pg_sslmode: env::var("PGSSLMODE").unwrap_or_else(|_| "require".to_string()),
            minio_endpoint: env::var("MINIO_ENDPOINT").unwrap_or_default(),
            minio_access_key: env::var("MINIO_ACCESS_KEY").unwrap_or_default(),
            minio_secret_key: env::var("MINIO_SECRET_KEY").unwrap_or_default(),
            minio_bucket: env::var("MINIO_BUCKET").unwrap_or_else(|_| "marketdata".to_string()),
            minio_secure: env::var("MINIO_SECURE")
                .map(|v| matches!(v.to_lowercase().as_str(), "1" | "true" | "yes"))
                .unwrap_or(false),
        }
    }

    pub fn neon_configured(&self) -> bool {
        !self.pg_host.is_empty() && !self.pg_user.is_empty() && !self.pg_password.is_empty()
    }

    pub fn minio_configured(&self) -> bool {
        !self.minio_endpoint.is_empty()
            && !self.minio_access_key.is_empty()
            && !self.minio_secret_key.is_empty()
    }
}
