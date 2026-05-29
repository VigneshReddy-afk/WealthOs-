use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Extension, Json,
};
use chrono::{DateTime, Datelike, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::queries::{
        create_loan, delete_loan, get_loans, get_monthly_income, update_loan, CreateLoanParams,
        DbLoan, UpdateLoanParams,
    },
    errors::AppError,
    models::AuthUser,
    services::wealth_calculator::refresh_net_worth,
    AppState,
};

// ── Enum validator ────────────────────────────────────────────────────────────

fn validate_loan_type(v: &str) -> Result<(), AppError> {
    match v {
        "home" | "personal" | "car" | "education" | "credit_card" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "loan_type must be one of: home, personal, car, education, credit_card; got '{v}'"
        ))),
    }
}

fn months_remaining(end_date: NaiveDate) -> i64 {
    let today = Utc::now().date_naive();
    if end_date <= today {
        return 0;
    }
    let years = end_date.year() as i64 - today.year() as i64;
    let months = end_date.month() as i64 - today.month() as i64;
    (years * 12 + months).max(0)
}

// ── Response ──────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct LoanResponse {
    pub id: Uuid,
    pub loan_type: String,
    pub lender_name: Option<String>,
    pub principal_amount: Option<Decimal>,
    pub outstanding_amount: Option<Decimal>,
    pub emi_amount: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
    pub months_remaining: Option<i64>,
    pub emi_date: Option<i32>,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

