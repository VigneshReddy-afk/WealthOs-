use std::sync::Arc;

use chrono::NaiveDate;
use rust_decimal::prelude::*;
use rust_decimal::Decimal;

use crate::{db::queries::FundUpsert, AppState};

const AMFI_URL: &str = "https://www.amfiindia.com/spages/NAVAll.txt";
const BATCH_SIZE: usize = 500;

pub struct ParsedFund {
    pub scheme_code: String,
    pub scheme_name: String,
    pub current_nav: Decimal,
    pub nav_date: Option<NaiveDate>,
    pub category: Option<String>,
}

/// Parse AMFI NAV All text format.
/// Lines: `scheme_code;scheme_name;isin1;isin2;nav;date`
/// Category headers: `Open Ended Schemes(...)` or `Close Ended Schemes(...)`
pub fn parse_amfi_data(text: &str) -> Vec<ParsedFund> {
    let mut funds = Vec::new();
    let mut current_category: Option<String> = None;

    for line in text.lines() {
        let line = line.trim();

        if line.is_empty() || line.starts_with("Scheme Code") {
            continue;
        }

        // Category/section headers
        if line.starts_with("Open Ended") || line.starts_with("Close Ended") {
            current_category = line
                .find('(')
                .and_then(|s| line.rfind(')').map(|e| line[s + 1..e].to_string()));
            continue;
        }

        let parts: Vec<&str> = line.split(';').collect();
        if parts.len() < 6 {
            continue;
        }

        let scheme_code = parts[0].trim();
        // Must be a numeric scheme code
        if scheme_code.is_empty() || !scheme_code.chars().all(|c| c.is_ascii_digit()) {
            continue;
        }

        let scheme_name = parts[1].trim();
        let nav_str = parts[4].trim();
        let date_str = parts[5].trim();

        let nav = match nav_str.parse::<f64>() {
            Ok(n) if n > 0.0 => match Decimal::from_f64(n) {
                Some(d) => d.round_dp(4),
                None => continue,
            },
            _ => continue, // skip "N.A.", negative, or unparseable
        };

        let nav_date = NaiveDate::parse_from_str(date_str, "%d-%b-%Y").ok();

        funds.push(ParsedFund {
            scheme_code: scheme_code.to_string(),
            scheme_name: scheme_name.to_string(),
            current_nav: nav,
            nav_date,
            category: current_category.clone(),
        });
    }

    funds
}

pub async fn fetch_and_upsert(state: &Arc<AppState>) -> anyhow::Result<()> {
    tracing::info!(event = "amfi.fetch.start", "Fetching AMFI NAV data");

    let text = state
        .http
        .get(AMFI_URL)
        .send()
        .await?
        .error_for_status()?
        .text()
        .await?;

    let parsed = parse_amfi_data(&text);
    let total = parsed.len();

    if total == 0 {
        tracing::warn!(event = "amfi.fetch.empty", "No funds parsed from AMFI response");
        return Ok(());
    }

    let upserts: Vec<FundUpsert> = parsed
        .into_iter()
        .map(|f| FundUpsert {
            scheme_code: f.scheme_code,
            scheme_name: f.scheme_name,
            current_nav: f.current_nav,
            nav_date: f.nav_date,
            category: f.category,
        })
        .collect();

    let mut upserted = 0usize;
    for chunk in upserts.chunks(BATCH_SIZE) {
        crate::db::queries::upsert_fund_batch(&state.db, chunk).await?;
        upserted += chunk.len();
    }

    tracing::info!(
        event = "amfi.fetch.complete",
        total = total,
        upserted = upserted,
        "AMFI NAV update complete"
    );
    Ok(())
}

/// Background scheduler: runs fetch_and_upsert once daily at 23:30 UTC
/// (AMFI publishes NAVs ~11 PM IST = ~5:30 PM UTC; 23:30 UTC gives a safe buffer).
pub async fn start_scheduler(state: Arc<AppState>) {
    use chrono::Utc;
    use tokio::time::{sleep, Duration};

    loop {
        let now = Utc::now();
        let today_run = now
            .date_naive()
            .and_hms_opt(23, 30, 0)
            .and_then(|dt| dt.and_utc().into());

        // Compute seconds until next 23:30 UTC
        let wait_secs = match today_run {
            Some(target) if target > now => (target - now).num_seconds().max(0) as u64,
            _ => {
                // Already past today's 23:30 UTC — wait until tomorrow
                let tomorrow = now + chrono::Duration::days(1);
                let tomorrow_run = tomorrow
                    .date_naive()
                    .and_hms_opt(23, 30, 0)
                    .and_then(|dt| dt.and_utc().into())
                    .unwrap_or(tomorrow);
                (tomorrow_run - now).num_seconds().max(0) as u64
            }
        };

        tracing::info!(
            event = "amfi.scheduler.sleep",
            wait_secs = wait_secs,
            "AMFI scheduler sleeping until next run"
        );
        sleep(Duration::from_secs(wait_secs.max(1))).await;

        if let Err(e) = fetch_and_upsert(&state).await {
            tracing::error!(error = %e, event = "amfi.fetch.failed", "AMFI NAV update failed");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"Open Ended Schemes(Equity Scheme - Large Cap Fund)

Scheme Code;Scheme Name;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Net Asset Value;Date

119551;Aditya Birla Sun Life Frontline Equity Fund-Growth;INF084M01LE0;INF084M01LD2;449.72;14-May-2025
119552;Aditya Birla Sun Life Frontline Equity Fund-IDCW;INF084M01LF7;;24.55;14-May-2025

Open Ended Schemes(Debt Schemes - Banking and PSU Fund)

Scheme Code;Scheme Name;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Net Asset Value;Date

101906;SBI Savings Fund-Direct Plan-Growth;INF200K01R76;INF200K01R84;35.17;14-May-2025
BADLINE;Not valid;;;N.A.;14-May-2025
"#;

    #[test]
    fn parse_valid_funds() {
        let funds = parse_amfi_data(SAMPLE);
        assert_eq!(funds.len(), 3);
        assert_eq!(funds[0].scheme_code, "119551");
        assert_eq!(funds[0].category.as_deref(), Some("Equity Scheme - Large Cap Fund"));
        assert!(funds[0].current_nav > Decimal::ZERO);
    }

    #[test]
    fn skip_na_nav() {
        let funds = parse_amfi_data(SAMPLE);
        assert!(funds.iter().all(|f| f.scheme_code != "BADLINE"));
    }

    #[test]
    fn category_carried_across_funds() {
        let funds = parse_amfi_data(SAMPLE);
        assert_eq!(funds[2].scheme_code, "101906");
        assert_eq!(funds[2].category.as_deref(), Some("Debt Schemes - Banking and PSU Fund"));
    }

    #[test]
    fn parse_nav_date() {
        let funds = parse_amfi_data(SAMPLE);
        let expected = NaiveDate::from_ymd_opt(2025, 5, 14).unwrap();
        assert_eq!(funds[0].nav_date, Some(expected));
    }
}
