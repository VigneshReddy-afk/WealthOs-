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
        create_account, delete_account, get_accounts, update_account, CreateBankAccountParams,
        DbBankAccount, UpdateBankAccountParams,
    },
    errors::AppError,
    models::AuthUser,
    services::wealth_calculator::refresh_net_worth,
    AppState,
};

// ── Enum validator ────────────────────────────────────────────────────────────

fn validate_account_type(v: &str) -> Result<(), AppError> {
    match v {
        "savings" | "current" | "fd" | "rd" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "account_type must be one of: savings, current, fd, rd; got '{v}'"
        ))),
    }
}

// ── Response ──────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct AccountResponse {
    pub id: Uuid,
    pub account_name: String,
    pub bank_name: Option<String>,
    pub account_type: Option<String>,
    pub masked_account: Option<String>,
    pub balance: Decimal,
    pub interest_rate: Option<Decimal>,
    pub maturity_date: Option<NaiveDate>,
    pub is_primary: bool,
    pub last_synced_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

impl From<DbBankAccount> for AccountResponse {
    fn from(a: DbBankAccount) -> Self {
        Self {
            id: a.id,
            account_name: a.account_name,
            bank_name: a.bank_name,
            account_type: a.account_type,
            masked_account: a.masked_account,
            balance: a.balance,
            interest_rate: a.interest_rate,
            maturity_date: a.maturity_date,
            is_primary: a.is_primary,
            last_synced_at: a.last_synced_at,
            created_at: a.created_at,
        }
    }
}

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateAccountRequest {
    #[validate(length(min = 1, max = 255))]
    pub account_name: String,
    #[validate(length(max = 255))]
    pub bank_name: Option<String>,
    pub account_type: Option<String>,
    #[validate(length(max = 20))]
    pub masked_account: Option<String>,
    pub balance: Decimal,
    pub interest_rate: Option<Decimal>,
    pub maturity_date: Option<NaiveDate>,
    pub is_primary: Option<bool>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateAccountRequest {
    #[validate(length(min = 1, max = 255))]
    pub account_name: Option<String>,
    #[validate(length(max = 255))]
    pub bank_name: Option<String>,
    pub account_type: Option<String>,
    #[validate(length(max = 20))]
    pub masked_account: Option<String>,
    pub balance: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub maturity_date: Option<NaiveDate>,
    pub is_primary: Option<bool>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn list_accounts(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<AccountResponse>>>, AppError> {
    let accounts = get_accounts(&state.db, auth.user_id).await?;
    let resp: Vec<AccountResponse> = accounts.into_iter().map(AccountResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

pub async fn create_account_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<CreateAccountRequest>,
) -> Result<(StatusCode, Json<ApiResponse<AccountResponse>>), AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if req.balance < Decimal::ZERO {
        return Err(AppError::Validation(
            "balance cannot be negative".to_string(),
        ));
    }
    if let Some(ref t) = req.account_type {
        validate_account_type(t)?;
    }

    let params = CreateBankAccountParams {
        account_name: req.account_name,
        bank_name: req.bank_name,
        account_type: req.account_type,
        masked_account: req.masked_account,
        balance: req.balance,
        interest_rate: req.interest_rate,
        maturity_date: req.maturity_date,
        is_primary: req.is_primary.unwrap_or(false),
    };

    let account = create_account(&state.db, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        account_id = %account.id,
        event = "account.created",
        "Bank account created"
    );

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::success(AccountResponse::from(account))),
    ))
}

pub async fn update_account_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateAccountRequest>,
) -> Result<Json<ApiResponse<AccountResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if let Some(b) = req.balance {
        if b < Decimal::ZERO {
            return Err(AppError::Validation(
                "balance cannot be negative".to_string(),
            ));
        }
    }
    if let Some(ref t) = req.account_type {
        validate_account_type(t)?;
    }

    let params = UpdateBankAccountParams {
        account_name: req.account_name,
        bank_name: req.bank_name,
        account_type: req.account_type,
        masked_account: req.masked_account,
        balance: req.balance,
        interest_rate: req.interest_rate,
        maturity_date: req.maturity_date,
        is_primary: req.is_primary,
    };

    let account = update_account(&state.db, id, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        account_id = %id,
        event = "account.updated",
        "Bank account updated"
    );

    Ok(Json(ApiResponse::success(AccountResponse::from(account))))
}

pub async fn delete_account_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    delete_account(&state.db, id, auth.user_id).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        account_id = %id,
        event = "account.deleted",
        "Bank account deleted"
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

    #[test]
    fn validate_account_type_accepts_valid() {
        assert!(validate_account_type("savings").is_ok());
        assert!(validate_account_type("current").is_ok());
        assert!(validate_account_type("fd").is_ok());
        assert!(validate_account_type("rd").is_ok());
    }

    #[test]
    fn validate_account_type_rejects_invalid() {
        assert!(validate_account_type("checking").is_err());
        assert!(validate_account_type("").is_err());
    }

    #[test]
    fn create_request_rejects_empty_name() {
        let req = CreateAccountRequest {
            account_name: String::new(),
            bank_name: None,
            account_type: None,
            masked_account: None,
            balance: Decimal::ZERO,
            interest_rate: None,
            maturity_date: None,
            is_primary: None,
        };
        assert!(req.validate().is_err());
    }
}
