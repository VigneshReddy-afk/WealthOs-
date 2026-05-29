use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Extension, Json,
};
use chrono::{Datelike, DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::queries::{
        add_contribution, create_goal, delete_goal, get_avg_monthly_contribution,
        get_contribution_history, get_goal, get_goals, get_risk_appetite, update_goal,
        CreateGoalParams, DbGoal, DbMonthlyContribution, UpdateGoalParams,
    },
    errors::AppError,
    events::GoalMilestoneEvent,
    models::AuthUser,
    services::goal_calculator::{calculate_monthly_required, check_milestone},
    AppState,
};

// ── Enum validators ───────────────────────────────────────────────────────────

fn validate_goal_type(v: &str) -> Result<(), AppError> {
    match v {
        "emergency_fund" | "home" | "retirement" | "education"
        | "marriage" | "travel" | "vehicle" | "other" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "goal_type must be one of: emergency_fund, home, retirement, education, \
             marriage, travel, vehicle, other; got '{v}'"
        ))),
    }
}

fn validate_goal_status(v: &str) -> Result<(), AppError> {
    match v {
        "active" | "achieved" | "paused" | "cancelled" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "status must be one of: active, achieved, paused, cancelled; got '{v}'"
        ))),
    }
}

fn validate_priority(v: i32) -> Result<(), AppError> {
    match v {
        1..=3 => Ok(()),
        _ => Err(AppError::Validation(
            "priority must be 1 (high), 2 (medium), or 3 (low)".to_string(),
        )),
    }
}

fn progress_percent(current: Decimal, target: Decimal) -> Decimal {
    if target == Decimal::ZERO {
        return Decimal::ZERO;
    }
    (current / target * Decimal::from(100)).min(Decimal::from(100))
}

fn compute_status(
    current: Decimal,
    target: Decimal,
    months_remaining: Option<i64>,
    monthly_required: Option<Decimal>,
    avg_monthly: Decimal,
) -> &'static str {
    if current >= target {
        return "achieved";
    }
    if let Some(m) = months_remaining {
        if m <= 0 {
            return "behind";
        }
    }
    match monthly_required {
        None => "on_track",
        Some(req) if req == Decimal::ZERO => "achieved",
        Some(req) => {
            if avg_monthly == Decimal::ZERO {
                "on_track"
            } else if avg_monthly >= req * Decimal::new(110, 2) {
                "ahead"
            } else if avg_monthly >= req * Decimal::new(90, 2) {
                "on_track"
            } else {
                "behind"
            }
        }
    }
}

