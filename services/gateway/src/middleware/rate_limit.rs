use deadpool_redis::{redis::AsyncCommands, Pool};
use uuid::Uuid;

use crate::errors::AppError;

pub struct RateLimiter {
    pool: Pool,
}

impl RateLimiter {
    pub fn new(pool: Pool) -> Self {
        Self { pool }
    }

    /// Fixed-window counter. Returns `RateLimited` when the count exceeds
    /// `limit` requests within `window_secs`.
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

    /// 100 requests per minute per authenticated user.
    pub async fn check_api_limit(&self, user_id: Uuid) -> Result<(), AppError> {
        let key = format!("rl:api:{}", user_id);
        self.check_limit(&key, 100, 60).await
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn api_rate_limit_key_is_deterministic() {
        let uid = uuid::Uuid::nil();
        let key = format!("rl:api:{}", uid);
        assert_eq!(key, "rl:api:00000000-0000-0000-0000-000000000000");
    }
}
