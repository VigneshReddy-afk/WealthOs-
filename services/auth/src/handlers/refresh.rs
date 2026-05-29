use axum::{extract::State, Json};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::{
    api::ApiResponse,
    db,
    errors::AppError,
    handlers::verify_otp::hash_refresh_token,
    services::jwt::generate_access_token,
    AppState,
};

#[derive(Debug, Deserialize)]
pub struct RefreshRequest {
    pub refresh_token: String,
}

#[derive(Debug, Serialize)]
pub struct RefreshResponse {
    pub access_token: String,
    pub expires_in: u64,
}

pub async fn refresh(
    State(state): State<Arc<AppState>>,
    Json(req): Json<RefreshRequest>,
) -> Result<Json<ApiResponse<RefreshResponse>>, AppError> {
    let token_hash = hash_refresh_token(&req.refresh_token);

    let session = db::get_session_by_refresh_token(&state.db, &token_hash)
        .await?
        .ok_or(AppError::Unauthorized)?;

    let user = db::get_user_by_id(&state.db, session.user_id).await?;

    // Extend session expiry (sliding window) so active users never get forced out.
    let new_expires_at = Utc::now() + Duration::days(state.config.refresh_token_expiry_days);
    db::extend_session(&state.db, session.id, new_expires_at).await?;

    let access_token = generate_access_token(
        user.id,
        &user.subscription_tier,
        &state.config.jwt_secret,
        state.config.jwt_expiry_secs,
    )?;

    tracing::info!(
        user_id = %user.id,
        event = "token.refreshed",
        "Access token refreshed"
    );

    Ok(Json(ApiResponse::success(RefreshResponse {
        access_token,
        expires_in: state.config.jwt_expiry_secs,
    })))
}
