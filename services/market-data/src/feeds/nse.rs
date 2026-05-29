use std::sync::Arc;

use chrono::{Datelike, Timelike, Utc, Weekday};
use deadpool_redis::redis::AsyncCommands;
use serde_json::json;

use crate::AppState;

pub const REDIS_KEY: &str = "market:indices";
// 5-minute TTL matches the fetch frequency during market hours
const TTL_MARKET: u64 = 5 * 60;
// Outside market hours keep cached values for 24 hours
const TTL_AFTER_CLOSE: u64 = 24 * 3600;

// NSE market hours in UTC (IST 09:15–15:30 = UTC 03:45–10:00)
const MARKET_OPEN_UTC_HOUR: u32 = 3;
const MARKET_OPEN_UTC_MIN: u32 = 45;
const MARKET_CLOSE_UTC_HOUR: u32 = 10;
const MARKET_CLOSE_UTC_MIN: u32 = 0;

/// Returns true when the NSE is open (weekday, 03:45–10:00 UTC).
pub fn is_market_open() -> bool {
    let now = Utc::now();
    let wd = now.weekday();
    if matches!(wd, Weekday::Sat | Weekday::Sun) {
        return false;
    }
    let h = now.hour();
    let m = now.minute();
    let now_mins = h * 60 + m;
    let open_mins = MARKET_OPEN_UTC_HOUR * 60 + MARKET_OPEN_UTC_MIN;
    let close_mins = MARKET_CLOSE_UTC_HOUR * 60 + MARKET_CLOSE_UTC_MIN;
    now_mins >= open_mins && now_mins < close_mins
}

pub fn default_indices_json() -> String {
    default_indices().to_string()
}

fn default_indices() -> serde_json::Value {
    json!({
        "NIFTY 50":        { "value": 24750.0, "change": 0.0, "pct_change": 0.0 },
        "NIFTY MIDCAP 100":{ "value": 54250.0, "change": 0.0, "pct_change": 0.0 },
        "SENSEX":          { "value": 81500.0, "change": 0.0, "pct_change": 0.0 },
        "source": "defaults",
        "updated_at": chrono::Utc::now().to_rfc3339()
    })
}

/// Try to fetch live index data from NSE.
/// NSE requires specific headers; if the request fails, we keep cached values.
async fn fetch_nse_indices(state: &Arc<AppState>) -> anyhow::Result<serde_json::Value> {
    let resp = state
        .http
        .get("https://www.nseindia.com/api/allIndices")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .header("Referer", "https://www.nseindia.com")
        .header("Accept", "application/json, text/plain, */*")
        .send()
        .await?
        .error_for_status()?;

    let body: serde_json::Value = resp.json().await?;
    let data = body["data"].as_array().ok_or_else(|| anyhow::anyhow!("No data array"))?;

    let targets = ["NIFTY 50", "NIFTY MIDCAP 100", "S&P BSE SENSEX"];
    let display_names = ["NIFTY 50", "NIFTY MIDCAP 100", "SENSEX"];

    let mut indices = serde_json::Map::new();
    for (target, display) in targets.iter().zip(display_names.iter()) {
        if let Some(entry) = data.iter().find(|e| e["index"].as_str() == Some(target)) {
            indices.insert(
                display.to_string(),
                json!({
                    "value": entry["last"],
                    "change": entry["variation"],
                    "pct_change": entry["percentChange"],
                }),
            );
        }
    }

    indices.insert("source".to_string(), json!("NSE live"));
    indices.insert("updated_at".to_string(), json!(chrono::Utc::now().to_rfc3339()));

    Ok(serde_json::Value::Object(indices))
}

pub async fn init_defaults(state: &Arc<AppState>) {
    let mut conn = match state.redis.get().await {
        Ok(c) => c,
        Err(e) => {
            tracing::warn!(error = %e, "NSE init: could not get Redis connection");
            return;
        }
    };

    let exists: bool = deadpool_redis::redis::cmd("EXISTS")
        .arg(REDIS_KEY)
        .query_async(&mut conn)
        .await
        .unwrap_or(false);

    if !exists {
        let payload = default_indices().to_string();
        let _: Result<(), _> = conn.set_ex(REDIS_KEY, payload, TTL_AFTER_CLOSE).await;
        tracing::info!(event = "nse.defaults.seeded", "NSE default index values seeded");
    }
}

pub async fn refresh(state: &Arc<AppState>) {
    let mut conn = match state.redis.get().await {
        Ok(c) => c,
        Err(e) => {
            tracing::error!(error = %e, "NSE refresh: Redis connection failed");
            return;
        }
    };

    let ttl = if is_market_open() { TTL_MARKET } else { TTL_AFTER_CLOSE };

    match fetch_nse_indices(state).await {
        Ok(indices) => {
            let payload = indices.to_string();
            let _: Result<(), _> = conn.set_ex(REDIS_KEY, payload, ttl).await;
            tracing::info!(event = "nse.refresh.ok", "NSE indices updated");
        }
        Err(e) => {
            tracing::warn!(
                error = %e,
                event = "nse.refresh.failed",
                "NSE live fetch failed — cached values retained"
            );
        }
    }
}

/// Background scheduler: refreshes NSE indices every 5 min during market hours,
/// and once at market open to ensure fresh data.
pub async fn start_scheduler(state: Arc<AppState>) {
    use tokio::time::{sleep, Duration};

    init_defaults(&state).await;

    loop {
        if is_market_open() {
            refresh(&state).await;
            sleep(Duration::from_secs(5 * 60)).await;
        } else {
            // Poll every 60 s to detect when market opens
            sleep(Duration::from_secs(60)).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_indices_has_nifty() {
        let idx = default_indices();
        assert!(idx["NIFTY 50"]["value"].as_f64().is_some());
        assert!(idx["SENSEX"]["value"].as_f64().is_some());
    }

    #[test]
    fn market_open_logic_returns_bool() {
        // Just checks it doesn't panic — actual result depends on when test runs
        let _ = is_market_open();
    }
}
