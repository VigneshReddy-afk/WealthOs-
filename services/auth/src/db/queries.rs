// DB queries for the auth service.
// Uses sqlx dynamic queries (non-macro) so the service builds without a live DB.
// Run `cargo sqlx prepare` with DATABASE_URL set to enable compile-time verification.

use chrono::{DateTime, Duration, Utc};
use sqlx::PgPool;
use uuid::Uuid;

use crate::errors::AppError;

// ── Models ────────────────────────────────────────────────────────────────────

#[allow(dead_code)]
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct User {
    pub id: Uuid,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub is_verified: bool,
    pub is_active: bool,
    pub kyc_status: String,
    pub subscription_tier: String,
    pub preferred_language: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub last_login_at: Option<DateTime<Utc>>,
}

#[allow(dead_code)]
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct OtpToken {
    pub id: Uuid,
    pub identifier: String,
    pub otp_hash: String,
    pub purpose: String,
    pub attempts: i32,
    pub expires_at: DateTime<Utc>,
    pub used_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[allow(dead_code)]
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct UserSession {
    pub id: Uuid,
    pub user_id: Uuid,
    pub refresh_token: String,
    pub device_id: Option<String>,
    pub device_type: Option<String>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub is_active: bool,
    pub expires_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

// ── User queries ──────────────────────────────────────────────────────────────

pub async fn get_user_by_id(pool: &PgPool, user_id: Uuid) -> Result<User, AppError> {
    sqlx::query_as::<_, User>(
        "SELECT id, phone, email, full_name, avatar_url, is_verified, is_active,
                kyc_status, subscription_tier, preferred_language,
                created_at, updated_at, last_login_at
         FROM users WHERE id = $1 AND is_active = true",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

/// Gets an existing user by phone or email, or creates a new one.
/// Returns (User, is_new_user).
pub async fn get_or_create_user(
    pool: &PgPool,
    identifier: &str,
    is_phone: bool,
) -> Result<(User, bool), AppError> {
    let existing = if is_phone {
        sqlx::query_as::<_, User>(
            "SELECT id, phone, email, full_name, avatar_url, is_verified, is_active,
                    kyc_status, subscription_tier, preferred_language,
                    created_at, updated_at, last_login_at
             FROM users WHERE phone = $1 AND is_active = true",
        )
        .bind(identifier)
        .fetch_optional(pool)
        .await
        .map_err(AppError::Database)?
    } else {
        sqlx::query_as::<_, User>(
            "SELECT id, phone, email, full_name, avatar_url, is_verified, is_active,
                    kyc_status, subscription_tier, preferred_language,
                    created_at, updated_at, last_login_at
             FROM users WHERE email = $1 AND is_active = true",
        )
        .bind(identifier)
        .fetch_optional(pool)
        .await
        .map_err(AppError::Database)?
    };

    if let Some(user) = existing {
        // Update last_login_at
        sqlx::query("UPDATE users SET last_login_at = NOW() WHERE id = $1")
            .bind(user.id)
            .execute(pool)
            .await
            .map_err(AppError::Database)?;
        return Ok((user, false));
    }

    // New user: create with placeholder name — updated during onboarding
    let full_name = if is_phone {
        format!("User {}", &identifier[identifier.len().saturating_sub(4)..])
    } else {
        identifier.split('@').next().unwrap_or("User").to_string()
    };

    let user = if is_phone {
        sqlx::query_as::<_, User>(
            "INSERT INTO users (phone, full_name, subscription_tier, is_verified, last_login_at)
             VALUES ($1, $2, 'free', false, NOW())
             RETURNING id, phone, email, full_name, avatar_url, is_verified, is_active,
                       kyc_status, subscription_tier, preferred_language,
                       created_at, updated_at, last_login_at",
        )
        .bind(identifier)
        .bind(&full_name)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?
    } else {
        sqlx::query_as::<_, User>(
            "INSERT INTO users (email, full_name, subscription_tier, is_verified, last_login_at)
             VALUES ($1, $2, 'free', false, NOW())
             RETURNING id, phone, email, full_name, avatar_url, is_verified, is_active,
                       kyc_status, subscription_tier, preferred_language,
                       created_at, updated_at, last_login_at",
        )
        .bind(identifier)
        .bind(&full_name)
        .fetch_one(pool)
        .await
        .map_err(AppError::Database)?
    };

    Ok((user, true))
}

/// Gets or creates a user identified by Google email + OAuth provider.
pub async fn get_or_create_user_by_google(
    pool: &PgPool,
    email: &str,
    name: &str,
    google_uid: &str,
) -> Result<(User, bool), AppError> {
    let existing = sqlx::query_as::<_, User>(
        "SELECT u.id, u.phone, u.email, u.full_name, u.avatar_url, u.is_verified, u.is_active,
                u.kyc_status, u.subscription_tier, u.preferred_language,
                u.created_at, u.updated_at, u.last_login_at
         FROM users u
         JOIN oauth_providers op ON op.user_id = u.id
         WHERE op.provider = 'google' AND op.provider_uid = $1 AND u.is_active = true",
    )
    .bind(google_uid)
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?;

    if let Some(user) = existing {
        sqlx::query("UPDATE users SET last_login_at = NOW() WHERE id = $1")
            .bind(user.id)
            .execute(pool)
            .await
            .map_err(AppError::Database)?;
        return Ok((user, false));
    }

    // Create user and oauth_providers row in a transaction
    let mut tx = pool.begin().await.map_err(AppError::Database)?;

    let user = sqlx::query_as::<_, User>(
        "INSERT INTO users (email, full_name, subscription_tier, is_verified, last_login_at)
         VALUES ($1, $2, 'free', true, NOW())
         ON CONFLICT (email) DO UPDATE SET last_login_at = NOW()
         RETURNING id, phone, email, full_name, avatar_url, is_verified, is_active,
                   kyc_status, subscription_tier, preferred_language,
                   created_at, updated_at, last_login_at",
    )
    .bind(email)
    .bind(name)
    .fetch_one(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    let is_new = user.created_at > (Utc::now() - Duration::seconds(5));

    sqlx::query(
        "INSERT INTO oauth_providers (user_id, provider, provider_uid)
         VALUES ($1, 'google', $2)
         ON CONFLICT (provider, provider_uid) DO NOTHING",
    )
    .bind(user.id)
    .bind(google_uid)
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    tx.commit().await.map_err(AppError::Database)?;

    Ok((user, is_new))
}

// ── OTP queries ───────────────────────────────────────────────────────────────

pub async fn store_otp(
    pool: &PgPool,
    identifier: &str,
    otp_hash: &str,
    purpose: &str,
    expires_at: DateTime<Utc>,
) -> Result<(), AppError> {
    // Invalidate old unused OTPs for this identifier + purpose
    sqlx::query(
        "UPDATE otp_tokens SET used_at = NOW()
         WHERE identifier = $1 AND purpose = $2 AND used_at IS NULL",
    )
    .bind(identifier)
    .bind(purpose)
    .execute(pool)
    .await
    .map_err(AppError::Database)?;

    sqlx::query(
        "INSERT INTO otp_tokens (identifier, otp_hash, purpose, expires_at)
         VALUES ($1, $2, $3, $4)",
    )
    .bind(identifier)
    .bind(otp_hash)
    .bind(purpose)
    .bind(expires_at)
    .execute(pool)
    .await
    .map_err(AppError::Database)?;

    Ok(())
}

pub async fn get_valid_otp(
    pool: &PgPool,
    identifier: &str,
    purpose: &str,
) -> Result<Option<OtpToken>, AppError> {
    sqlx::query_as::<_, OtpToken>(
        "SELECT id, identifier, otp_hash, purpose, attempts, expires_at, used_at, created_at
         FROM otp_tokens
         WHERE identifier = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1",
    )
    .bind(identifier)
    .bind(purpose)
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)
}

pub async fn increment_otp_attempts(pool: &PgPool, otp_id: Uuid) -> Result<(), AppError> {
    sqlx::query("UPDATE otp_tokens SET attempts = attempts + 1 WHERE id = $1")
        .bind(otp_id)
        .execute(pool)
        .await
        .map_err(AppError::Database)?;
    Ok(())
}

pub async fn mark_otp_used(pool: &PgPool, otp_id: Uuid) -> Result<(), AppError> {
    sqlx::query("UPDATE otp_tokens SET used_at = NOW() WHERE id = $1")
        .bind(otp_id)
        .execute(pool)
        .await
        .map_err(AppError::Database)?;
    Ok(())
}

// ── Session queries ───────────────────────────────────────────────────────────

pub struct CreateSessionParams<'a> {
    pub user_id: Uuid,
    pub refresh_token_hash: &'a str,
    pub device_id: Option<&'a str>,
    pub device_type: Option<&'a str>,
    pub ip_address: Option<&'a str>,
    pub user_agent: Option<&'a str>,
    pub expires_at: DateTime<Utc>,
}

pub async fn create_session(
    pool: &PgPool,
    params: CreateSessionParams<'_>,
) -> Result<UserSession, AppError> {
    sqlx::query_as::<_, UserSession>(
        "INSERT INTO user_sessions
             (user_id, refresh_token, device_id, device_type, ip_address, user_agent, is_active, expires_at)
         VALUES ($1, $2, $3, $4, $5::inet, $6, true, $7)
         RETURNING id, user_id, refresh_token, device_id, device_type,
                   ip_address::text as ip_address, user_agent, is_active, expires_at, created_at",
    )
    .bind(params.user_id)
    .bind(params.refresh_token_hash)
    .bind(params.device_id)
    .bind(params.device_type)
    .bind(params.ip_address)
    .bind(params.user_agent)
    .bind(params.expires_at)
    .fetch_one(pool)
    .await
    .map_err(AppError::Database)
}

pub async fn get_session_by_refresh_token(
    pool: &PgPool,
    refresh_token_hash: &str,
) -> Result<Option<UserSession>, AppError> {
    sqlx::query_as::<_, UserSession>(
        "SELECT id, user_id, refresh_token, device_id, device_type,
                ip_address::text as ip_address, user_agent, is_active, expires_at, created_at
         FROM user_sessions
         WHERE refresh_token = $1 AND is_active = true AND expires_at > NOW()",
    )
    .bind(refresh_token_hash)
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)
}

pub async fn get_active_sessions(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<UserSession>, AppError> {
    sqlx::query_as::<_, UserSession>(
        "SELECT id, user_id, refresh_token, device_id, device_type,
                ip_address::text as ip_address, user_agent, is_active, expires_at, created_at
         FROM user_sessions
         WHERE user_id = $1 AND is_active = true AND expires_at > NOW()
         ORDER BY created_at DESC",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::Database)
}

/// Extends a session's expiry (sliding-window refresh token).
pub async fn extend_session(
    pool: &PgPool,
    session_id: Uuid,
    new_expires_at: DateTime<Utc>,
) -> Result<(), AppError> {
    sqlx::query("UPDATE user_sessions SET expires_at = $1 WHERE id = $2")
        .bind(new_expires_at)
        .bind(session_id)
        .execute(pool)
        .await
        .map_err(AppError::Database)?;
    Ok(())
}

pub async fn invalidate_session(pool: &PgPool, session_id: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE user_sessions SET is_active = false WHERE id = $1",
    )
    .bind(session_id)
    .execute(pool)
    .await
    .map_err(AppError::Database)?;
    Ok(())
}

pub async fn invalidate_session_by_token(
    pool: &PgPool,
    refresh_token_hash: &str,
) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE user_sessions SET is_active = false WHERE refresh_token = $1",
    )
    .bind(refresh_token_hash)
    .execute(pool)
    .await
    .map_err(AppError::Database)?;
    Ok(())
}

pub async fn invalidate_all_user_sessions(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE user_sessions SET is_active = false WHERE user_id = $1",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::Database)?;
    Ok(())
}

pub async fn get_session_by_id(
    pool: &PgPool,
    session_id: Uuid,
    user_id: Uuid,
) -> Result<UserSession, AppError> {
    sqlx::query_as::<_, UserSession>(
        "SELECT id, user_id, refresh_token, device_id, device_type,
                ip_address::text as ip_address, user_agent, is_active, expires_at, created_at
         FROM user_sessions
         WHERE id = $1 AND user_id = $2",
    )
    .bind(session_id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

// ── Subscriptions ─────────────────────────────────────────────────────────────

/// Ensures a new user has an active free subscription row.
/// Idempotent — safe to call on every login.
pub async fn ensure_free_subscription(pool: &PgPool, user_id: Uuid) -> Result<(), AppError> {
    let existing: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM user_subscriptions WHERE user_id = $1 AND status = 'active' LIMIT 1",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?;

    if existing.is_some() {
        return Ok(());
    }

    let free_plan_id: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM subscription_plans WHERE plan_name = 'free' AND is_active = TRUE LIMIT 1",
    )
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?;

    let plan_id = match free_plan_id {
        Some(id) => id,
        None => return Ok(()), // Plans not yet seeded — skip silently
    };

    sqlx::query(
        "INSERT INTO user_subscriptions (user_id, plan_id, status, started_at)
         VALUES ($1, $2, 'active', NOW())
         ON CONFLICT DO NOTHING",
    )
    .bind(user_id)
    .bind(plan_id)
    .execute(pool)
    .await
    .map_err(AppError::Database)?;

    Ok(())
}
