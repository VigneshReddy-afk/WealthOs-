use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::errors::AppError;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub sub: String,   // user_id (UUID as string)
    pub iat: i64,      // issued at (unix timestamp)
    pub exp: i64,      // expiry (unix timestamp)
    pub tier: String,  // subscription tier
    pub jti: String,   // unique token ID (for revocation)
}

pub fn generate_access_token(
    user_id: Uuid,
    tier: &str,
    secret: &str,
    expiry_secs: u64,
) -> Result<String, AppError> {
    let now = Utc::now();
    let claims = Claims {
        sub: user_id.to_string(),
        iat: now.timestamp(),
        exp: (now + Duration::seconds(expiry_secs as i64)).timestamp(),
        tier: tier.to_string(),
        jti: Uuid::new_v4().to_string(),
    };

    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| AppError::Internal(anyhow::anyhow!("JWT encode error: {}", e)))
}

pub fn verify_token(token: &str, secret: &str) -> Result<Claims, AppError> {
    let mut validation = Validation::new(Algorithm::HS256);
    validation.validate_exp = true;

    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    )
    .map(|data| data.claims)
    .map_err(|_| AppError::Unauthorized)
}

/// Extracts user_id from a Bearer token in the Authorization header value.
/// Returns None if the header is missing or malformed.
pub fn extract_user_id_from_bearer(
    authorization: &str,
    secret: &str,
) -> Result<uuid::Uuid, AppError> {
    let token = authorization
        .strip_prefix("Bearer ")
        .ok_or(AppError::Unauthorized)?;

    let claims = verify_token(token, secret)?;

    claims
        .sub
        .parse::<Uuid>()
        .map_err(|_| AppError::Unauthorized)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generate_and_verify_token() {
        let user_id = Uuid::new_v4();
        let token = generate_access_token(user_id, "free", "supersecret", 900).unwrap();
        let claims = verify_token(&token, "supersecret").unwrap();
        assert_eq!(claims.sub, user_id.to_string());
        assert_eq!(claims.tier, "free");
    }

    #[test]
    fn wrong_secret_returns_error() {
        let user_id = Uuid::new_v4();
        let token = generate_access_token(user_id, "pro", "correct", 900).unwrap();
        assert!(verify_token(&token, "wrong").is_err());
    }

    #[test]
    fn expired_token_returns_error() {
        let user_id = Uuid::new_v4();
        // Build a Claims with expiry in the past, encode manually
        let claims = Claims {
            sub: user_id.to_string(),
            iat: (Utc::now() - Duration::hours(2)).timestamp(),
            exp: (Utc::now() - Duration::hours(1)).timestamp(),
            tier: "free".to_string(),
            jti: Uuid::new_v4().to_string(),
        };
        let token = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(b"secret"),
        )
        .unwrap();

        assert!(verify_token(&token, "secret").is_err());
    }

    #[test]
    fn extract_user_id_from_valid_bearer() {
        let user_id = Uuid::new_v4();
        let token = generate_access_token(user_id, "free", "secret", 900).unwrap();
        let header = format!("Bearer {}", token);
        let extracted = extract_user_id_from_bearer(&header, "secret").unwrap();
        assert_eq!(extracted, user_id);
    }

    #[test]
    fn extract_user_id_missing_bearer_prefix_fails() {
        let user_id = Uuid::new_v4();
        let token = generate_access_token(user_id, "free", "secret", 900).unwrap();
        assert!(extract_user_id_from_bearer(&token, "secret").is_err());
    }
}
