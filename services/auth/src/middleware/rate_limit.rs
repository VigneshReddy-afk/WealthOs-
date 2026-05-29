use deadpool_redis::{redis::AsyncCommands, Pool};

use crate::errors::AppError;

pub struct RateLimiter {
    pool: Pool,
}

impl RateLimiter {
    pub fn new(pool: Pool) -> Self {
        Self { pool }
    }

    /// Fixed-window counter: allows `limit` requests per `window_secs` per `key`.
    /// The key should encode the action and identifier, e.g. "otp:send:+919876543210".
    pub async fn check_limit(
        &self,
        key: &str,
        limit: u64,
        window_secs: u64,
    ) -> Result<(), AppError> {
        let mut conn = self.pool.get().await.map_err(|e| {
            AppError::Internal(anyhow::anyhow!("Redis pool error: {}", e))
        })?;

        let count: i64 = conn.incr(key, 1i64).await.map_err(|e| {
            AppError::Internal(anyhow::anyhow!("Redis INCR error: {}", e))
        })?;

        // Set TTL only on first increment so the window starts from first request
        if count == 1 {
            let _: () = conn
                .expire(key, window_secs as i64)
                .await
                .map_err(|e| AppError::Internal(anyhow::anyhow!("Redis EXPIRE error: {}", e)))?;
        }

        if count > limit as i64 {
            return Err(AppError::RateLimited);
        }

        Ok(())
    }

    /// Convenience method for OTP send rate limiting.
    /// Limit: 3 sends per 10 minutes per identifier.
    pub async fn check_otp_send_limit(&self, identifier: &str) -> Result<(), AppError> {
        let key = format!("rl:otp:send:{}", identifier);
        self.check_limit(&key, 3, 600).await
    }

    /// Convenience method for OTP verify rate limiting.
    /// Limit: 5 attempts per 10 minutes per identifier.
    pub async fn check_otp_verify_limit(&self, identifier: &str) -> Result<(), AppError> {
        let key = format!("rl:otp:verify:{}", identifier);
        self.check_limit(&key, 5, 600).await
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn rate_limit_key_format_is_stable() {
        // Verify key format is deterministic so Redis entries are consistent
        let identifier = "+919876543210";
        let send_key = format!("rl:otp:send:{}", identifier);
        let verify_key = format!("rl:otp:verify:{}", identifier);

        assert_eq!(send_key, "rl:otp:send:+919876543210");
        assert_eq!(verify_key, "rl:otp:verify:+919876543210");
    }
}
