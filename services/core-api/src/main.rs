use axum::{
    middleware::from_fn,
    routing::{delete, get, patch, post},
    Json, Router,
};
use metrics_exporter_prometheus::PrometheusBuilder;
use serde_json::json;
use sqlx::postgres::PgPoolOptions;
use std::sync::Arc;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

mod api;
mod config;
mod db;
mod errors;
mod events;
mod handlers;
mod middleware;
mod models;
mod services;

use config::Config;
use errors::AppError;
use events::KafkaProducer;
use middleware::auth::require_auth;

#[derive(Clone)]
pub struct AppState {
    pub db: sqlx::PgPool,
    pub kafka: Arc<KafkaProducer>,
    pub http: reqwest::Client,
    pub config: Arc<Config>,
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
        .max_connections(25)
        .min_connections(5)
        .acquire_timeout(std::time::Duration::from_secs(30))
        .connect(&config.database_url)
        .await?;

    sqlx::migrate!("../../migrations").run(&db).await?;

    let kafka = Arc::new(KafkaProducer::new(&config.kafka_brokers));

    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()?;

    // Install Prometheus metrics recorder — serves /metrics on port 9000
    PrometheusBuilder::new()
        .with_http_listener(([0, 0, 0, 0], 9000))
        .install()
        .map_err(|e| anyhow::anyhow!("failed to install Prometheus exporter: {e}"))?;

    let state = Arc::new(AppState {
        db,
        kafka,
        http,
        config: Arc::new(config.clone()),
    });

    let protected = Router::new()
        // Users
        .route("/v1/users/me", get(handlers::user::get_me))
        .route("/v1/users/me", patch(handlers::user::update_me))
        .route("/v1/users/me", delete(handlers::user::delete_me))
        // DPDPA compliance
        .route(
            "/v1/users/me/data-export",
            post(handlers::user::request_data_export),
        )
        // Financial profile
        .route(
            "/v1/users/me/financial-profile",
            get(handlers::financial_profile::get_profile),
        )
        .route(
            "/v1/users/me/financial-profile",
            post(handlers::financial_profile::create_profile),
        )
        .route(
            "/v1/users/me/financial-profile",
            patch(handlers::financial_profile::update_profile),
        )
        // Bank accounts
        .route("/v1/accounts", get(handlers::accounts::list_accounts))
        .route(
            "/v1/accounts",
            post(handlers::accounts::create_account_handler),
        )
        .route(
            "/v1/accounts/:id",
            patch(handlers::accounts::update_account_handler),
        )
        .route(
            "/v1/accounts/:id",
            delete(handlers::accounts::delete_account_handler),
        )
        // Investments — static routes before parameterised ones
        .route(
            "/v1/investments/summary",
            get(handlers::investments::get_summary),
        )
        .route(
            "/v1/investments/bulk",
            post(handlers::investments::bulk_import),
        )
        .route(
            "/v1/investments",
            get(handlers::investments::list_investments),
        )
        .route(
            "/v1/investments",
            post(handlers::investments::create_investment_handler),
        )
        .route(
            "/v1/investments/:id",
            patch(handlers::investments::update_investment_handler),
        )
        .route(
            "/v1/investments/:id",
            delete(handlers::investments::delete_investment_handler),
        )
        // Properties
        .route("/v1/properties", get(handlers::properties::list_properties))
        .route(
            "/v1/properties",
            post(handlers::properties::create_property_handler),
        )
        .route(
            "/v1/properties/:id",
            patch(handlers::properties::update_property_handler),
        )
        .route(
            "/v1/properties/:id",
            delete(handlers::properties::delete_property_handler),
        )
        // Loans — static route before parameterised
        .route("/v1/loans/analysis", get(handlers::loans::get_analysis))
        .route("/v1/loans", get(handlers::loans::list_loans))
        .route("/v1/loans", post(handlers::loans::create_loan_handler))
        .route(
            "/v1/loans/:id",
            patch(handlers::loans::update_loan_handler),
        )
        .route(
            "/v1/loans/:id",
            delete(handlers::loans::delete_loan_handler),
        )
        // Net worth
        .route("/v1/networth", get(handlers::networth::get_networth))
        .route(
            "/v1/networth/history",
            get(handlers::networth::get_history),
        )
        // Goals — static subroutes before parameterised
        .route("/v1/goals", get(handlers::goals::list_goals))
        .route("/v1/goals", post(handlers::goals::create_goal_handler))
        .route(
            "/v1/goals/:id/progress",
            get(handlers::goals::get_progress),
        )
        .route(
            "/v1/goals/:id/contribute",
            post(handlers::goals::contribute),
        )
        .route("/v1/goals/:id", get(handlers::goals::get_goal_handler))
        .route(
            "/v1/goals/:id",
            patch(handlers::goals::update_goal_handler),
        )
        .route(
            "/v1/goals/:id",
            delete(handlers::goals::delete_goal_handler),
        )
        // Notifications — static subroutes before parameterised
        .route(
            "/v1/notifications/preferences",
            get(handlers::notifications::get_preferences),
        )
        .route(
            "/v1/notifications/preferences",
            patch(handlers::notifications::update_preferences),
        )
        .route(
            "/v1/notifications/mark-all-read",
            post(handlers::notifications::mark_all_read),
        )
        .route(
            "/v1/notifications",
            get(handlers::notifications::list_notifications),
        )
        .route(
            "/v1/notifications/:id/read",
            patch(handlers::notifications::mark_read),
        )
        // Subscriptions — static routes before parameterised
        .route(
            "/v1/subscriptions/plans",
            get(handlers::subscriptions::list_plans),
        )
        .route(
            "/v1/subscriptions/current",
            get(handlers::subscriptions::get_current),
        )
        .route(
            "/v1/subscriptions/invoices",
            get(handlers::subscriptions::list_invoices),
        )
        .route(
            "/v1/subscriptions/upgrade",
            post(handlers::subscriptions::upgrade),
        )
        .route(
            "/v1/subscriptions/cancel",
            post(handlers::subscriptions::cancel),
        )
        // Community
        .route("/v1/community/feed", get(handlers::community::get_feed))
        .route(
            "/v1/community/posts",
            post(handlers::community::create_post),
        )
        .route(
            "/v1/community/posts/:id/like",
            post(handlers::community::like_post),
        )
        .route(
            "/v1/community/posts/:id/report",
            post(handlers::community::report_post),
        )
        .route(
            "/v1/community/leaderboard",
            get(handlers::community::get_leaderboard),
        )
        .route(
            "/v1/community/cohort",
            get(handlers::community::get_cohort),
        )
        .route(
            "/v1/community/benchmarks",
            get(handlers::community::get_benchmarks),
        )
        .route_layer(from_fn(require_auth));

    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/v1/payments/webhook", post(handlers::payments::cashfree_webhook))
        .merge(protected)
        .fallback(not_found_handler)
        .layer(TraceLayer::new_for_http())
        .layer(CorsLayer::permissive())
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&config.bind_addr).await?;
    tracing::info!(addr = %config.bind_addr, service = "core-api", "Service started");

    axum::serve(listener, app).await?;
    Ok(())
}

async fn health_handler() -> Json<serde_json::Value> {
    Json(json!({
        "success": true,
        "data": { "status": "ok", "service": "core-api" }
    }))
}

async fn not_found_handler() -> Result<(), AppError> {
    Err(AppError::NotFound)
}
