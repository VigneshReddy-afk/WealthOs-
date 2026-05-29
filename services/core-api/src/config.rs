use anyhow::{Context, Result};

#[derive(Debug, Clone)]
pub struct Config {
    pub bind_addr: String,
    pub log_level: String,
    pub database_url: String,
    pub kafka_brokers: String,
    pub cashfree_app_id: String,
    pub cashfree_secret_key: String,
    pub cashfree_base_url: String,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        dotenvy::dotenv().ok();
        Ok(Self {
            bind_addr: std::env::var("BIND_ADDR")
                .unwrap_or_else(|_| "0.0.0.0:8002".to_string()),
            log_level: std::env::var("LOG_LEVEL")
                .unwrap_or_else(|_| "info".to_string()),
            database_url: std::env::var("DATABASE_URL")
                .context("DATABASE_URL must be set")?,
            kafka_brokers: std::env::var("KAFKA_BROKERS")
                .unwrap_or_else(|_| "kafka:29092".to_string()),
            cashfree_app_id: std::env::var("CASHFREE_APP_ID")
                .unwrap_or_default(),
            cashfree_secret_key: std::env::var("CASHFREE_SECRET_KEY")
                .unwrap_or_default(),
            cashfree_base_url: std::env::var("CASHFREE_BASE_URL")
                .unwrap_or_else(|_| "https://sandbox.cashfree.com/pg".to_string()),
        })
    }
}
