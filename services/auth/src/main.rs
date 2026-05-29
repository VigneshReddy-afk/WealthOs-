use axum::{
    routing::{delete, get, post},
    Json, Router,
};
use deadpool_redis::Runtime;
use serde_json::json;
use sqlx::postgres::PgPoolOptions;
use std::sync::Arc;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

mod api;
mod config;
mod db;
mod errors;
mod handlers;
mod middleware;
mod services;

use config::Config;
use errors::AppError;
use middleware::rate_limit::RateLimiter;

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<Config>,
    pub db: sqlx::PgPool,
    pub redis: deadpool_redis::Pool,
    pub rate_limiter: Arc<RateLimiter>,
    pub http_client: reqwest::Client,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let config = Config::from_env()?;

    tracing_subscriber::registry()
        .with(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new(&config.log_level)),
        )
        .with(fmt::layer().json())
        .init();

    let db = PgPoolOptions::new()
        .max_connections(10)
        .connect(&config.database_url)
        .await?;

    sqlx::migrate!("../../migrations").run(&db).await?;

    let redis_cfg = deadpool_redis::Config::from_url(&config.redis_url);
    let redis = redis_cfg.create_pool(Some(Runtime::Tokio1))?;

    let rate_limiter = Arc::new(RateLimiter::new(redis.clone()));
    let http_client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()?;

    let state = AppState {
        config: Arc::new(config.clone()),
        db,
        redis,
        rate_limiter,
        http_client,
    };

    let app = Router::new()
        .route("/health", get(health_handler))
        .route(
            "/v1/auth/send-otp",
            post(handlers::send_otp::send_otp),
        )
        .route(
            "/v1/auth/verify-otp",
            post(handlers::verify_otp::verify_otp),
        )
        .route(
            "/v1/auth/google",
            post(handlers::google_oauth::google_oauth),
        )
        .route("/v1/auth/refresh", post(handlers::refresh::refresh))
        .route("/v1/auth/logout", post(handlers::logout::logout))
        .route(
            "/v1/auth/logout-all",
            post(handlers::logout::logout_all),
        )
        .route(
            "/v1/auth/sessions",
            get(handlers::sessions::list_sessions),
        )
        .route(
            "/v1/auth/sessions/:id",
            delete(handlers::sessions::revoke_session),
        )
        .fallback(not_found_handler)
        .layer(TraceLayer::new_for_http())
        .layer(CorsLayer::permissive())
        .with_state(Arc::new(state));

    let listener = tokio::net::TcpListener::bind(&config.bind_addr).await?;
    tracing::info!(addr = %config.bind_addr, service = "auth", "Service started");

    axum::serve(listener, app).await?;
    Ok(())
}

async fn health_handler() -> Json<serde_json::Value> {
    Json(json!({
        "success": true,
        "data": { "status": "ok", "service": "auth" }
    }))
}

async fn not_found_handler() -> Result<(), AppError> {
    Err(AppError::NotFound)
}
