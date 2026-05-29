use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    Json,
};
use chrono::NaiveDate;
use deadpool_redis::redis::AsyncCommands;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use crate::{
    api::ApiResponse,
    db::queries,
    errors::AppError,
    feeds::{nse, rbi},
    AppState,
};

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct SearchQuery {
    pub q: Option<String>,
    pub category: Option<String>,
    pub limit: Option<i64>,
}

// ── Response types ────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct MutualFundResponse {
    pub scheme_code: String,
    pub scheme_name: String,
    pub fund_house: Option<String>,
    pub category: Option<String>,
    pub sub_category: Option<String>,
    pub current_nav: Option<Decimal>,
    pub nav_date: Option<NaiveDate>,
    pub expense_ratio: Option<Decimal>,
    pub returns_1y: Option<Decimal>,
    pub returns_3y: Option<Decimal>,
    pub returns_5y: Option<Decimal>,
    pub risk_rating: Option<String>,
    pub min_sip_amount: Option<Decimal>,
    pub updated_at: String,
}

#[derive(Serialize)]
pub struct MutualFundDetailResponse {
    #[serde(flatten)]
    pub fund: MutualFundResponse,
    pub historical_nav: Vec<serde_json::Value>,
}

impl From<queries::DbMutualFund> for MutualFundResponse {
    fn from(f: queries::DbMutualFund) -> Self {
        Self {
            scheme_code: f.scheme_code,
            scheme_name: f.scheme_name,
            fund_house: f.fund_house,
            category: f.category,
            sub_category: f.sub_category,
            current_nav: f.current_nav,
            nav_date: f.nav_date,
            expense_ratio: f.expense_ratio,
            returns_1y: f.returns_1y,
            returns_3y: f.returns_3y,
            returns_5y: f.returns_5y,
            risk_rating: f.risk_rating,
            min_sip_amount: f.min_sip_amount,
            updated_at: f.updated_at.to_rfc3339(),
        }
    }
}

// ── Handlers ──────────────────────────────────────────────────────────────────

/// GET /market/mutual-funds?q=<search>&category=<cat>&limit=<n>
pub async fn search_mutual_funds(
    State(state): State<Arc<AppState>>,
    Query(params): Query<SearchQuery>,
) -> Result<Json<ApiResponse<Vec<MutualFundResponse>>>, AppError> {
    let limit = params.limit.unwrap_or(20).clamp(1, 100);
    let funds = queries::search_mutual_funds(
        &state.db,
        params.q.as_deref(),
        params.category.as_deref(),
        limit,
    )
    .await?;

    let resp: Vec<MutualFundResponse> = funds.into_iter().map(MutualFundResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

/// GET /market/mutual-funds/:code
pub async fn get_mutual_fund(
    State(state): State<Arc<AppState>>,
    Path(code): Path<String>,
) -> Result<Json<ApiResponse<MutualFundDetailResponse>>, AppError> {
    let fund = queries::get_mutual_fund(&state.db, &code)
        .await?
        .ok_or(AppError::NotFound)?;

    let resp = MutualFundDetailResponse {
        fund: MutualFundResponse::from(fund),
        historical_nav: vec![], // historical NAV table not in current schema
    };
    Ok(Json(ApiResponse::success(resp)))
}

/// GET /market/rates
pub async fn get_rates(
    State(state): State<Arc<AppState>>,
) -> Result<Json<serde_json::Value>, AppError> {
    let mut conn = state.redis.get().await?;
    let raw: Option<String> = conn.get(rbi::REDIS_KEY).await?;

    let data: serde_json::Value = match raw {
        Some(s) => serde_json::from_str(&s).unwrap_or(serde_json::Value::Null),
        None => {
            tracing::warn!("RBI rates not in Redis — returning defaults");
            serde_json::from_str(&crate::feeds::rbi::default_rates_json()).unwrap_or_default()
        }
    };

    Ok(Json(serde_json::json!({ "success": true, "data": data })))
}

/// GET /market/indices
pub async fn get_indices(
    State(state): State<Arc<AppState>>,
) -> Result<Json<serde_json::Value>, AppError> {
    let mut conn = state.redis.get().await?;
    let raw: Option<String> = conn.get(nse::REDIS_KEY).await?;

    let data: serde_json::Value = match raw {
        Some(s) => serde_json::from_str(&s).unwrap_or(serde_json::Value::Null),
        None => {
            tracing::warn!("NSE indices not in Redis — returning defaults");
            serde_json::from_str(&crate::feeds::nse::default_indices_json()).unwrap_or_default()
        }
    };

    Ok(Json(serde_json::json!({ "success": true, "data": data })))
}
