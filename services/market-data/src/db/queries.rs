use chrono::NaiveDate;
use rust_decimal::Decimal;
use sqlx::{PgPool, QueryBuilder};

use crate::errors::AppError;

#[allow(dead_code)]
#[derive(sqlx::FromRow)]
pub struct DbMutualFund {
    pub scheme_code: String,
    pub scheme_name: String,
    pub fund_house: Option<String>,
    pub category: Option<String>,
    pub sub_category: Option<String>,
    pub current_nav: Option<Decimal>,
    pub nav_date: Option<NaiveDate>,
    pub expense_ratio: Option<Decimal>,
    pub returns_1y: Option<Decimal>,
    pub returns_3y: Option<Decimal>,
    pub returns_5y: Option<Decimal>,
    pub risk_rating: Option<String>,
    pub min_sip_amount: Option<Decimal>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
}

pub struct FundUpsert {
    pub scheme_code: String,
    pub scheme_name: String,
    pub current_nav: Decimal,
    pub nav_date: Option<NaiveDate>,
    pub category: Option<String>,
}

pub async fn search_mutual_funds(
    pool: &PgPool,
    query: Option<&str>,
    category: Option<&str>,
    limit: i64,
) -> Result<Vec<DbMutualFund>, AppError> {
    let name_pattern = query.map(|q| format!("%{}%", q));

    sqlx::query_as::<_, DbMutualFund>(
        r#"SELECT scheme_code, scheme_name, fund_house, category, sub_category,
                  current_nav, nav_date, expense_ratio, returns_1y, returns_3y, returns_5y,
                  risk_rating, min_sip_amount, updated_at
           FROM mutual_funds
           WHERE ($1::TEXT IS NULL OR scheme_name ILIKE $1 OR fund_house ILIKE $1)
             AND ($2::TEXT IS NULL OR category ILIKE $2)
           ORDER BY scheme_name
           LIMIT $3"#,
    )
    .bind(name_pattern)
    .bind(category.map(|c| format!("%{}%", c)))
    .bind(limit)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_mutual_fund(
    pool: &PgPool,
    scheme_code: &str,
) -> Result<Option<DbMutualFund>, AppError> {
    sqlx::query_as::<_, DbMutualFund>(
        r#"SELECT scheme_code, scheme_name, fund_house, category, sub_category,
                  current_nav, nav_date, expense_ratio, returns_1y, returns_3y, returns_5y,
                  risk_rating, min_sip_amount, updated_at
           FROM mutual_funds WHERE scheme_code = $1"#,
    )
    .bind(scheme_code)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn upsert_fund_batch(pool: &PgPool, chunk: &[FundUpsert]) -> Result<(), AppError> {
    if chunk.is_empty() {
        return Ok(());
    }

    let mut builder: QueryBuilder<sqlx::Postgres> = QueryBuilder::new(
        "INSERT INTO mutual_funds (scheme_code, scheme_name, current_nav, nav_date, category) ",
    );

    builder.push_values(chunk.iter(), |mut b, fund| {
        b.push_bind(&fund.scheme_code)
            .push_bind(&fund.scheme_name)
            .push_bind(fund.current_nav)
            .push_bind(fund.nav_date)
            .push_bind(fund.category.as_deref());
    });

    builder.push(
        " ON CONFLICT (scheme_code) DO UPDATE SET \
         current_nav = EXCLUDED.current_nav, \
         nav_date = EXCLUDED.nav_date, \
         category = COALESCE(EXCLUDED.category, mutual_funds.category), \
         updated_at = NOW()",
    );

    builder.build().execute(pool).await.map_err(AppError::from)?;
    Ok(())
}
