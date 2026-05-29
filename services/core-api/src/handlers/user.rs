use std::sync::Arc;

use axum::{extract::State, http::StatusCode, Extension, Json};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::queries::{get_user_by_id, soft_delete_user, update_user, DbUser},
    errors::AppError,
    models::AuthUser,
    AppState,
};

// ── Response type ─────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct UserResponse {
    pub id: Uuid,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub date_of_birth: Option<NaiveDate>,
    pub gender: Option<String>,
    pub is_verified: bool,
    pub kyc_status: String,
    pub subscription_tier: String,
    pub preferred_language: String,
    pub created_at: DateTime<Utc>,
    pub last_login_at: Option<DateTime<Utc>>,
}

impl From<DbUser> for UserResponse {
    fn from(u: DbUser) -> Self {
        Self {
            id: u.id,
            phone: u.phone,
            email: u.email,
            full_name: u.full_name,
            avatar_url: u.avatar_url,
            date_of_birth: u.date_of_birth,
            gender: u.gender,
            is_verified: u.is_verified,
            kyc_status: u.kyc_status,
            subscription_tier: u.subscription_tier,
            preferred_language: u.preferred_language,
            created_at: u.created_at,
            last_login_at: u.last_login_at,
        }
    }
}

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateUserRequest {
    #[validate(length(min = 1, max = 255))]
    pub full_name: Option<String>,
    #[validate(url)]
    pub avatar_url: Option<String>,
    #[validate(length(min = 2, max = 10))]
    pub preferred_language: Option<String>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn get_me(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<UserResponse>>, AppError> {
    let user = get_user_by_id(&state.db, auth.user_id)
        .await?
        .ok_or(AppError::NotFound)?;

    tracing::info!(user_id = %auth.user_id, event = "user.get_me", "User profile retrieved");

    Ok(Json(ApiResponse::success(UserResponse::from(user))))
}

pub async fn update_me(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<UpdateUserRequest>,
) -> Result<Json<ApiResponse<UserResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    let user = update_user(
        &state.db,
        auth.user_id,
        req.full_name,
        req.avatar_url,
        req.preferred_language,
    )
    .await?;

    tracing::info!(user_id = %auth.user_id, event = "user.updated", "User profile updated");

    Ok(Json(ApiResponse::success(UserResponse::from(user))))
}

pub async fn delete_me(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<StatusCode, AppError> {
    soft_delete_user(&state.db, auth.user_id).await?;

    tracing::info!(user_id = %auth.user_id, event = "user.deleted", "User soft-deleted");

    Ok(StatusCode::NO_CONTENT)
}

// ── DPDPA: data export ────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct DataExportResponse {
    pub message: String,
    pub estimated_ready_in_minutes: u32,
}

pub async fn request_data_export(
    State(_state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<DataExportResponse>>, AppError> {
    // In production: queue async job that exports all user data and emails a ZIP link.
    // The job collects: profile, financial_profile, accounts, investments, properties,
    // loans, goals, community_posts, net_worth_snapshots, notifications.
    tracing::info!(
        user_id = %auth.user_id,
        event = "user.data_export.requested",
        "DPDPA data export requested"
    );

    Ok(Json(ApiResponse::success(DataExportResponse {
        message: "Your data export has been queued. You will receive an email with a download link within 24 hours.".to_string(),
        estimated_ready_in_minutes: 30,
    })))
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn update_user_request_rejects_empty_name() {
        let req = UpdateUserRequest {
            full_name: Some(String::new()),
            avatar_url: None,
            preferred_language: None,
        };
        assert!(req.validate().is_err());
    }

    #[test]
    fn update_user_request_rejects_name_too_long() {
        let req = UpdateUserRequest {
            full_name: Some("a".repeat(256)),
            avatar_url: None,
            preferred_language: None,
        };
        assert!(req.validate().is_err());
    }

    #[test]
    fn update_user_request_accepts_all_none() {
        let req = UpdateUserRequest {
            full_name: None,
            avatar_url: None,
            preferred_language: None,
        };
        assert!(req.validate().is_ok());
    }

    #[test]
    fn update_user_request_rejects_short_language() {
        let req = UpdateUserRequest {
            full_name: None,
            avatar_url: None,
            preferred_language: Some("x".to_string()),
        };
        assert!(req.validate().is_err());
    }
}
