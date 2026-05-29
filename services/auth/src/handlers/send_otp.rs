use axum::{extract::State, Json};
use chrono::{Duration, Utc};
use serde::Deserialize;
use std::sync::Arc;
use validator::Validate;

use crate::{
    api::{ApiResponse, MessageResponse},
    db,
    errors::AppError,
    services::otp::{generate_otp, hash_otp, is_phone},
    AppState,
};

#[derive(Debug, Deserialize, Validate)]
pub struct SendOtpRequest {
    /// Phone (10+ digits) or email address
    #[validate(length(min = 5, max = 255, message = "Identifier too short or too long"))]
    pub identifier: String,
    /// Purpose: "login" | "register" | "reset_pin" | "verify"
    pub purpose: String,
}

pub async fn send_otp(
    State(state): State<Arc<AppState>>,
    Json(req): Json<SendOtpRequest>,
) -> Result<Json<ApiResponse<MessageResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    validate_purpose(&req.purpose)?;

    // Rate limit: 3 OTPs per 10 minutes per identifier
    state.rate_limiter.check_otp_send_limit(&req.identifier).await?;

    if is_phone(&req.identifier) {
        send_via_twilio_verify(&state, &req.identifier).await?;
    } else {
        let otp = generate_otp();
        let otp_hash = hash_otp(&otp)?;
        let expires_at = Utc::now() + Duration::minutes(10);

        db::store_otp(
            &state.db,
            &req.identifier,
            &otp_hash,
            &req.purpose,
            expires_at,
        )
        .await?;

        tracing::info!(
            purpose = %req.purpose,
            event = "otp.sent.email",
            "OTP dispatched via email stub"
        );
    }

    Ok(Json(ApiResponse::success(MessageResponse {
        message: "OTP sent successfully".to_string(),
    })))
}

async fn send_via_twilio_verify(state: &AppState, identifier: &str) -> Result<(), AppError> {
    let phone = normalize_e164(identifier);
    let url = format!(
        "https://verify.twilio.com/v2/Services/{}/Verifications",
        state.config.twilio_verify_service_sid
    );

    let resp = state
        .http_client
        .post(&url)
        .basic_auth(
            &state.config.twilio_account_sid,
            Some(&state.config.twilio_auth_token),
        )
        .form(&[("To", phone.as_str()), ("Channel", "sms")])
        .send()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Twilio request error: {}", e)))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        tracing::error!(http_status = %status, body = %body, event = "otp.twilio_error", "Twilio Verify send failed");
        return Err(AppError::Internal(anyhow::anyhow!(
            "SMS delivery failed ({}): {}",
            status, body
        )));
    }

    tracing::info!(event = "otp.sent.sms", "OTP dispatched via Twilio Verify");
    Ok(())
}

fn normalize_e164(identifier: &str) -> String {
    if identifier.starts_with('+') {
        identifier.to_string()
    } else {
        format!("+91{}", identifier)
    }
}

fn validate_purpose(purpose: &str) -> Result<(), AppError> {
    match purpose {
        "login" | "register" | "reset_pin" | "verify" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "Invalid purpose '{}'. Must be one of: login, register, reset_pin, verify",
            purpose
        ))),
    }
}
