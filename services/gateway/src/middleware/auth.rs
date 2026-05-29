use axum::{body::Body, extract::State, middleware::Next, response::Response};
use axum::http::Request;
use jsonwebtoken::{decode, Algorithm, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::{errors::AppError, AppState};

/// Injected into request extensions by `require_auth` for downstream handlers.
#[derive(Clone, Copy)]
pub struct AuthUser {
    pub user_id: Uuid,
}

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: String,
    exp: i64,
    iat: i64,
    tier: String,
    jti: String,
}

fn verify_bearer(authorization: &str, secret: &str) -> Result<Uuid, AppError> {
    let token = authorization
        .strip_prefix("Bearer ")
        .ok_or(AppError::Unauthorized)?;

    let key = DecodingKey::from_secret(secret.as_bytes());
    let mut validation = Validation::new(Algorithm::HS256);
    validation.validate_exp = true;

    let claims = decode::<Claims>(token, &key, &validation)
        .map(|d| d.claims)
        .map_err(|_| AppError::Unauthorized)?;

    claims.sub.parse::<Uuid>().map_err(|_| AppError::Unauthorized)
}

/// Tower middleware: verifies the JWT, rate-limits the user, and injects
/// [`AuthUser`] into request extensions.
pub async fn require_auth(
    State(state): State<Arc<AppState>>,
    mut req: Request<Body>,
    next: Next,
) -> Result<Response, AppError> {
    let auth_header = req
        .headers()
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .ok_or(AppError::Unauthorized)?;

    let user_id = verify_bearer(auth_header, &state.config.jwt_secret)?;

    state.rate_limiter.check_api_limit(user_id).await?;

    req.extensions_mut().insert(AuthUser { user_id });

    Ok(next.run(req).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use jsonwebtoken::{encode, EncodingKey, Header};

    fn now_secs() -> i64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("time went backwards")
            .as_secs() as i64
    }

    fn make_token(secret: &str, user_id: Uuid, valid: bool) -> String {
        let now = now_secs();
        let exp = if valid { now + 900 } else { now - 7200 };
        let claims = Claims {
            sub: user_id.to_string(),
            exp,
            iat: now,
            tier: "free".to_string(),
            jti: Uuid::new_v4().to_string(),
        };
        encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes()))
            .unwrap()
    }

    #[test]
    fn valid_bearer_returns_user_id() {
        let uid = Uuid::new_v4();
        let token = make_token("test_secret", uid, true);
        let bearer = format!("Bearer {}", token);
        assert_eq!(verify_bearer(&bearer, "test_secret").unwrap(), uid);
    }

    #[test]
    fn expired_token_returns_unauthorized() {
        let uid = Uuid::new_v4();
        let token = make_token("test_secret", uid, false);
        let bearer = format!("Bearer {}", token);
        assert!(matches!(verify_bearer(&bearer, "test_secret"), Err(AppError::Unauthorized)));
    }

    #[test]
    fn wrong_secret_returns_unauthorized() {
        let uid = Uuid::new_v4();
        let token = make_token("correct_secret", uid, true);
        let bearer = format!("Bearer {}", token);
        assert!(matches!(verify_bearer(&bearer, "wrong_secret"), Err(AppError::Unauthorized)));
    }

    #[test]
    fn missing_bearer_prefix_returns_unauthorized() {
        assert!(matches!(verify_bearer("not-a-bearer-token", "secret"), Err(AppError::Unauthorized)));
    }
}
