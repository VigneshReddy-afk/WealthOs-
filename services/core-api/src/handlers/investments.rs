use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Extension, Json,
};
use chrono::{DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::queries::{
        create_investment, delete_investment, get_investment_type_sums, get_investments,
        update_investment, CreateInvestmentParams, DbInvestment, InvestmentTypeSummary,
        UpdateInvestmentParams,
    },
    errors::AppError,
    models::AuthUser,
    services::wealth_calculator::refresh_net_worth,
    AppState,
};

// ── Enum validator ────────────────────────────────────────────────────────────

fn validate_investment_type(v: &str) -> Result<(), AppError> {
    match v {
        "mutual_fund" | "stock" | "ppf" | "nps" | "epf" | "fd" | "gold" | "crypto" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "investment_type must be one of: mutual_fund, stock, ppf, nps, epf, fd, gold, crypto; got '{v}'"
        ))),
    }
}

fn compute_returns_percent(current_value: Decimal, invested_amount: Decimal) -> Option<Decimal> {
    if invested_amount == Decimal::ZERO {
        return None;
    }
    Some((current_value - invested_amount) / invested_amount * Decimal::from(100))
}

// ── Response ──────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct InvestmentResponse {
    pub id: Uuid,
    pub investment_type: String,
    pub instrument_name: String,
    pub instrument_code: Option<String>,
    pub units: Option<Decimal>,
    pub purchase_price: Option<Decimal>,
    pub current_price: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub current_value: Decimal,
    pub invested_amount: Decimal,
    pub returns_percent: Option<Decimal>,
    pub returns_amount: Decimal,
    pub is_sip: bool,
    pub sip_amount: Option<Decimal>,
    pub sip_date: Option<i32>,
    pub last_updated: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

impl From<DbInvestment> for InvestmentResponse {
    fn from(i: DbInvestment) -> Self {
        Self {
            id: i.id,
            investment_type: i.investment_type,
            instrument_name: i.instrument_name,
            instrument_code: i.instrument_code,
            units: i.units,
            purchase_price: i.purchase_price,
            current_price: i.current_price,
            purchase_date: i.purchase_date,
            current_value: i.current_value,
            invested_amount: i.invested_amount,
            returns_percent: i.returns_percent,
            returns_amount: i.returns_amount,
            is_sip: i.is_sip,
            sip_amount: i.sip_amount,
            sip_date: i.sip_date,
            last_updated: i.last_updated,
            created_at: i.created_at,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct PortfolioSummary {
    pub total_invested: Decimal,
    pub total_current_value: Decimal,
    pub total_returns: Decimal,
    pub returns_percent: Option<Decimal>,
    pub by_type: Vec<TypeSummary>,
}

#[derive(Debug, Serialize)]
pub struct TypeSummary {
    pub investment_type: String,
    pub invested: Decimal,
    pub current_value: Decimal,
    pub returns: Decimal,
}

impl From<InvestmentTypeSummary> for TypeSummary {
    fn from(s: InvestmentTypeSummary) -> Self {
        let returns = s.total_current - s.total_invested;
        Self {
            investment_type: s.investment_type,
            invested: s.total_invested,
            current_value: s.total_current,
            returns,
        }
    }
}

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateInvestmentRequest {
    pub investment_type: String,
    #[validate(length(min = 1, max = 255))]
    pub instrument_name: String,
    #[validate(length(max = 50))]
    pub instrument_code: Option<String>,
    pub units: Option<Decimal>,
    pub purchase_price: Option<Decimal>,
    pub current_price: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub current_value: Decimal,
    pub invested_amount: Decimal,
    pub is_sip: Option<bool>,
    pub sip_amount: Option<Decimal>,
    #[validate(range(min = 1, max = 31))]
    pub sip_date: Option<i32>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateInvestmentRequest {
    pub current_price: Option<Decimal>,
    pub units: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub invested_amount: Option<Decimal>,
    pub is_sip: Option<bool>,
    pub sip_amount: Option<Decimal>,
    #[validate(range(min = 1, max = 31))]
    pub sip_date: Option<i32>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn list_investments(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<InvestmentResponse>>>, AppError> {
    let investments = get_investments(&state.db, auth.user_id).await?;
    let resp: Vec<_> = investments.into_iter().map(InvestmentResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

pub async fn get_summary(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<PortfolioSummary>>, AppError> {
    let type_sums = get_investment_type_sums(&state.db, auth.user_id).await?;

    let total_invested: Decimal = type_sums.iter().map(|s| s.total_invested).sum();
    let total_current: Decimal = type_sums.iter().map(|s| s.total_current).sum();
    let total_returns = total_current - total_invested;

    let returns_percent = compute_returns_percent(total_current, total_invested);
    let by_type: Vec<TypeSummary> = type_sums.into_iter().map(TypeSummary::from).collect();

    Ok(Json(ApiResponse::success(PortfolioSummary {
        total_invested,
        total_current_value: total_current,
        total_returns,
        returns_percent,
        by_type,
    })))
}

pub async fn create_investment_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<CreateInvestmentRequest>,
) -> Result<(StatusCode, Json<ApiResponse<InvestmentResponse>>), AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    validate_investment_type(&req.investment_type)?;

    if req.current_value < Decimal::ZERO {
        return Err(AppError::Validation(
            "current_value cannot be negative".to_string(),
        ));
    }
    if req.invested_amount < Decimal::ZERO {
        return Err(AppError::Validation(
            "invested_amount cannot be negative".to_string(),
        ));
    }

    let returns_percent = compute_returns_percent(req.current_value, req.invested_amount);

    let params = CreateInvestmentParams {
        investment_type: req.investment_type,
        instrument_name: req.instrument_name,
        instrument_code: req.instrument_code,
        units: req.units,
        purchase_price: req.purchase_price,
        current_price: req.current_price,
        purchase_date: req.purchase_date,
        current_value: req.current_value,
        invested_amount: req.invested_amount,
        returns_percent,
        is_sip: req.is_sip.unwrap_or(false),
        sip_amount: req.sip_amount,
        sip_date: req.sip_date,
    };

    let investment = create_investment(&state.db, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        investment_id = %investment.id,
        event = "investment.created",
        "Investment created"
    );

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::success(InvestmentResponse::from(investment))),
    ))
}

pub async fn bulk_import(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(items): Json<Vec<CreateInvestmentRequest>>,
) -> Result<(StatusCode, Json<ApiResponse<BulkImportResponse>>), AppError> {
    if items.is_empty() {
        return Err(AppError::Validation(
            "at least one investment required".to_string(),
        ));
    }
    if items.len() > 100 {
        return Err(AppError::Validation(
            "bulk import limit is 100 investments per request".to_string(),
        ));
    }

    for item in &items {
        item.validate()
            .map_err(|e| AppError::Validation(e.to_string()))?;
        validate_investment_type(&item.investment_type)?;
    }

    let mut created = Vec::with_capacity(items.len());
    for item in items {
        let returns_percent = compute_returns_percent(item.current_value, item.invested_amount);
        let params = CreateInvestmentParams {
            investment_type: item.investment_type,
            instrument_name: item.instrument_name,
            instrument_code: item.instrument_code,
            units: item.units,
            purchase_price: item.purchase_price,
            current_price: item.current_price,
            purchase_date: item.purchase_date,
            current_value: item.current_value,
            invested_amount: item.invested_amount,
            returns_percent,
            is_sip: item.is_sip.unwrap_or(false),
            sip_amount: item.sip_amount,
            sip_date: item.sip_date,
        };
        let inv = create_investment(&state.db, auth.user_id, params).await?;
        created.push(InvestmentResponse::from(inv));
    }

    let count = created.len();
    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        count = count,
        event = "investment.bulk_imported",
        "Investments bulk imported"
    );

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::success(BulkImportResponse {
            created: count,
            investments: created,
        })),
    ))
}

