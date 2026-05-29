use anyhow::{Context, Result};

#[derive(Debug, Clone)]
pub struct Config {
    pub bind_addr: String,
    pub log_level: String,
    pub database_url: String,
    pub redis_url: String,
    pub jwt_secret: String,
    pub jwt_expiry_secs: u64,
    pub refresh_token_expiry_days: i64,
    pub google_client_id: String,
    pub google_client_secret: String,
    pub twilio_account_sid: String,
    pub twilio_auth_token: String,
    pub twilio_verify_service_sid: String,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        dotenvy::dotenv().ok();

        let bind_addr =
            std::env::var("BIND_ADDR").unwrap_or_else(|_| "0.0.0.0:8001".to_string());

        let log_level =
            std::env::var("LOG_LEVEL").unwrap_or_else(|_| "info".to_string());

        let database_url =
            std::env::var("DATABASE_URL").context("DATABASE_URL must be set")?;

        let redis_url =
            std::env::var("REDIS_URL").context("REDIS_URL must be set")?;

        let jwt_secret =
            std::env::var("JWT_SECRET").context("JWT_SECRET must be set")?;

        let jwt_expiry_secs = std::env::var("JWT_EXPIRY_SECS")
            .unwrap_or_else(|_| "900".to_string())
            .parse::<u64>()
            .context("JWT_EXPIRY_SECS must be a positive integer")?;

        let refresh_token_expiry_days = std::env::var("REFRESH_TOKEN_EXPIRY_DAYS")
            .unwrap_or_else(|_| "30".to_string())
            .parse::<i64>()
            .context("REFRESH_TOKEN_EXPIRY_DAYS must be a positive integer")?;

        let google_client_id =
            std::env::var("GOOGLE_CLIENT_ID").unwrap_or_default();

        let google_client_secret =
            std::env::var("GOOGLE_CLIENT_SECRET").unwrap_or_default();

        let twilio_account_sid =
            std::env::var("TWILIO_ACCOUNT_SID").unwrap_or_default();

        let twilio_auth_token =
            std::env::var("TWILIO_AUTH_TOKEN").unwrap_or_default();

        let twilio_verify_service_sid =
            std::env::var("TWILIO_VERIFY_SERVICE_SID").unwrap_or_default();

        Ok(Self {
            bind_addr,
            log_level,
            database_url,
            redis_url,
            jwt_secret,
            jwt_expiry_secs,
            refresh_token_expiry_days,
            google_client_id,
            google_client_secret,
            twilio_account_sid,
            twilio_auth_token,
            twilio_verify_service_sid,
        })
    }
}
