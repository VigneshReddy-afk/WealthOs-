use axum::{routing::get, Json, Router};
use serde_json::json;
use sqlx::postgres::PgPoolOptions;
use std::sync::Arc;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

mod api;
mod config;
mod db;
mod errors;
mod feeds;
mod handlers;

use config::Config;
use errors::AppError;

#[derive(Clone)]
pub struct AppState {
    pub db: sqlx::PgPool,
    pub redis: deadpool_redis::Pool,
    pub http: reqwest::Client,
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
        .acquire_timeout(std::time::Duration::from_secs(30))
        .connect(&config.database_url)
        .await?;

    let redis = deadpool_redis::Config::from_url(&config.redis_url)
        .create_pool(Some(deadpool_redis::Runtime::Tokio1))
        .map_err(|e| anyhow::anyhow!("Redis pool error: {}", e))?;

    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .user_agent("WealthOS/1.0")
        .build()?;

    let state = Arc::new(AppState { db, redis, http });

    // Spawn background feed schedulers
    tokio::spawn(feeds::mf::start_scheduler(state.clone()));
    tokio::spawn(feeds::rbi::start_scheduler(state.clone()));
    tokio::spawn(feeds::nse::start_scheduler(state.clone()));

    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/v1/market/mutual-funds", get(handlers::market::search_mutual_funds))
        .route("/v1/market/mutual-funds/:code", get(handlers::market::get_mutual_fund))
        .route("/v1/market/rates", get(handlers::market::get_rates))
        .route("/v1/market/indices", get(handlers::market::get_indices))
        .fallback(not_found_handler)
        .layer(TraceLayer::new_for_http())
        .layer(CorsLayer::permissive())
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&config.bind_addr).await?;
    tracing::info!(addr = %config.bind_addr, service = "market-data", "Service started");

    axum::serve(listener, app).await?;
    Ok(())
}

async fn health_handler() -> Json<serde_json::Value> {
    Json(json!({
        "success": true,
        "data": { "status": "ok", "service": "market-data" }
    }))
}

async fn not_found_handler() -> Result<(), AppError> {
    Err(AppError::NotFound)
}