#[derive(Debug, Serialize)]
pub struct BulkImportResponse {
    pub created: usize,
    pub investments: Vec<InvestmentResponse>,
}

pub async fn update_investment_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateInvestmentRequest>,
) -> Result<Json<ApiResponse<InvestmentResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    let params = UpdateInvestmentParams {
        current_price: req.current_price,
        units: req.units,
        current_value: req.current_value,
        invested_amount: req.invested_amount,
        is_sip: req.is_sip,
        sip_amount: req.sip_amount,
        sip_date: req.sip_date,
    };

    let investment = update_investment(&state.db, id, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        investment_id = %id,
        event = "investment.updated",
        "Investment updated"
    );

    Ok(Json(ApiResponse::success(InvestmentResponse::from(
        investment,
    ))))
}

pub async fn delete_investment_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    delete_investment(&state.db, id, auth.user_id).await?;
    spawn_net_worth_refresh(&state.db, auth.user_id);
    tracing::info!(
        user_id = %auth.user_id,
        investment_id = %id,
        event = "investment.deleted",
        "Investment deleted"
    );
    Ok(StatusCode::NO_CONTENT)
}

fn spawn_net_worth_refresh(pool: &sqlx::PgPool, user_id: Uuid) {
    let pool = pool.clone();
    tokio::spawn(async move {
        if let Err(e) = refresh_net_worth(&pool, user_id).await {
            tracing::error!(
                user_id = %user_id,
                error = %e,
                "Failed to refresh net worth snapshot"
            );
        }
    });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal::prelude::FromPrimitive;

    #[test]
    fn validate_investment_type_accepts_all_valid() {
        for t in ["mutual_fund", "stock", "ppf", "nps", "epf", "fd", "gold", "crypto"] {
            assert!(validate_investment_type(t).is_ok(), "should accept {t}");
        }
    }

    #[test]
    fn validate_investment_type_rejects_invalid() {
        assert!(validate_investment_type("bonds").is_err());
        assert!(validate_investment_type("").is_err());
    }

    #[test]
    fn compute_returns_percent_correct() {
        let current = Decimal::from_f64(120_000.0).unwrap();
        let invested = Decimal::from_f64(100_000.0).unwrap();
        let pct = compute_returns_percent(current, invested).unwrap();
        assert_eq!(pct, Decimal::from(20));
    }

    #[test]
    fn compute_returns_percent_zero_invested_is_none() {
        assert!(compute_returns_percent(Decimal::from(100), Decimal::ZERO).is_none());
    }

    #[test]
    fn compute_returns_percent_negative_return() {
        let current = Decimal::from_f64(80_000.0).unwrap();
        let invested = Decimal::from_f64(100_000.0).unwrap();
        let pct = compute_returns_percent(current, invested).unwrap();
        assert!(pct.is_sign_negative());
    }
}
