use axum::{middleware as axum_middleware, routing::any, routing::get, Json, Router};
use deadpool_redis::Runtime;
use serde_json::json;
use std::sync::Arc;
use tower_http::trace::TraceLayer;
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

mod config;
mod errors;
mod middleware;
mod proxy;

use config::Config;
use errors::AppError;
use middleware::auth::require_auth;
use middleware::cors::build_cors_layer;
use middleware::rate_limit::RateLimiter;

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<Config>,
    pub http_client: reqwest::Client,
    pub rate_limiter: Arc<RateLimiter>,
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

    let redis_cfg = deadpool_redis::Config::from_url(&config.redis_url);
    let redis_pool = redis_cfg.create_pool(Some(Runtime::Tokio1))?;

    let http_client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()?;

    let state = Arc::new(AppState {
        config: Arc::new(config.clone()),
        http_client,
        rate_limiter: Arc::new(RateLimiter::new(redis_pool)),
    });

    let cors_layer = build_cors_layer(&config.allowed_origins);

    // Public routes — no JWT required at gateway level.
    // The auth service handles its own auth for /auth/sessions endpoints.
    // The payments webhook is verified by Cashfree HMAC, not JWT.
    let public_routes = Router::new()
        .route("/health", get(health_handler))
        .route("/v1/auth/*path", any(proxy::proxy))
        .route("/v1/payments/webhook", any(proxy::proxy));

    // Protected routes — JWT verified + rate limited before proxying.
    let protected_routes = Router::new()
        .route("/v1/*path", any(proxy::proxy))
        .route_layer(axum_middleware::from_fn_with_state(
            Arc::clone(&state),
            require_auth,
        ));

    let app = public_routes
        .merge(protected_routes)
        .fallback(not_found_handler)
        .layer(TraceLayer::new_for_http())
        .layer(cors_layer)
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&config.bind_addr).await?;
    tracing::info!(addr = %config.bind_addr, service = "gateway", "Service started");

    axum::serve(listener, app).await?;
    Ok(())
}

async fn health_handler() -> Json<serde_json::Value> {
    Json(json!({
        "success": true,
        "data": { "status": "ok", "service": "gateway" }
    }))
}

async fn not_found_handler() -> Result<(), AppError> {
    Err(AppError::NotFound)
}
