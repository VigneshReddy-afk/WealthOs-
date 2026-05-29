use std::sync::Arc;

use deadpool_redis::redis::AsyncCommands;
use serde_json::json;

use crate::AppState;

pub const REDIS_KEY: &str = "market:rates";
// 7-day TTL — refreshed weekly by the scheduler
const TTL_SECS: u64 = 7 * 24 * 3600;

/// Fallback rates based on recent RBI publications.
/// A production integration would call RBI's RSS/API; here we seed sensible defaults.
pub fn default_rates_json() -> String {
    default_rates().to_string()
}

fn default_rates() -> serde_json::Value {
    json!({
        "repo_rate": 6.50,
        "reverse_repo_rate": 3.35,
        "bank_rate": 6.75,
        "crr": 4.00,
        "slr": 18.00,
        "gsec_10y_yield": 7.10,
        "inflation_cpi": 5.20,
        "source": "RBI (defaults — configure RBI_API_KEY for live data)",
        "updated_at": chrono::Utc::now().format("%Y-%m-%d").to_string()
    })
}

/// Seed Redis with default rates if the key is absent.
pub async fn init_defaults(state: &Arc<AppState>) {
    let mut conn = match state.redis.get().await {
        Ok(c) => c,
        Err(e) => {
            tracing::warn!(error = %e, "RBI init: could not get Redis connection");
            return;
        }
    };

    let exists: bool = deadpool_redis::redis::cmd("EXISTS")
        .arg(REDIS_KEY)
        .query_async(&mut conn)
        .await
        .unwrap_or(false);

    if !exists {
        let payload = default_rates().to_string();
        let _: Result<(), _> = deadpool_redis::redis::cmd("SET")
            .arg(REDIS_KEY)
            .arg(&payload)
            .arg("EX")
            .arg(TTL_SECS)
            .query_async(&mut conn)
            .await;
        tracing::info!(event = "rbi.defaults.seeded", "RBI default rates seeded into Redis");
    }
}

/// Refresh rates in Redis. In production this would call the RBI API or a licensed data provider.
pub async fn refresh(state: &Arc<AppState>) {
    tracing::info!(
        event = "rbi.refresh",
        "RBI rate refresh triggered (live API not configured — re-seeding defaults)"
    );

    let mut conn = match state.redis.get().await {
        Ok(c) => c,
        Err(e) => {
            tracing::error!(error = %e, "RBI refresh: Redis connection failed");
            return;
        }
    };

    let payload = default_rates().to_string();
    let _: Result<(), _> = conn.set_ex(REDIS_KEY, payload, TTL_SECS).await;
}

/// Background scheduler: refreshes RBI rates every Sunday at 00:00 UTC.
pub async fn start_scheduler(state: Arc<AppState>) {
    use chrono::{Datelike, Utc, Weekday};
    use tokio::time::{sleep, Duration};

    init_defaults(&state).await;

    loop {
        let now = Utc::now();
        // Find next Sunday midnight UTC
        let days_until_sunday = ((Weekday::Sun.num_days_from_monday() as i64)
            - (now.weekday().num_days_from_monday() as i64))
            .rem_euclid(7);
        let next_sunday = if days_until_sunday == 0 {
            // Today is Sunday — if we've passed midnight, go to next week
            let today_midnight = now.date_naive().and_hms_opt(0, 0, 0);
            let passed = today_midnight.map(|dt| dt.and_utc() <= now).unwrap_or(true);
            if passed { 7 } else { 0 }
        } else {
            days_until_sunday
        };

        let target = now + chrono::Duration::days(next_sunday);
        let target_midnight = target
            .date_naive()
            .and_hms_opt(0, 0, 0)
            .and_then(|dt| dt.and_utc().into())
            .unwrap_or(target);

        let wait_secs = (target_midnight - now).num_seconds().max(0) as u64;
        tracing::info!(
            event = "rbi.scheduler.sleep",
            wait_secs = wait_secs,
            "RBI scheduler sleeping until next Sunday"
        );
        sleep(Duration::from_secs(wait_secs.max(60))).await;

        refresh(&state).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_rates_has_required_fields() {
        let rates = default_rates();
        assert!(rates["repo_rate"].as_f64().is_some());
        assert!(rates["inflation_cpi"].as_f64().is_some());
        assert!(rates["gsec_10y_yield"].as_f64().is_some());
    }
}
