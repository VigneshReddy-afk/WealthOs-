use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    Extension, Json,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{api::ApiResponse, db::queries, errors::AppError, models::AuthUser, AppState};

// ── Query / request types ─────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct ListQuery {
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdatePrefsRequest {
    pub goal_milestones: Option<bool>,
    pub logins: Option<bool>,
    pub payments: Option<bool>,
    pub recommendations: Option<bool>,
    pub market_alerts: Option<bool>,
}

// ── Response types ────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct NotificationResponse {
    pub id: Uuid,
    pub title: String,
    pub body: String,
    pub notification_type: String,
    pub is_read: bool,
    pub metadata: Option<serde_json::Value>,
    pub created_at: String,
}

impl From<queries::DbNotification> for NotificationResponse {
    fn from(n: queries::DbNotification) -> Self {
        Self {
            id: n.id,
            title: n.title,
            body: n.body,
            notification_type: n.notification_type,
            is_read: n.is_read,
            metadata: n.metadata,
            created_at: n.created_at.to_rfc3339(),
        }
    }
}

#[derive(Serialize)]
pub struct PrefsResponse {
    pub goal_milestones: bool,
    pub logins: bool,
    pub payments: bool,
    pub recommendations: bool,
    pub market_alerts: bool,
}

impl From<queries::DbNotificationPrefs> for PrefsResponse {
    fn from(p: queries::DbNotificationPrefs) -> Self {
        Self {
            goal_milestones: p.goal_milestones,
            logins: p.logins,
            payments: p.payments,
            recommendations: p.recommendations,
            market_alerts: p.market_alerts,
        }
    }
}

#[derive(Serialize)]
pub struct MarkReadResponse {
    pub updated: u64,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

/// GET /v1/notifications?limit=&offset=
pub async fn list_notifications(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Query(params): Query<ListQuery>,
) -> Result<Json<ApiResponse<Vec<NotificationResponse>>>, AppError> {
    let limit = params.limit.unwrap_or(20).clamp(1, 100);
    let offset = params.offset.unwrap_or(0).max(0);

    let notifications = queries::get_notifications(&state.db, user.user_id, limit, offset).await?;
    let resp: Vec<NotificationResponse> =
        notifications.into_iter().map(NotificationResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

/// PATCH /v1/notifications/:id/read
pub async fn mark_read(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<Json<ApiResponse<MarkReadResponse>>, AppError> {
    let found = queries::mark_notification_read(&state.db, id, user.user_id).await?;
    if !found {
        return Err(AppError::NotFound);
    }
    Ok(Json(ApiResponse::success(MarkReadResponse { updated: 1 })))
}

/// POST /v1/notifications/mark-all-read
pub async fn mark_all_read(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
) -> Result<Json<ApiResponse<MarkReadResponse>>, AppError> {
    let updated = queries::mark_all_notifications_read(&state.db, user.user_id).await?;
    Ok(Json(ApiResponse::success(MarkReadResponse { updated })))
}

/// GET /v1/notifications/preferences
pub async fn get_preferences(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
) -> Result<Json<ApiResponse<PrefsResponse>>, AppError> {
    let prefs = queries::get_notification_prefs(&state.db, user.user_id).await?;
    let resp = prefs.map(PrefsResponse::from).unwrap_or(PrefsResponse {
        goal_milestones: true,
        logins: true,
        payments: true,
        recommendations: true,
        market_alerts: false,
    });
    Ok(Json(ApiResponse::success(resp)))
}

/// PATCH /v1/notifications/preferences
pub async fn update_preferences(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Json(req): Json<UpdatePrefsRequest>,
) -> Result<Json<ApiResponse<PrefsResponse>>, AppError> {
    // Fetch existing prefs (or defaults) to merge partial update
    let existing = queries::get_notification_prefs(&state.db, user.user_id).await?;
    let defaults = existing.map(PrefsResponse::from).unwrap_or(PrefsResponse {
        goal_milestones: true,
        logins: true,
        payments: true,
        recommendations: true,
        market_alerts: false,
    });

    let goal_milestones = req.goal_milestones.unwrap_or(defaults.goal_milestones);
    let logins = req.logins.unwrap_or(defaults.logins);
    let payments = req.payments.unwrap_or(defaults.payments);
    let recommendations = req.recommendations.unwrap_or(defaults.recommendations);
    let market_alerts = req.market_alerts.unwrap_or(defaults.market_alerts);

    let saved = queries::upsert_notification_prefs(
        &state.db,
        user.user_id,
        goal_milestones,
        logins,
        payments,
        recommendations,
        market_alerts,
    )
    .await?;

    Ok(Json(ApiResponse::success(PrefsResponse::from(saved))))
}
