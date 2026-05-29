use axum::{
    extract::{Path, State},
    Json,
};
use chrono::{DateTime, Utc};
use serde::Serialize;
use std::sync::Arc;
use uuid::Uuid;

use crate::{
    api::{ApiResponse, MessageResponse},
    db::{self, UserSession},
    errors::AppError,
    services::jwt::extract_user_id_from_bearer,
    AppState,
};

#[derive(Debug, Serialize)]
pub struct SessionView {
    pub id: Uuid,
    pub device_id: Option<String>,
    pub device_type: Option<String>,
    pub is_active: bool,
    pub expires_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

impl From<UserSession> for SessionView {
    fn from(s: UserSession) -> Self {
        Self {
            id: s.id,
            device_id: s.device_id,
            device_type: s.device_type,
            is_active: s.is_active,
            expires_at: s.expires_at,
            created_at: s.created_at,
        }
    }
}

fn extract_user_from_header(
    state: &AppState,
    authorization: Option<&str>,
) -> Result<Uuid, AppError> {
    let header = authorization.ok_or(AppError::Unauthorized)?;
    extract_user_id_from_bearer(header, &state.config.jwt_secret)
}

/// GET /auth/sessions — list all active sessions for the authenticated user.
pub async fn list_sessions(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
) -> Result<Json<ApiResponse<Vec<SessionView>>>, AppError> {
    let auth = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());

    let user_id = extract_user_from_header(&state, auth)?;
    let sessions = db::get_active_sessions(&state.db, user_id).await?;
    let views: Vec<SessionView> = sessions.into_iter().map(SessionView::from).collect();

    Ok(Json(ApiResponse::success(views)))
}

/// DELETE /auth/sessions/:id — revoke a specific session (ownership enforced).
pub async fn revoke_session(
    State(state): State<Arc<AppState>>,
    headers: axum::http::HeaderMap,
    Path(session_id): Path<Uuid>,
) -> Result<Json<ApiResponse<MessageResponse>>, AppError> {
    let auth = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());

    let user_id = extract_user_from_header(&state, auth)?;

    // Ownership check: fetch session ensuring user_id matches
    db::get_session_by_id(&state.db, session_id, user_id).await?;
    db::invalidate_session(&state.db, session_id).await?;

    tracing::info!(
        user_id = %user_id,
        session_id = %session_id,
        event = "session.revoked",
        "Session revoked"
    );

    Ok(Json(ApiResponse::success(MessageResponse {
        message: "Session revoked".to_string(),
    })))
}
