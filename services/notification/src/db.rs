use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::errors::AppError;

// ── Row types ─────────────────────────────────────────────────────────────────

#[derive(Debug, sqlx::FromRow, Serialize)]
pub struct DbNotification {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub body: String,
    #[sqlx(rename = "type")]
    pub notification_type: String,
    pub is_read: bool,
    pub metadata: Option<serde_json::Value>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, sqlx::FromRow)]
pub struct DbPreferences {
    pub goal_milestones: bool,
    pub logins: bool,
    pub payments: bool,
    pub recommendations: bool,
    pub market_alerts: bool,
}

#[derive(Debug, sqlx::FromRow)]
pub struct DbPushToken {
    pub token: String,
    pub platform: String,
}

#[derive(Debug, sqlx::FromRow)]
pub struct DbUserContact {
    pub email: Option<String>,
    pub phone: Option<String>,
}

// ── Queries ───────────────────────────────────────────────────────────────────

pub async fn create_notification(
    pool: &PgPool,
    user_id: Uuid,
    title: &str,
    body: &str,
    notification_type: &str,
    metadata: Option<serde_json::Value>,
) -> Result<DbNotification, AppError> {
    sqlx::query_as::<_, DbNotification>(
        r#"
        INSERT INTO notifications (user_id, title, body, type, metadata)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, user_id, title, body, type, is_read, metadata, created_at
        "#,
    )
    .bind(user_id)
    .bind(title)
    .bind(body)
    .bind(notification_type)
    .bind(metadata)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_notifications(
    pool: &PgPool,
    user_id: Uuid,
    limit: i64,
    offset: i64,
) -> Result<Vec<DbNotification>, AppError> {
    sqlx::query_as::<_, DbNotification>(
        r#"
        SELECT id, user_id, title, body, type, is_read, metadata, created_at
        FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
        "#,
    )
    .bind(user_id)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn mark_notification_read(
    pool: &PgPool,
    notification_id: Uuid,
    user_id: Uuid,
) -> Result<bool, AppError> {
    let rows = sqlx::query(
        "UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2",
    )
    .bind(notification_id)
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(rows.rows_affected() > 0)
}

pub async fn mark_all_read(pool: &PgPool, user_id: Uuid) -> Result<u64, AppError> {
    let rows = sqlx::query(
        "UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(rows.rows_affected())
}

pub async fn get_preferences(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Option<DbPreferences>, AppError> {
    sqlx::query_as::<_, DbPreferences>(
        r#"
        SELECT goal_milestones, logins, payments, recommendations, market_alerts
        FROM notification_preferences
        WHERE user_id = $1
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn upsert_preferences(
    pool: &PgPool,
    user_id: Uuid,
    goal_milestones: bool,
    logins: bool,
    payments: bool,
    recommendations: bool,
    market_alerts: bool,
) -> Result<(), AppError> {
    sqlx::query(
        r#"
        INSERT INTO notification_preferences
            (user_id, goal_milestones, logins, payments, recommendations, market_alerts)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (user_id) DO UPDATE SET
            goal_milestones = EXCLUDED.goal_milestones,
            logins          = EXCLUDED.logins,
            payments        = EXCLUDED.payments,
            recommendations = EXCLUDED.recommendations,
            market_alerts   = EXCLUDED.market_alerts,
            updated_at      = NOW()
        "#,
    )
    .bind(user_id)
    .bind(goal_milestones)
    .bind(logins)
    .bind(payments)
    .bind(recommendations)
    .bind(market_alerts)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(())
}

pub async fn get_active_push_tokens(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<DbPushToken>, AppError> {
    sqlx::query_as::<_, DbPushToken>(
        "SELECT token, platform FROM user_push_tokens WHERE user_id = $1 AND is_active = TRUE",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_user_contact(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Option<DbUserContact>, AppError> {
    sqlx::query_as::<_, DbUserContact>(
        "SELECT email, phone FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn register_push_token(
    pool: &PgPool,
    user_id: Uuid,
    token: &str,
    platform: &str,
) -> Result<(), AppError> {
    sqlx::query(
        r#"
        INSERT INTO user_push_tokens (user_id, token, platform)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, token) DO UPDATE SET is_active = TRUE
        "#,
    )
    .bind(user_id)
    .bind(token)
    .bind(platform)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(())
}

pub async fn revoke_push_token(
    pool: &PgPool,
    user_id: Uuid,
    token: &str,
) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE user_push_tokens SET is_active = FALSE WHERE user_id = $1 AND token = $2",
    )
    .bind(user_id)
    .bind(token)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(())
}
