use chrono::{Datelike, NaiveDate, Utc};
use rust_decimal::prelude::*;
use rust_decimal::Decimal;

fn risk_appetite_annual_rate(risk_appetite: Option<&str>) -> f64 {
    match risk_appetite {
        Some("aggressive") => 0.14,
        Some("moderate") => 0.11,
        _ => 0.08, // conservative or unknown
    }
}

fn months_until(target: NaiveDate) -> i64 {
    let today = Utc::now().date_naive();
    if target <= today {
        return 0;
    }
    let years = target.year() as i64 - today.year() as i64;
    let months = target.month() as i64 - today.month() as i64;
    (years * 12 + months).max(0)
}

/// Sinking-fund formula: monthly deposit needed to accumulate `amount_remaining`
/// in `n` months at `monthly_rate`.  Falls back to simple division when rate ≈ 0.
///
/// PMT = FV × r / ((1 + r)^n − 1)
pub fn calculate_monthly_required(
    target_amount: Decimal,
    current_amount: Decimal,
    target_date: NaiveDate,
    risk_appetite: Option<&str>,
) -> Option<Decimal> {
    let n = months_until(target_date);
    if n == 0 {
        return None;
    }

    let amount_remaining = target_amount - current_amount;
    if amount_remaining <= Decimal::ZERO {
        return Some(Decimal::ZERO);
    }

    let annual_rate = risk_appetite_annual_rate(risk_appetite);
    let monthly_rate = annual_rate / 12.0;
    let fv = amount_remaining.to_f64()?;
    let n_f = n as f64;

    let pmt = if monthly_rate < 1e-10 {
        fv / n_f
    } else {
        fv * monthly_rate / ((1.0 + monthly_rate).powf(n_f) - 1.0)
    };

    if pmt.is_nan() || pmt.is_infinite() || pmt < 0.0 {
        return None;
    }

    Decimal::from_f64(pmt).map(|d| d.round_dp(2))
}

/// Returns the first milestone (25 / 50 / 75 / 100) that was crossed when
/// progress moved from `before_pct` to `after_pct`.
pub fn check_milestone(before_pct: Decimal, after_pct: Decimal) -> Option<u32> {
    for milestone in [25u32, 50, 75, 100] {
        let m = Decimal::from(milestone);
        if before_pct < m && after_pct >= m {
            return Some(milestone);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn future(months: i64) -> NaiveDate {
        let today = Utc::now().date_naive();
        let year_extra = months / 12;
        let month_extra = months % 12;
        let mut month = today.month() as i64 + month_extra;
        let mut year = today.year() as i64 + year_extra;
        if month > 12 {
            month -= 12;
            year += 1;
        }
        NaiveDate::from_ymd_opt(year as i32, month as u32, 1).unwrap()
    }

    #[test]
    fn monthly_required_is_positive() {
        let target = Decimal::from(1_000_000u64);
        let current = Decimal::ZERO;
        let date = future(24);
        let req = calculate_monthly_required(target, current, date, Some("moderate"));
        assert!(req.is_some());
        assert!(req.unwrap() > Decimal::ZERO);
    }

    #[test]
    fn already_achieved_returns_zero() {
        let target = Decimal::from(100_000u64);
        let current = Decimal::from(150_000u64);
        let date = future(12);
        let req = calculate_monthly_required(target, current, date, Some("moderate"));
        assert_eq!(req, Some(Decimal::ZERO));
    }

    #[test]
    fn past_target_date_returns_none() {
        let target = Decimal::from(100_000u64);
        let current = Decimal::ZERO;
        let past = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap();
        let req = calculate_monthly_required(target, current, past, Some("moderate"));
        assert!(req.is_none());
    }

    #[test]
    fn aggressive_rate_requires_less_monthly() {
        let target = Decimal::from(1_000_000u64);
        let date = future(60);
        let moderate = calculate_monthly_required(target, Decimal::ZERO, date, Some("moderate")).unwrap();
        let aggressive = calculate_monthly_required(target, Decimal::ZERO, date, Some("aggressive")).unwrap();
        assert!(aggressive < moderate);
    }

    #[test]
    fn check_milestone_detects_crossing() {
        assert_eq!(check_milestone(Decimal::from(20), Decimal::from(30)), Some(25));
        assert_eq!(check_milestone(Decimal::from(24), Decimal::from(25)), Some(25));
        assert_eq!(check_milestone(Decimal::from(49), Decimal::from(51)), Some(50));
        assert_eq!(check_milestone(Decimal::from(99), Decimal::from(100)), Some(100));
    }

    #[test]
    fn check_milestone_no_crossing() {
        assert!(check_milestone(Decimal::from(26), Decimal::from(30)).is_none());
        assert!(check_milestone(Decimal::from(100), Decimal::from(110)).is_none());
    }

    #[test]
    fn check_milestone_skips_detects_first() {
        // 0 → 60 crosses 25 first
        assert_eq!(check_milestone(Decimal::ZERO, Decimal::from(60)), Some(25));
    }
}