impl From<DbLoan> for LoanResponse {
    fn from(l: DbLoan) -> Self {
        let months = l.end_date.map(months_remaining);
        Self {
            id: l.id,
            loan_type: l.loan_type,
            lender_name: l.lender_name,
            principal_amount: l.principal_amount,
            outstanding_amount: l.outstanding_amount,
            emi_amount: l.emi_amount,
            interest_rate: l.interest_rate,
            start_date: l.start_date,
            end_date: l.end_date,
            months_remaining: months,
            emi_date: l.emi_date,
            is_active: l.is_active,
            created_at: l.created_at,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct LoanAnalysis {
    pub total_emi: Decimal,
    pub total_outstanding: Decimal,
    pub debt_to_income_ratio: Option<Decimal>,
    pub highest_interest_loan: Option<HighestInterestLoan>,
    pub recommendation: String,
}

#[derive(Debug, Serialize)]
pub struct HighestInterestLoan {
    pub id: Uuid,
    pub loan_type: String,
    pub lender_name: Option<String>,
    pub interest_rate: Decimal,
    pub outstanding_amount: Option<Decimal>,
}

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateLoanRequest {
    pub loan_type: String,
    #[validate(length(max = 255))]
    pub lender_name: Option<String>,
    pub principal_amount: Option<Decimal>,
    pub outstanding_amount: Option<Decimal>,
    pub emi_amount: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
    #[validate(range(min = 1, max = 31))]
    pub emi_date: Option<i32>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateLoanRequest {
    #[validate(length(max = 255))]
    pub lender_name: Option<String>,
    pub outstanding_amount: Option<Decimal>,
    pub emi_amount: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub end_date: Option<NaiveDate>,
    #[validate(range(min = 1, max = 31))]
    pub emi_date: Option<i32>,
    pub is_active: Option<bool>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn list_loans(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<LoanResponse>>>, AppError> {
    let loans = get_loans(&state.db, auth.user_id).await?;
    let resp: Vec<_> = loans.into_iter().map(LoanResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

pub async fn create_loan_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<CreateLoanRequest>,
) -> Result<(StatusCode, Json<ApiResponse<LoanResponse>>), AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    validate_loan_type(&req.loan_type)?;

    let params = CreateLoanParams {
        loan_type: req.loan_type,
        lender_name: req.lender_name,
        principal_amount: req.principal_amount,
        outstanding_amount: req.outstanding_amount,
        emi_amount: req.emi_amount,
        interest_rate: req.interest_rate,
        start_date: req.start_date,
        end_date: req.end_date,
        emi_date: req.emi_date,
    };

    let loan = create_loan(&state.db, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        loan_id = %loan.id,
        event = "loan.created",
        "Loan created"
    );

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::success(LoanResponse::from(loan))),
    ))
}

pub async fn update_loan_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateLoanRequest>,
) -> Result<Json<ApiResponse<LoanResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    let params = UpdateLoanParams {
        lender_name: req.lender_name,
        outstanding_amount: req.outstanding_amount,
        emi_amount: req.emi_amount,
        interest_rate: req.interest_rate,
        end_date: req.end_date,
        emi_date: req.emi_date,
        is_active: req.is_active,
    };

    let loan = update_loan(&state.db, id, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        loan_id = %id,
        event = "loan.updated",
        "Loan updated"
    );

    Ok(Json(ApiResponse::success(LoanResponse::from(loan))))
}

pub async fn delete_loan_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    delete_loan(&state.db, id, auth.user_id).await?;
    spawn_net_worth_refresh(&state.db, auth.user_id);
    tracing::info!(
        user_id = %auth.user_id,
        loan_id = %id,
        event = "loan.deleted",
        "Loan deleted"
    );
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_analysis(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<LoanAnalysis>>, AppError> {
    let loans = get_loans(&state.db, auth.user_id).await?;
    let monthly_income = get_monthly_income(&state.db, auth.user_id).await?;

    let active_loans: Vec<&DbLoan> = loans.iter().filter(|l| l.is_active).collect();

    let total_emi: Decimal = active_loans
        .iter()
        .filter_map(|l| l.emi_amount)
        .sum();

    let total_outstanding: Decimal = active_loans
        .iter()
        .filter_map(|l| l.outstanding_amount)
        .sum();

    let debt_to_income_ratio = monthly_income
        .filter(|&income| income > Decimal::ZERO)
        .map(|income| total_emi / income);

    let highest_interest_loan = active_loans
        .iter()
        .filter_map(|l| l.interest_rate.map(|r| (r, l)))
        .max_by(|(a, _), (b, _)| a.cmp(b))
        .map(|(rate, l)| HighestInterestLoan {
            id: l.id,
            loan_type: l.loan_type.clone(),
            lender_name: l.lender_name.clone(),
            interest_rate: rate,
            outstanding_amount: l.outstanding_amount,
        });

    let recommendation = build_recommendation(debt_to_income_ratio, &highest_interest_loan);

    Ok(Json(ApiResponse::success(LoanAnalysis {
        total_emi,
        total_outstanding,
        debt_to_income_ratio,
        highest_interest_loan,
        recommendation,
    })))
}

fn build_recommendation(
    dti: Option<Decimal>,
    highest_rate: &Option<HighestInterestLoan>,
) -> String {
    match dti {
        Some(ratio) if ratio > Decimal::new(40, 2) => {
            if let Some(loan) = highest_rate {
                format!(
                    "Your debt-to-income ratio is high ({:.1}%). Consider prepaying the {} loan from {} ({:.2}% interest) to reduce your burden.",
                    ratio * Decimal::from(100),
                    loan.loan_type,
                    loan.lender_name.as_deref().unwrap_or("lender"),
                    loan.interest_rate,
                )
            } else {
                format!(
                    "Your debt-to-income ratio is high ({:.1}%). Consider accelerating repayment.",
                    ratio * Decimal::from(100)
                )
            }
        }
        Some(ratio) if ratio > Decimal::new(30, 2) => {
            "Your debt burden is manageable. Focus on maintaining EMI payments on time.".to_string()
        }
        _ => {
            if let Some(loan) = highest_rate {
                format!(
                    "Good debt management. If you have surplus savings, consider prepaying the {} loan ({:.2}% interest) for better returns.",
                    loan.loan_type,
                    loan.interest_rate,
                )
            } else {
                "Your debt position looks healthy.".to_string()
            }
        }
    }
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
    fn validate_loan_type_accepts_valid() {
        for t in ["home", "personal", "car", "education", "credit_card"] {
            assert!(validate_loan_type(t).is_ok(), "should accept {t}");
        }
    }

    #[test]
    fn validate_loan_type_rejects_invalid() {
        assert!(validate_loan_type("mortgage").is_err());
        assert!(validate_loan_type("").is_err());
    }

    #[test]
    fn months_remaining_future_date() {
        let future = Utc::now().date_naive()
            + chrono::Duration::days(365);
        assert!(months_remaining(future) > 0);
    }

    #[test]
    fn months_remaining_past_date() {
        let past = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap();
        assert_eq!(months_remaining(past), 0);
    }

    #[test]
    fn recommendation_high_dti() {
        let dti = Some(Decimal::new(45, 2));
        let rec = build_recommendation(dti, &None);
        assert!(rec.contains("high"));
    }
}
