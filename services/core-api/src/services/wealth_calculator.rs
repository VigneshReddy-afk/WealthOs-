use rust_decimal::Decimal;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    db::queries::{
        sum_bank_accounts, sum_investments, sum_loans, sum_properties,
        upsert_net_worth_snapshot,
    },
    errors::AppError,
};

#[derive(Debug, Clone)]
pub struct NetWorthSummary {
    pub total_assets: Decimal,
    pub total_liabilities: Decimal,
    pub net_worth: Decimal,
    pub savings: Decimal,
    pub investments: Decimal,
    pub property: Decimal,
}

/// Recalculates net worth from all asset/liability tables and upserts today's snapshot.
/// Designed to be called from a `tokio::spawn` after any asset change so the main
/// request is not blocked if this fails.
pub async fn refresh_net_worth(pool: &PgPool, user_id: Uuid) -> Result<NetWorthSummary, AppError> {
    let (savings, investments, property, liabilities) = tokio::try_join!(
        sum_bank_accounts(pool, user_id),
        sum_investments(pool, user_id),
        sum_properties(pool, user_id),
        sum_loans(pool, user_id),
    )?;

    let total_assets = savings + investments + property;
    let net_worth = total_assets - liabilities;

    let breakdown = json!({
        "savings": savings,
        "investments": investments,
        "property": property,
    });

    upsert_net_worth_snapshot(pool, user_id, total_assets, liabilities, Some(breakdown)).await?;

    Ok(NetWorthSummary {
        total_assets,
        total_liabilities: liabilities,
        net_worth,
        savings,
        investments,
        property,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal::prelude::FromPrimitive;

    #[test]
    fn net_worth_calculation_is_correct() {
        let savings = Decimal::from(100_000u64);
        let investments = Decimal::from(200_000u64);
        let property = Decimal::from(5_000_000u64);
        let liabilities = Decimal::from(2_000_000u64);

        let total_assets = savings + investments + property;
        let net_worth = total_assets - liabilities;

        assert_eq!(total_assets, Decimal::from(5_300_000u64));
        assert_eq!(net_worth, Decimal::from(3_300_000u64));
    }

    #[test]
    fn negative_net_worth_when_liabilities_exceed_assets() {
        let assets = Decimal::from_f64(50_000.0).unwrap();
        let liabilities = Decimal::from_f64(200_000.0).unwrap();
        let net_worth = assets - liabilities;
        assert!(net_worth.is_sign_negative());
    }
}
