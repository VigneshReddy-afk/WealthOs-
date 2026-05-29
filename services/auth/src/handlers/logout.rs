use axum::{extract::State, Json};
use serde::Deserialize;
use std::sync::Arc;

use crate::{
    api::{ApiResponse, MessageResponse},
    db,
    errors::AppError,
    handlers::verify_otp::hash_refresh_token,
    services::jwt::extract_user_id_from_bearer,
    AppState,
};

#[derive(Debug, Deserialize)]
pub struct LogoutRequest {
    pub refresh_token: String,
}

/// Invalidates the specific session identified by the provided refresh token.
pub async fn logout(
    State(state): State<Arc<AppState>>,
    Json(req): Json<LogoutRequest>,
) -> Result<Json<ApiResponse<MessageResponse>>, AppError> {
    let token_hash = hash_refresh_token(&req.refresh_token);
    db::invalidate_session_by_token(&state.db, &token_hash).await?;

    Ok(Json(ApiResponse::success(MessageResponse {
        message: "Logged out successfully".to_string(),
    })))
}

#[derive(Debug, Deserialize)]
pub struct LogoutAllRequest {
    /// Bearer token from Authorization header, forwarded by client
    pub authorization: String,
}

/// Invalidates all active sessions for the authenticated user.
pub async fn logout_all(
    State(state): State<Arc<AppState>>,
    Json(req): Json<LogoutAllRequest>,
) -> Result<Json<ApiResponse<MessageResponse>>, AppError> {
    let user_id =
        extract_user_id_from_bearer(&req.authorization, &state.config.jwt_secret)?;

    db::invalidate_all_user_sessions(&state.db, user_id).await?;

    tracing::info!(
        user_id = %user_id,
        event = "user.logout_all",
        "All sessions invalidated"
    );

    Ok(Json(ApiResponse::success(MessageResponse {
        message: "All sessions logged out".to_string(),
    })))
}
