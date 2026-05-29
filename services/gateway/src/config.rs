use anyhow::{Context, Result};

#[derive(Debug, Clone)]
pub struct Config {
    pub bind_addr: String,
    pub log_level: String,
    pub jwt_secret: String,
    pub redis_url: String,
    /// Downstream service base URLs (no trailing slash)
    pub auth_service_url: String,
    pub core_api_url: String,
    pub ai_engine_url: String,
    pub market_data_url: String,
    /// Comma-separated allowed CORS origins. Empty = permissive (dev only).
    pub allowed_origins: Vec<String>,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        dotenvy::dotenv().ok();

        let allowed_origins = std::env::var("ALLOWED_ORIGINS")
            .unwrap_or_default()
            .split(',')
            .filter(|s| !s.is_empty())
            .map(|s| s.trim().to_string())
            .collect();

        Ok(Self {
            bind_addr: std::env::var("BIND_ADDR")
                .unwrap_or_else(|_| "0.0.0.0:8000".to_string()),
            log_level: std::env::var("LOG_LEVEL")
                .unwrap_or_else(|_| "info".to_string()),
            jwt_secret: std::env::var("JWT_SECRET")
                .context("JWT_SECRET must be set")?,
            redis_url: std::env::var("REDIS_URL")
                .context("REDIS_URL must be set")?,
            auth_service_url: std::env::var("AUTH_SERVICE_URL")
                .unwrap_or_else(|_| "http://localhost:8001".to_string()),
            core_api_url: std::env::var("CORE_API_URL")
                .unwrap_or_else(|_| "http://localhost:8002".to_string()),
            ai_engine_url: std::env::var("AI_ENGINE_URL")
                .unwrap_or_else(|_| "http://localhost:8003".to_string()),
            market_data_url: std::env::var("MARKET_DATA_URL")
                .unwrap_or_else(|_| "http://localhost:8004".to_string()),
            allowed_origins,
        })
    }
}