// ── Response types ────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct GoalResponse {
    pub id: Uuid,
    pub goal_name: String,
    pub goal_type: Option<String>,
    pub target_amount: Decimal,
    pub current_amount: Decimal,
    pub progress_percent: Decimal,
    pub target_date: Option<NaiveDate>,
    pub priority: i32,
    pub status: String,
    pub monthly_required: Option<Decimal>,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<DbGoal> for GoalResponse {
    fn from(g: DbGoal) -> Self {
        let pct = progress_percent(g.current_amount, g.target_amount);
        Self {
            id: g.id,
            goal_name: g.goal_name,
            goal_type: g.goal_type,
            target_amount: g.target_amount,
            current_amount: g.current_amount,
            progress_percent: pct,
            target_date: g.target_date,
            priority: g.priority,
            status: g.status,
            monthly_required: g.monthly_required,
            notes: g.notes,
            created_at: g.created_at,
            updated_at: g.updated_at,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct GoalProgress {
    pub id: Uuid,
    pub goal_name: String,
    pub target_amount: Decimal,
    pub current_amount: Decimal,
    pub progress_percent: Decimal,
    pub amount_remaining: Decimal,
    pub months_remaining: Option<i64>,
    pub monthly_required: Option<Decimal>,
    pub status: String,
    pub contribution_history: Vec<MonthlyContributionResponse>,
}

#[derive(Debug, Serialize)]
pub struct MonthlyContributionResponse {
    pub month: String,
    pub amount: Decimal,
}

impl From<DbMonthlyContribution> for MonthlyContributionResponse {
    fn from(c: DbMonthlyContribution) -> Self {
        Self { month: c.month, amount: c.amount }
    }
}

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateGoalRequest {
    #[validate(length(min = 1, max = 255))]
    pub goal_name: String,
    pub goal_type: Option<String>,
    pub target_amount: Decimal,
    pub target_date: Option<NaiveDate>,
    pub priority: Option<i32>,
    #[validate(length(max = 1000))]
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateGoalRequest {
    #[validate(length(min = 1, max = 255))]
    pub goal_name: Option<String>,
    pub goal_type: Option<String>,
    pub target_amount: Option<Decimal>,
    pub target_date: Option<NaiveDate>,
    pub priority: Option<i32>,
    pub status: Option<String>,
    #[validate(length(max = 1000))]
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct ContributeRequest {
    pub amount: Decimal,
    pub contribution_date: Option<NaiveDate>,
    #[validate(length(max = 500))]
    pub notes: Option<String>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn list_goals(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<GoalResponse>>>, AppError> {
    let goals = get_goals(&state.db, auth.user_id).await?;
    let resp: Vec<_> = goals.into_iter().map(GoalResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

pub async fn get_goal_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<Json<ApiResponse<GoalResponse>>, AppError> {
    let goal = get_goal(&state.db, id, auth.user_id)
        .await?
        .ok_or(AppError::NotFound)?;
    Ok(Json(ApiResponse::success(GoalResponse::from(goal))))
}

pub async fn create_goal_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<CreateGoalRequest>,
) -> Result<(StatusCode, Json<ApiResponse<GoalResponse>>), AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if req.target_amount <= Decimal::ZERO {
        return Err(AppError::Validation(
            "target_amount must be greater than 0".to_string(),
        ));
    }
    if let Some(ref t) = req.goal_type {
        validate_goal_type(t)?;
    }
    let priority = req.priority.unwrap_or(2);
    validate_priority(priority)?;

    // Calculate monthly_required immediately on creation
    let monthly_required = if let Some(target_date) = req.target_date {
        let risk = get_risk_appetite(&state.db, auth.user_id).await?;
        calculate_monthly_required(
            req.target_amount,
            Decimal::ZERO,
            target_date,
            risk.as_deref(),
        )
    } else {
        None
    };

    let params = CreateGoalParams {
        goal_name: req.goal_name,
        goal_type: req.goal_type,
        target_amount: req.target_amount,
        target_date: req.target_date,
        priority,
        notes: req.notes,
        monthly_required,
    };

    let goal = create_goal(&state.db, auth.user_id, params).await?;

    tracing::info!(
        user_id = %auth.user_id,
        goal_id = %goal.id,
        event = "goal.created",
        "Goal created"
    );

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::success(GoalResponse::from(goal))),
    ))
}

pub async fn update_goal_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateGoalRequest>,
) -> Result<Json<ApiResponse<GoalResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if let Some(ref t) = req.goal_type {
        validate_goal_type(t)?;
    }
    if let Some(s) = req.status.as_deref() {
        validate_goal_status(s)?;
    }
    if let Some(p) = req.priority {
        validate_priority(p)?;
    }
    if let Some(a) = req.target_amount {
        if a <= Decimal::ZERO {
            return Err(AppError::Validation(
                "target_amount must be greater than 0".to_string(),
            ));
        }
    }

    // Recalculate monthly_required if target_amount or target_date changed
    let monthly_required = if req.target_amount.is_some() || req.target_date.is_some() {
        let existing = get_goal(&state.db, id, auth.user_id)
            .await?
            .ok_or(AppError::NotFound)?;
        let new_target = req.target_amount.unwrap_or(existing.target_amount);
        let new_date = req.target_date.or(existing.target_date);
        if let Some(date) = new_date {
            let risk = get_risk_appetite(&state.db, auth.user_id).await?;
            calculate_monthly_required(
                new_target,
                existing.current_amount,
                date,
                risk.as_deref(),
            )
        } else {
            None
        }
    } else {
        None // no change — COALESCE keeps existing value
    };

    let params = UpdateGoalParams {
        goal_name: req.goal_name,
        goal_type: req.goal_type,
        target_amount: req.target_amount,
        target_date: req.target_date,
        priority: req.priority,
        status: req.status,
        notes: req.notes,
        monthly_required,
    };

    let goal = update_goal(&state.db, id, auth.user_id, params).await?;

    tracing::info!(
        user_id = %auth.user_id,
        goal_id = %id,
        event = "goal.updated",
        "Goal updated"
    );

    Ok(Json(ApiResponse::success(GoalResponse::from(goal))))
}

pub async fn delete_goal_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    delete_goal(&state.db, id, auth.user_id).await?;
    tracing::info!(
        user_id = %auth.user_id,
        goal_id = %id,
        event = "goal.deleted",
        "Goal deleted"
    );
    Ok(StatusCode::NO_CONTENT)
}

pub async fn contribute(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
    Json(req): Json<ContributeRequest>,
) -> Result<Json<ApiResponse<GoalResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if req.amount <= Decimal::ZERO {
        return Err(AppError::Validation(
            "contribution amount must be greater than 0".to_string(),
        ));
    }

    // Capture before_pct for milestone detection
    let before = get_goal(&state.db, id, auth.user_id)
        .await?
        .ok_or(AppError::NotFound)?;
    let before_pct = progress_percent(before.current_amount, before.target_amount);

    let date = req.contribution_date.unwrap_or_else(|| Utc::now().date_naive());
    let after = add_contribution(&state.db, id, auth.user_id, req.amount, date, req.notes).await?;
    let after_pct = progress_percent(after.current_amount, after.target_amount);

    if let Some(milestone) = check_milestone(before_pct, after_pct) {
        let kafka = state.kafka.clone();
        let user_id = auth.user_id;
        let goal_id = id;
        let goal_name = after.goal_name.clone();
        tokio::spawn(async move {
            kafka
                .publish(
                    "goal.milestone",
                    &user_id.to_string(),
                    &GoalMilestoneEvent::new(user_id, goal_id, goal_name, milestone),
                )
                .await;
        });
        tracing::info!(
            user_id = %auth.user_id,
            goal_id = %id,
            milestone = milestone,
            event = "goal.milestone",
            "Goal milestone reached"
        );
    }

    tracing::info!(
        user_id = %auth.user_id,
        goal_id = %id,
        amount = %req.amount,
        event = "goal.contribution",
        "Contribution logged"
    );

    Ok(Json(ApiResponse::success(GoalResponse::from(after))))
}

