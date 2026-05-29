use axum::{extract::State, Json};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::{
    api::ApiResponse,
    db::{self, CreateSessionParams},
    errors::AppError,
    handlers::verify_otp::{generate_refresh_token, hash_refresh_token, UserProfile},
    services::jwt::generate_access_token,
    AppState,
};

#[derive(Debug, Deserialize)]
pub struct GoogleAuthRequest {
    /// Authorization code from Google OAuth redirect (preferred)
    pub code: Option<String>,
    /// Redirect URI used in the OAuth request (required when code is provided)
    pub redirect_uri: Option<String>,
    /// Legacy: ID token from Google One Tap / mobile SDKs
    pub id_token: Option<String>,
    pub device_id: Option<String>,
    pub device_type: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: u64,
    pub user: UserProfile,
    pub is_new_user: bool,
}

#[derive(Debug, Deserialize)]
struct GoogleTokenInfo {
    sub: String,
    email: String,
    name: Option<String>,
    aud: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GoogleTokenResponse {
    id_token: Option<String>,
}

pub async fn google_oauth(
    State(state): State<Arc<AppState>>,
    Json(req): Json<GoogleAuthRequest>,
) -> Result<Json<ApiResponse<AuthResponse>>, AppError> {
    let device_type = req.device_type.as_deref().unwrap_or("web");
    validate_device_type(device_type)?;

    let google_user = if let (Some(code), Some(redirect_uri)) = (&req.code, &req.redirect_uri) {
        exchange_code_for_user(&state, code, redirect_uri).await?
    } else if let Some(id_token) = &req.id_token {
        verify_google_id_token(&state.http_client, id_token).await?
    } else {
        return Err(AppError::Validation(
            "Provide either 'code' + 'redirect_uri' or 'id_token'".to_string(),
        ));
    };

    // Verify the token was issued for our app
    if let Some(ref aud) = google_user.aud {
        if !state.config.google_client_id.is_empty() && aud != &state.config.google_client_id {
            return Err(AppError::Unauthorized);
        }
    }

    let name = google_user
        .name
        .as_deref()
        .unwrap_or_else(|| google_user.email.split('@').next().unwrap_or("User"));

    let (user, is_new_user) =
        db::get_or_create_user_by_google(&state.db, &google_user.email, name, &google_user.sub)
            .await?;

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
    let device_id = req.device_id.as_deref().unwrap_or("unknown");

    db::create_session(
        &state.db,
        CreateSessionParams {
            user_id: user.id,
            refresh_token_hash: &refresh_token_hash,
            device_id: Some(device_id),
            device_type: Some(device_type),
            ip_address: None,
            user_agent: None,
            expires_at,
        },
    )
    .await?;

    tracing::info!(
        user_id = %user.id,
        is_new_user = is_new_user,
        event = "user.login.google",
        "User authenticated via Google OAuth"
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

/// Exchange an authorization code for user info via Google's token endpoint.
async fn exchange_code_for_user(
    state: &AppState,
    code: &str,
    redirect_uri: &str,
) -> Result<GoogleTokenInfo, AppError> {
    if state.config.google_client_id.is_empty() || state.config.google_client_secret.is_empty() {
        return Err(AppError::Internal(anyhow::anyhow!(
            "Google OAuth not configured: missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET"
        )));
    }

    // Exchange code for tokens
    let token_resp = state
        .http_client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("code", code),
            ("client_id", &state.config.google_client_id),
            ("client_secret", &state.config.google_client_secret),
            ("redirect_uri", redirect_uri),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Google token exchange failed: {}", e)))?;

    if !token_resp.status().is_success() {
        let body = token_resp.text().await.unwrap_or_default();
        tracing::error!(body = %body, "Google token exchange error");
        return Err(AppError::Unauthorized);
    }

    let tokens: GoogleTokenResponse = token_resp
        .json()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Google token parse error: {}", e)))?;

    let id_token = tokens
        .id_token
        .ok_or_else(|| AppError::Internal(anyhow::anyhow!("Google response missing id_token")))?;

    verify_google_id_token(&state.http_client, &id_token).await
}

/// Verify a Google ID token using tokeninfo endpoint.
async fn verify_google_id_token(
    client: &reqwest::Client,
    id_token: &str,
) -> Result<GoogleTokenInfo, AppError> {
    let url = format!(
        "https://oauth2.googleapis.com/tokeninfo?id_token={}",
        id_token
    );

    let response = client
        .get(&url)
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Google token verify failed: {}", e)))?;

    if !response.status().is_success() {
        return Err(AppError::Unauthorized);
    }

    response
        .json::<GoogleTokenInfo>()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Google response parse error: {}", e)))
}

fn validate_device_type(device_type: &str) -> Result<(), AppError> {
    match device_type {
        "ios" | "android" | "web" => Ok(()),
        _ => Err(AppError::Validation(
            "device_type must be one of: ios, android, web".to_string(),
        )),
    }
}
