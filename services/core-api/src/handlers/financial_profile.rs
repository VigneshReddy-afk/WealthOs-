use std::sync::Arc;

use axum::{extract::State, http::StatusCode, Extension, Json};
use chrono::{DateTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::queries::{
        create_financial_profile, get_financial_profile, update_financial_profile,
        upsert_net_worth_snapshot, CreateFinancialProfileParams, DbFinancialProfile,
        UpdateFinancialProfileParams,
    },
    errors::AppError,
    events::{ProfileCompletedEvent, ProfileUpdatedEvent},
    models::AuthUser,
    AppState,
};

// ── Enum validators ───────────────────────────────────────────────────────────

fn validate_income_type(v: &str) -> Result<(), AppError> {
    match v {
        "salaried" | "self_employed" | "business" | "freelance" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "income_type must be one of: salaried, self_employed, business, freelance; got '{v}'"
        ))),
    }
}

fn validate_risk_appetite(v: &str) -> Result<(), AppError> {
    match v {
        "conservative" | "moderate" | "aggressive" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "risk_appetite must be one of: conservative, moderate, aggressive; got '{v}'"
        ))),
    }
}

fn validate_investment_horizon(v: &str) -> Result<(), AppError> {
    match v {
        "short" | "medium" | "long" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "investment_horizon must be one of: short, medium, long; got '{v}'"
        ))),
    }
}

fn validate_financial_knowledge(v: &str) -> Result<(), AppError> {
    match v {
        "beginner" | "intermediate" | "advanced" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "financial_knowledge must be one of: beginner, intermediate, advanced; got '{v}'"
        ))),
    }
}

// ── Response type ─────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct FinancialProfileResponse {
    pub id: Uuid,
    pub user_id: Uuid,
    pub monthly_income: Option<Decimal>,
    pub income_type: Option<String>,
    pub employer_name: Option<String>,
    pub job_title: Option<String>,
    pub industry: Option<String>,
    pub years_of_experience: Option<i32>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub monthly_expenses: Option<Decimal>,
    pub existing_emi: Option<Decimal>,
    pub dependents: i32,
    pub risk_appetite: Option<String>,
    pub investment_horizon: Option<String>,
    pub financial_knowledge: Option<String>,
    pub onboarding_completed: bool,
    pub last_updated: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

impl From<DbFinancialProfile> for FinancialProfileResponse {
    fn from(p: DbFinancialProfile) -> Self {
        Self {
            id: p.id,
            user_id: p.user_id,
            monthly_income: p.monthly_income,
            income_type: p.income_type,
            employer_name: p.employer_name,
            job_title: p.job_title,
            industry: p.industry,
            years_of_experience: p.years_of_experience,
            city: p.city,
            state: p.state,
            monthly_expenses: p.monthly_expenses,
            existing_emi: p.existing_emi,
            dependents: p.dependents,
            risk_appetite: p.risk_appetite,
            investment_horizon: p.investment_horizon,
            financial_knowledge: p.financial_knowledge,
            onboarding_completed: p.onboarding_completed,
            last_updated: p.last_updated,
            created_at: p.created_at,
        }
    }
}

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateFinancialProfileRequest {
    pub monthly_income: Decimal,
    pub income_type: String,
    #[validate(length(max = 255))]
    pub employer_name: Option<String>,
    #[validate(length(max = 255))]
    pub job_title: Option<String>,
    #[validate(length(max = 255))]
    pub industry: Option<String>,
    #[validate(range(min = 0, max = 60))]
    pub years_of_experience: Option<i32>,
    #[validate(length(max = 255))]
    pub city: Option<String>,
    #[validate(length(max = 255))]
    pub state: Option<String>,
    pub monthly_expenses: Option<Decimal>,
    pub existing_emi: Option<Decimal>,
    #[validate(range(min = 0, max = 20))]
    pub dependents: Option<i32>,
    pub risk_appetite: String,
    pub investment_horizon: Option<String>,
    pub financial_knowledge: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateFinancialProfileRequest {
    pub monthly_income: Option<Decimal>,
    pub income_type: Option<String>,
    #[validate(length(max = 255))]
    pub employer_name: Option<String>,
    #[validate(length(max = 255))]
    pub job_title: Option<String>,
    #[validate(length(max = 255))]
    pub industry: Option<String>,
    #[validate(range(min = 0, max = 60))]
    pub years_of_experience: Option<i32>,
    #[validate(length(max = 255))]
    pub city: Option<String>,
    #[validate(length(max = 255))]
    pub state: Option<String>,
    pub monthly_expenses: Option<Decimal>,
    pub existing_emi: Option<Decimal>,
    #[validate(range(min = 0, max = 20))]
    pub dependents: Option<i32>,
    pub risk_appetite: Option<String>,
    pub investment_horizon: Option<String>,
    pub financial_knowledge: Option<String>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn get_profile(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<FinancialProfileResponse>>, AppError> {
    let profile = get_financial_profile(&state.db, auth.user_id)
        .await?
        .ok_or(AppError::NotFound)?;

    Ok(Json(ApiResponse::success(FinancialProfileResponse::from(
        profile,
    ))))
}

pub async fn create_profile(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<CreateFinancialProfileRequest>,
) -> Result<(StatusCode, Json<ApiResponse<FinancialProfileResponse>>), AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if req.monthly_income <= Decimal::ZERO {
        return Err(AppError::Validation(
            "monthly_income must be greater than 0".to_string(),
        ));
    }

    validate_income_type(&req.income_type)?;
    validate_risk_appetite(&req.risk_appetite)?;

    if let Some(ref h) = req.investment_horizon {
        validate_investment_horizon(h)?;
    }
    if let Some(ref k) = req.financial_knowledge {
        validate_financial_knowledge(k)?;
    }

    let params = CreateFinancialProfileParams {
        monthly_income: req.monthly_income,
        income_type: req.income_type,
        employer_name: req.employer_name,
        job_title: req.job_title,
        industry: req.industry,
        years_of_experience: req.years_of_experience,
        city: req.city,
        state: req.state,
        monthly_expenses: req.monthly_expenses,
        existing_emi: req.existing_emi,
        dependents: req.dependents.unwrap_or(0),
        risk_appetite: req.risk_appetite,
        investment_horizon: req.investment_horizon,
        financial_knowledge: req.financial_knowledge,
    };

    let profile = create_financial_profile(&state.db, auth.user_id, params).await?;

    upsert_net_worth_snapshot(&state.db, auth.user_id, Decimal::ZERO, Decimal::ZERO, None).await?;

    let kafka = state.kafka.clone();
    let user_id = auth.user_id;
    tokio::spawn(async move {
        kafka
            .publish(
                "user.events",
                &user_id.to_string(),
                &ProfileCompletedEvent::new(user_id),
            )
            .await;
    });

    tracing::info!(
        user_id = %auth.user_id,
        event = "profile.created",
        "Financial profile created"
    );

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::success(FinancialProfileResponse::from(profile))),
    ))
}