pub async fn get_progress(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<Json<ApiResponse<GoalProgress>>, AppError> {
    let goal = get_goal(&state.db, id, auth.user_id)
        .await?
        .ok_or(AppError::NotFound)?;

    let risk = get_risk_appetite(&state.db, auth.user_id).await?;

    let months_remaining = goal.target_date.map(|d| {
        let today = Utc::now().date_naive();
        let years = d.year() as i64 - today.year() as i64;
        let months = d.month() as i64 - today.month() as i64;
        (years * 12 + months).max(0)
    });

    let monthly_required = goal.target_date.and_then(|d| {
        calculate_monthly_required(goal.target_amount, goal.current_amount, d, risk.as_deref())
    });

    let (history, avg_monthly) = tokio::try_join!(
        get_contribution_history(&state.db, id, auth.user_id),
        get_avg_monthly_contribution(&state.db, id, auth.user_id),
    )?;

    let pct = progress_percent(goal.current_amount, goal.target_amount);
    let amount_remaining = (goal.target_amount - goal.current_amount).max(Decimal::ZERO);
    let status = compute_status(
        goal.current_amount,
        goal.target_amount,
        months_remaining,
        monthly_required,
        avg_monthly,
    )
    .to_string();

    let contribution_history: Vec<_> = history
        .into_iter()
        .map(MonthlyContributionResponse::from)
        .collect();

    Ok(Json(ApiResponse::success(GoalProgress {
        id: goal.id,
        goal_name: goal.goal_name,
        target_amount: goal.target_amount,
        current_amount: goal.current_amount,
        progress_percent: pct,
        amount_remaining,
        months_remaining,
        monthly_required,
        status,
        contribution_history,
    })))
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_goal_type_accepts_all_valid() {
        for t in [
            "emergency_fund", "home", "retirement", "education",
            "marriage", "travel", "vehicle", "other",
        ] {
            assert!(validate_goal_type(t).is_ok(), "should accept {t}");
        }
    }

    #[test]
    fn validate_goal_type_rejects_invalid() {
        assert!(validate_goal_type("savings").is_err());
        assert!(validate_goal_type("").is_err());
    }

    #[test]
    fn validate_goal_status_accepts_valid() {
        for s in ["active", "achieved", "paused", "cancelled"] {
            assert!(validate_goal_status(s).is_ok());
        }
    }

    #[test]
    fn validate_priority_accepts_1_2_3() {
        assert!(validate_priority(1).is_ok());
        assert!(validate_priority(2).is_ok());
        assert!(validate_priority(3).is_ok());
    }

    #[test]
    fn validate_priority_rejects_invalid() {
        assert!(validate_priority(0).is_err());
        assert!(validate_priority(4).is_err());
    }

    #[test]
    fn progress_percent_normal() {
        let pct = progress_percent(Decimal::from(25_000u64), Decimal::from(100_000u64));
        assert_eq!(pct, Decimal::from(25));
    }

    #[test]
    fn progress_percent_exceeds_caps_at_100() {
        let pct = progress_percent(Decimal::from(120_000u64), Decimal::from(100_000u64));
        assert_eq!(pct, Decimal::from(100));
    }

    #[test]
    fn status_achieved_when_current_meets_target() {
        let status = compute_status(
            Decimal::from(100_000u64),
            Decimal::from(100_000u64),
            Some(12),
            Some(Decimal::from(5000)),
            Decimal::ZERO,
        );
        assert_eq!(status, "achieved");
    }

    #[test]
    fn status_behind_when_past_deadline() {
        let status = compute_status(
            Decimal::from(50_000u64),
            Decimal::from(100_000u64),
            Some(0),
            Some(Decimal::from(5000)),
            Decimal::from(3000),
        );
        assert_eq!(status, "behind");
    }

    #[test]
    fn status_on_track_when_no_contributions_yet() {
        let status = compute_status(
            Decimal::ZERO,
            Decimal::from(100_000u64),
            Some(24),
            Some(Decimal::from(5000)),
            Decimal::ZERO,
        );
        assert_eq!(status, "on_track");
    }

    #[test]
    fn status_ahead_when_contributions_exceed_required() {
        let status = compute_status(
            Decimal::from(20_000u64),
            Decimal::from(100_000u64),
            Some(20),
            Some(Decimal::from(4000)),
            Decimal::from(5000),
        );
        assert_eq!(status, "ahead");
    }
}
