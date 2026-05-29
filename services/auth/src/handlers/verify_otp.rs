use axum::{extract::State, Json};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::{self, CreateSessionParams},
    errors::AppError,
    services::{
        jwt::generate_access_token,
        otp::{is_phone, verify_otp_hash},
    },
    AppState,
};

#[derive(Debug, Deserialize, Validate)]
pub struct VerifyOtpRequest {
    #[validate(length(min = 5, max = 255))]
    pub identifier: String,
    #[validate(length(equal = 6, message = "OTP must be exactly 6 digits"))]
    pub otp: String,
    pub device_id: String,
    pub device_type: String,
    pub purpose: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: u64,
    pub user: UserProfile,
    pub is_new_user: bool,
}

#[derive(Debug, Serialize)]
pub struct UserProfile {
    pub id: Uuid,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub full_name: String,
    pub subscription_tier: String,
    pub preferred_language: String,
    pub is_verified: bool,
}

#[derive(Deserialize)]
struct TwilioVerificationCheck {
    status: String,
}

pub async fn verify_otp(
    State(state): State<Arc<AppState>>,
    Json(req): Json<VerifyOtpRequest>,
) -> Result<Json<ApiResponse<AuthResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    validate_device_type(&req.device_type)?;

    // Rate limit: 5 attempts per 10 minutes per identifier
    state.rate_limiter.check_otp_verify_limit(&req.identifier).await?;

    let phone_login = is_phone(&req.identifier);

    let purpose = req.purpose.as_deref().unwrap_or("login");

    if phone_login {
        verify_via_twilio(&state, &req.identifier, &req.otp).await?;
    } else {
        verify_via_db(&state, &req.identifier, &req.otp, purpose).await?;
    }

    let (user, is_new_user) =
        db::get_or_create_user(&state.db, &req.identifier, phone_login).await?;

    if let Err(e) = db::ensure_free_subscription(&state.db, user.id).await {
        tracing::warn!(error = %e, user_id = %user.id, "Failed to ensure free subscription");
    }

    let access_token = generate_access_token(
        user.id,
        &user.subscription_tier,
        &state.config.jwt_secret,
        state.config.jwt_expiry_secs,
    )?;

    let refresh_token = generate_refresh_token();
    let refresh_token_hash = hash_refresh_token(&refresh_token);
    let expires_at = Utc::now() + Duration::days(state.config.refresh_token_expiry_days);

    db::create_session(
        &state.db,
        CreateSessionParams {
            user_id: user.id,
            refresh_token_hash: &refresh_token_hash,
            device_id: Some(req.device_id.as_str()),
            device_type: Some(req.device_type.as_str()),
            ip_address: None,
            user_agent: None,
            expires_at,
        },
    )
    .await?;

    tracing::info!(
        user_id = %user.id,
        is_new_user = is_new_user,
        event = "user.login",
        "User authenticated via OTP"
    );

    Ok(Json(ApiResponse::success(AuthResponse {
        access_token,
        refresh_token,
        expires_in: state.config.jwt_expiry_secs,
        user: UserProfile {
            id: user.id,
            phone: user.phone,
            email: user.email,
            full_name: user.full_name,
            subscription_tier: user.subscription_tier,
            preferred_language: user.preferred_language,
            is_verified: user.is_verified,
        },
        is_new_user,
    })))
}

async fn verify_via_twilio(
    state: &AppState,
    identifier: &str,
    code: &str,
) -> Result<(), AppError> {
    let phone = normalize_e164(identifier);
    let url = format!(
        "https://verify.twilio.com/v2/Services/{}/VerificationCheck",
        state.config.twilio_verify_service_sid
    );

    let resp = state
        .http_client
        .post(&url)
        .basic_auth(
            &state.config.twilio_account_sid,
            Some(&state.config.twilio_auth_token),
        )
        .form(&[("To", phone.as_str()), ("Code", code)])
        .send()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Twilio request error: {}", e)))?;

    if !resp.status().is_success() {
        return Err(AppError::InvalidOtp);
    }

    let check: TwilioVerificationCheck = resp
        .json()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Twilio response parse error: {}", e)))?;

    if check.status != "approved" {
        return Err(AppError::InvalidOtp);
    }

    Ok(())
}

async fn verify_via_db(state: &AppState, identifier: &str, otp: &str, purpose: &str) -> Result<(), AppError> {
    let otp_record = db::get_valid_otp(&state.db, identifier, purpose)
        .await?
        .ok_or(AppError::InvalidOtp)?;

    if otp_record.expires_at < Utc::now() {
        return Err(AppError::OtpExpired);
    }

    if otp_record.attempts >= 3 {
        return Err(AppError::TooManyAttempts);
    }

    if !verify_otp_hash(otp, &otp_record.otp_hash) {
        db::increment_otp_attempts(&state.db, otp_record.id).await?;
        return Err(AppError::InvalidOtp);
    }

    db::mark_otp_used(&state.db, otp_record.id).await?;
    Ok(())
}

fn normalize_e164(identifier: &str) -> String {
    if identifier.starts_with('+') {
        identifier.to_string()
    } else {
        format!("+91{}", identifier)
    }
}

fn validate_device_type(device_type: &str) -> Result<(), AppError> {
    match device_type {
        "ios" | "android" | "web" => Ok(()),
        _ => Err(AppError::Validation(
            "device_type must be one of: ios, android, web".to_string(),
        )),
    }
}

/// Generates a cryptographically random opaque refresh token (64 hex chars = 256 bits).
pub fn generate_refresh_token() -> String {
    use rand::Rng;
    let bytes: [u8; 32] = rand::thread_rng().gen();
    hex::encode(bytes)
}

/// SHA-256 hash of the refresh token for safe DB storage.
pub fn hash_refresh_token(token: &str) -> String {
    use sha2::{Digest, Sha256};
    hex::encode(Sha256::digest(token.as_bytes()))
}