pub async fn update_profile(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<UpdateFinancialProfileRequest>,
) -> Result<Json<ApiResponse<FinancialProfileResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if let Some(ref v) = req.income_type {
        validate_income_type(v)?;
    }
    if let Some(ref v) = req.risk_appetite {
        validate_risk_appetite(v)?;
    }
    if let Some(ref v) = req.investment_horizon {
        validate_investment_horizon(v)?;
    }
    if let Some(ref v) = req.financial_knowledge {
        validate_financial_knowledge(v)?;
    }

    if let Some(income) = req.monthly_income {
        if income <= Decimal::ZERO {
            return Err(AppError::Validation(
                "monthly_income must be greater than 0".to_string(),
            ));
        }
    }

    let params = UpdateFinancialProfileParams {
        monthly_income: req.monthly_income,
        income_type: req.income_type,
        employer_name: req.employer_name,
        job_title: req.job_title,
        industry: req.industry,
        years_of_experience: req.years_of_experience,
        city: req.city,
        state: req.state,
        monthly_expenses: req.monthly_expenses,
        existing_emi: req.existing_emi,
        dependents: req.dependents,
        risk_appetite: req.risk_appetite,
        investment_horizon: req.investment_horizon,
        financial_knowledge: req.financial_knowledge,
    };

    let profile = update_financial_profile(&state.db, auth.user_id, params).await?;

    let kafka = state.kafka.clone();
    let user_id = auth.user_id;
    tokio::spawn(async move {
        kafka
            .publish(
                "user.events",
                &user_id.to_string(),
                &ProfileUpdatedEvent::new(user_id),
            )
            .await;
    });

    tracing::info!(
        user_id = %auth.user_id,
        event = "profile.updated",
        "Financial profile updated"
    );

    Ok(Json(ApiResponse::success(FinancialProfileResponse::from(
        profile,
    ))))
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_income_type_accepts_valid() {
        assert!(validate_income_type("salaried").is_ok());
        assert!(validate_income_type("self_employed").is_ok());
        assert!(validate_income_type("business").is_ok());
        assert!(validate_income_type("freelance").is_ok());
    }

    #[test]
    fn validate_income_type_rejects_invalid() {
        assert!(validate_income_type("employed").is_err());
        assert!(validate_income_type("").is_err());
        assert!(validate_income_type("SALARIED").is_err());
    }

    #[test]
    fn validate_risk_appetite_accepts_valid() {
        assert!(validate_risk_appetite("conservative").is_ok());
        assert!(validate_risk_appetite("moderate").is_ok());
        assert!(validate_risk_appetite("aggressive").is_ok());
    }

    #[test]
    fn validate_risk_appetite_rejects_invalid() {
        assert!(validate_risk_appetite("low").is_err());
        assert!(validate_risk_appetite("high").is_err());
    }

    #[test]
    fn validate_investment_horizon_accepts_valid() {
        assert!(validate_investment_horizon("short").is_ok());
        assert!(validate_investment_horizon("medium").is_ok());
        assert!(validate_investment_horizon("long").is_ok());
    }

    #[test]
    fn validate_financial_knowledge_accepts_valid() {
        assert!(validate_financial_knowledge("beginner").is_ok());
        assert!(validate_financial_knowledge("intermediate").is_ok());
        assert!(validate_financial_knowledge("advanced").is_ok());
    }

    #[test]
    fn validate_financial_knowledge_rejects_invalid() {
        assert!(validate_financial_knowledge("expert").is_err());
        assert!(validate_financial_knowledge("none").is_err());
    }

    #[test]
    fn create_request_validator_rejects_negative_experience() {
        let req = CreateFinancialProfileRequest {
            monthly_income: Decimal::from(50000),
            income_type: "salaried".to_string(),
            employer_name: None,
            job_title: None,
            industry: None,
            years_of_experience: Some(-1),
            city: None,
            state: None,
            monthly_expenses: None,
            existing_emi: None,
            dependents: None,
            risk_appetite: "moderate".to_string(),
            investment_horizon: None,
            financial_knowledge: None,
        };
        assert!(req.validate().is_err());
    }
}
