// DB queries — uses dynamic sqlx (non-macro form) so the service builds without
// a live database.  Run `cargo sqlx prepare` with DATABASE_URL set to enable
// compile-time SQL verification.

use chrono::{DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use sqlx::PgPool;
use uuid::Uuid;
use serde_json::Value as JsonValue;

use crate::errors::AppError;

// ── User ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
#[allow(dead_code)]
pub struct DbUser {
    pub id: Uuid,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub date_of_birth: Option<NaiveDate>,
    pub gender: Option<String>,
    pub is_verified: bool,
    pub is_active: bool,
    pub kyc_status: String,
    pub subscription_tier: String,
    pub preferred_language: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub last_login_at: Option<DateTime<Utc>>,
}

pub async fn get_user_by_id(pool: &PgPool, user_id: Uuid) -> Result<Option<DbUser>, AppError> {
    sqlx::query_as::<_, DbUser>(
        r#"
        SELECT id, phone, email, full_name, avatar_url, date_of_birth, gender,
               is_verified, is_active, kyc_status, subscription_tier, preferred_language,
               created_at, updated_at, last_login_at
        FROM users
        WHERE id = $1 AND is_active = TRUE
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn update_user(
    pool: &PgPool,
    user_id: Uuid,
    full_name: Option<String>,
    avatar_url: Option<String>,
    preferred_language: Option<String>,
) -> Result<DbUser, AppError> {
    sqlx::query_as::<_, DbUser>(
        r#"
        UPDATE users SET
            full_name          = COALESCE($1, full_name),
            avatar_url         = COALESCE($2, avatar_url),
            preferred_language = COALESCE($3, preferred_language),
            updated_at         = NOW()
        WHERE id = $4 AND is_active = TRUE
        RETURNING id, phone, email, full_name, avatar_url, date_of_birth, gender,
                  is_verified, is_active, kyc_status, subscription_tier, preferred_language,
                  created_at, updated_at, last_login_at
        "#,
    )
    .bind(full_name)
    .bind(avatar_url)
    .bind(preferred_language)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

pub async fn soft_delete_user(pool: &PgPool, user_id: Uuid) -> Result<(), AppError> {
    let rows = sqlx::query(
        "UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE id = $1 AND is_active = TRUE",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?
    .rows_affected();

    if rows == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

// ── Financial Profile ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct DbFinancialProfile {
    pub id: Uuid,
    pub user_id: Uuid,
    pub monthly_income: Option<Decimal>,
    pub income_type: Option<String>,
    pub employer_name: Option<String>,
    pub job_title: Option<String>,
    pub industry: Option<String>,
    pub years_of_experience: Option<i32>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub monthly_expenses: Option<Decimal>,
    pub existing_emi: Option<Decimal>,
    pub dependents: i32,
    pub risk_appetite: Option<String>,
    pub investment_horizon: Option<String>,
    pub financial_knowledge: Option<String>,
    pub onboarding_completed: bool,
    pub last_updated: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

pub async fn get_financial_profile(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Option<DbFinancialProfile>, AppError> {
    sqlx::query_as::<_, DbFinancialProfile>(
        r#"
        SELECT id, user_id, monthly_income, income_type, employer_name, job_title,
               industry, years_of_experience, city, state, monthly_expenses, existing_emi,
               dependents, risk_appetite, investment_horizon, financial_knowledge,
               onboarding_completed, last_updated, created_at
        FROM financial_profiles
        WHERE user_id = $1
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub struct CreateFinancialProfileParams {
    pub monthly_income: Decimal,
    pub income_type: String,
    pub employer_name: Option<String>,
    pub job_title: Option<String>,
    pub industry: Option<String>,
    pub years_of_experience: Option<i32>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub monthly_expenses: Option<Decimal>,
    pub existing_emi: Option<Decimal>,
    pub dependents: i32,
    pub risk_appetite: String,
    pub investment_horizon: Option<String>,
    pub financial_knowledge: Option<String>,
}

pub async fn create_financial_profile(
    pool: &PgPool,
    user_id: Uuid,
    p: CreateFinancialProfileParams,
) -> Result<DbFinancialProfile, AppError> {
    sqlx::query_as::<_, DbFinancialProfile>(
        r#"
        INSERT INTO financial_profiles (
            user_id, monthly_income, income_type, employer_name, job_title, industry,
            years_of_experience, city, state, monthly_expenses, existing_emi, dependents,
            risk_appetite, investment_horizon, financial_knowledge, onboarding_completed
        ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, TRUE
        )
        RETURNING id, user_id, monthly_income, income_type, employer_name, job_title,
                  industry, years_of_experience, city, state, monthly_expenses, existing_emi,
                  dependents, risk_appetite, investment_horizon, financial_knowledge,
                  onboarding_completed, last_updated, created_at
        "#,
    )
    .bind(user_id)
    .bind(p.monthly_income)
    .bind(&p.income_type)
    .bind(p.employer_name)
    .bind(p.job_title)
    .bind(p.industry)
    .bind(p.years_of_experience)
    .bind(p.city)
    .bind(p.state)
    .bind(p.monthly_expenses)
    .bind(p.existing_emi)
    .bind(p.dependents)
    .bind(&p.risk_appetite)
    .bind(p.investment_horizon)
    .bind(p.financial_knowledge)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

pub struct UpdateFinancialProfileParams {
    pub monthly_income: Option<Decimal>,
    pub income_type: Option<String>,
    pub employer_name: Option<String>,
    pub job_title: Option<String>,
    pub industry: Option<String>,
    pub years_of_experience: Option<i32>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub monthly_expenses: Option<Decimal>,
    pub existing_emi: Option<Decimal>,
    pub dependents: Option<i32>,
    pub risk_appetite: Option<String>,
    pub investment_horizon: Option<String>,
    pub financial_knowledge: Option<String>,
}

pub async fn update_financial_profile(
    pool: &PgPool,
    user_id: Uuid,
    p: UpdateFinancialProfileParams,
) -> Result<DbFinancialProfile, AppError> {
    sqlx::query_as::<_, DbFinancialProfile>(
        r#"
        UPDATE financial_profiles SET
            monthly_income      = COALESCE($1,  monthly_income),
            income_type         = COALESCE($2,  income_type),
            employer_name       = COALESCE($3,  employer_name),
            job_title           = COALESCE($4,  job_title),
            industry            = COALESCE($5,  industry),
            years_of_experience = COALESCE($6,  years_of_experience),
            city                = COALESCE($7,  city),
            state               = COALESCE($8,  state),
            monthly_expenses    = COALESCE($9,  monthly_expenses),
            existing_emi        = COALESCE($10, existing_emi),
            dependents          = COALESCE($11, dependents),
            risk_appetite       = COALESCE($12, risk_appetite),
            investment_horizon  = COALESCE($13, investment_horizon),
            financial_knowledge = COALESCE($14, financial_knowledge),
            last_updated        = NOW()
        WHERE user_id = $15
        RETURNING id, user_id, monthly_income, income_type, employer_name, job_title,
                  industry, years_of_experience, city, state, monthly_expenses, existing_emi,
                  dependents, risk_appetite, investment_horizon, financial_knowledge,
                  onboarding_completed, last_updated, created_at
        "#,
    )
    .bind(p.monthly_income)
    .bind(p.income_type)
    .bind(p.employer_name)
    .bind(p.job_title)
    .bind(p.industry)
    .bind(p.years_of_experience)
    .bind(p.city)
    .bind(p.state)
    .bind(p.monthly_expenses)
    .bind(p.existing_emi)
    .bind(p.dependents)
    .bind(p.risk_appetite)
    .bind(p.investment_horizon)
    .bind(p.financial_knowledge)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

// ── Net Worth Snapshot ────────────────────────────────────────────────────────

pub async fn upsert_net_worth_snapshot(
    pool: &PgPool,
    user_id: Uuid,
    total_assets: Decimal,
    total_liabilities: Decimal,
    breakdown: Option<serde_json::Value>,
) -> Result<(), AppError> {
    sqlx::query(
        r#"
        INSERT INTO net_worth_snapshots (user_id, snapshot_date, total_assets, total_liabilities, breakdown)
        VALUES ($1, CURRENT_DATE, $2, $3, $4)
        ON CONFLICT (user_id, snapshot_date) DO UPDATE SET
            total_assets      = EXCLUDED.total_assets,
            total_liabilities = EXCLUDED.total_liabilities,
            breakdown         = EXCLUDED.breakdown
        "#,
    )
    .bind(user_id)
    .bind(total_assets)
    .bind(total_liabilities)
    .bind(breakdown)
    .execute(pool)
    .await
    .map(|_| ())
    .map_err(AppError::from)
}

#[allow(dead_code)]
pub async fn get_latest_net_worth(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Option<DbNetWorthSnapshot>, AppError> {
    sqlx::query_as::<_, DbNetWorthSnapshot>(
        r#"
        SELECT id, user_id, snapshot_date, total_assets, total_liabilities, net_worth, breakdown, created_at
        FROM net_worth_snapshots
        WHERE user_id = $1
        ORDER BY snapshot_date DESC
        LIMIT 1
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_networth_history(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<DbNetWorthSnapshot>, AppError> {
    sqlx::query_as::<_, DbNetWorthSnapshot>(
        r#"
        SELECT id, user_id, snapshot_date, total_assets, total_liabilities, net_worth, breakdown, created_at
        FROM net_worth_snapshots
        WHERE user_id = $1
        ORDER BY snapshot_date DESC
        LIMIT 24
        "#,
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

#[derive(Debug, Clone, sqlx::FromRow)]
#[allow(dead_code)]
pub struct DbNetWorthSnapshot {
    pub id: Uuid,
    pub user_id: Uuid,
    pub snapshot_date: NaiveDate,
    pub total_assets: Decimal,
    pub total_liabilities: Decimal,
    pub net_worth: Decimal,
    pub breakdown: Option<JsonValue>,
    pub created_at: DateTime<Utc>,
}

// ── Bank Accounts ─────────────────────────────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
#[allow(dead_code)]
pub struct DbBankAccount {
    pub id: Uuid,
    pub user_id: Uuid,
    pub account_name: String,
    pub bank_name: Option<String>,
    pub account_type: Option<String>,
    pub masked_account: Option<String>,
    pub balance: Decimal,
    pub interest_rate: Option<Decimal>,
    pub maturity_date: Option<NaiveDate>,
    pub is_primary: bool,
    pub is_manual: bool,
    pub last_synced_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub struct CreateBankAccountParams {
    pub account_name: String,
    pub bank_name: Option<String>,
    pub account_type: Option<String>,
    pub masked_account: Option<String>,
    pub balance: Decimal,
    pub interest_rate: Option<Decimal>,
    pub maturity_date: Option<NaiveDate>,
    pub is_primary: bool,
}

pub struct UpdateBankAccountParams {
    pub account_name: Option<String>,
    pub bank_name: Option<String>,
    pub account_type: Option<String>,
    pub masked_account: Option<String>,
    pub balance: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub maturity_date: Option<NaiveDate>,
    pub is_primary: Option<bool>,
}

pub async fn get_accounts(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<DbBankAccount>, AppError> {
    sqlx::query_as::<_, DbBankAccount>(
        r#"
        SELECT id, user_id, account_name, bank_name, account_type, masked_account,
               balance, interest_rate, maturity_date, is_primary, is_manual,
               last_synced_at, created_at, updated_at
        FROM bank_accounts
        WHERE user_id = $1
        ORDER BY is_primary DESC, created_at ASC
        "#,
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn create_account(
    pool: &PgPool,
    user_id: Uuid,
    p: CreateBankAccountParams,
) -> Result<DbBankAccount, AppError> {
    sqlx::query_as::<_, DbBankAccount>(
        r#"
        INSERT INTO bank_accounts (
            user_id, account_name, bank_name, account_type, masked_account,
            balance, interest_rate, maturity_date, is_primary
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id, user_id, account_name, bank_name, account_type, masked_account,
                  balance, interest_rate, maturity_date, is_primary, is_manual,
                  last_synced_at, created_at, updated_at
        "#,
    )
    .bind(user_id)
    .bind(&p.account_name)
    .bind(p.bank_name)
    .bind(p.account_type)
    .bind(p.masked_account)
    .bind(p.balance)
    .bind(p.interest_rate)
    .bind(p.maturity_date)
    .bind(p.is_primary)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

pub async fn update_account(
    pool: &PgPool,
    id: Uuid,
    user_id: Uuid,
    p: UpdateBankAccountParams,
) -> Result<DbBankAccount, AppError> {
    sqlx::query_as::<_, DbBankAccount>(
        r#"
        UPDATE bank_accounts SET
            account_name   = COALESCE($1, account_name),
            bank_name      = COALESCE($2, bank_name),
            account_type   = COALESCE($3, account_type),
            masked_account = COALESCE($4, masked_account),
            balance        = COALESCE($5, balance),
            interest_rate  = COALESCE($6, interest_rate),
            maturity_date  = COALESCE($7, maturity_date),
            is_primary     = COALESCE($8, is_primary),
            updated_at     = NOW()
        WHERE id = $9 AND user_id = $10
        RETURNING id, user_id, account_name, bank_name, account_type, masked_account,
                  balance, interest_rate, maturity_date, is_primary, is_manual,
                  last_synced_at, created_at, updated_at
        "#,
    )
    .bind(p.account_name)
    .bind(p.bank_name)
    .bind(p.account_type)
    .bind(p.masked_account)
    .bind(p.balance)
    .bind(p.interest_rate)
    .bind(p.maturity_date)
    .bind(p.is_primary)
    .bind(id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

pub async fn delete_account(pool: &PgPool, id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    let rows = sqlx::query(
        "DELETE FROM bank_accounts WHERE id = $1 AND user_id = $2",
    )
    .bind(id)
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?
    .rows_affected();

    if rows == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

pub async fn sum_bank_accounts(pool: &PgPool, user_id: Uuid) -> Result<Decimal, AppError> {
    let row: (Decimal,) = sqlx::query_as(
        "SELECT COALESCE(SUM(balance), 0) FROM bank_accounts WHERE user_id = $1",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row.0)
}

// ── Investments ───────────────────────────────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
#[allow(dead_code)]
pub struct DbInvestment {
    pub id: Uuid,
    pub user_id: Uuid,
    pub investment_type: String,
    pub instrument_name: String,
    pub instrument_code: Option<String>,
    pub units: Option<Decimal>,
    pub purchase_price: Option<Decimal>,
    pub current_price: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub current_value: Decimal,
    pub invested_amount: Decimal,
    pub returns_percent: Option<Decimal>,
    pub returns_amount: Decimal,
    pub is_sip: bool,
    pub sip_amount: Option<Decimal>,
    pub sip_date: Option<i32>,
    pub is_manual: bool,
    pub last_updated: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

pub struct CreateInvestmentParams {
    pub investment_type: String,
    pub instrument_name: String,
    pub instrument_code: Option<String>,
    pub units: Option<Decimal>,
    pub purchase_price: Option<Decimal>,
    pub current_price: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub current_value: Decimal,
    pub invested_amount: Decimal,
    pub returns_percent: Option<Decimal>,
    pub is_sip: bool,
    pub sip_amount: Option<Decimal>,
    pub sip_date: Option<i32>,
}

pub struct UpdateInvestmentParams {
    pub current_price: Option<Decimal>,
    pub units: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub invested_amount: Option<Decimal>,
    pub is_sip: Option<bool>,
    pub sip_amount: Option<Decimal>,
    pub sip_date: Option<i32>,
}

const INVESTMENT_COLS: &str = r#"
    id, user_id, investment_type, instrument_name, instrument_code,
    units, purchase_price, current_price, purchase_date,
    current_value, invested_amount, returns_percent, returns_amount,
    is_sip, sip_amount, sip_date, is_manual, last_updated, created_at
"#;

pub async fn get_investments(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<DbInvestment>, AppError> {
    sqlx::query_as::<_, DbInvestment>(&format!(
        "SELECT {INVESTMENT_COLS} FROM investments WHERE user_id = $1 ORDER BY created_at DESC"
    ))
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn create_investment(
    pool: &PgPool,
    user_id: Uuid,
    p: CreateInvestmentParams,
) -> Result<DbInvestment, AppError> {
    sqlx::query_as::<_, DbInvestment>(&format!(
        r#"
        INSERT INTO investments (
            user_id, investment_type, instrument_name, instrument_code,
            units, purchase_price, current_price, purchase_date,
            current_value, invested_amount, returns_percent,
            is_sip, sip_amount, sip_date
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING {INVESTMENT_COLS}
        "#
    ))
    .bind(user_id)
    .bind(&p.investment_type)
    .bind(&p.instrument_name)
    .bind(p.instrument_code)
    .bind(p.units)
    .bind(p.purchase_price)
    .bind(p.current_price)
    .bind(p.purchase_date)
    .bind(p.current_value)
    .bind(p.invested_amount)
    .bind(p.returns_percent)
    .bind(p.is_sip)
    .bind(p.sip_amount)
    .bind(p.sip_date)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

pub async fn update_investment(
    pool: &PgPool,
    id: Uuid,
    user_id: Uuid,
    p: UpdateInvestmentParams,
) -> Result<DbInvestment, AppError> {
    sqlx::query_as::<_, DbInvestment>(&format!(
        r#"
        UPDATE investments SET
            current_price   = COALESCE($1, current_price),
            units           = COALESCE($2, units),
            current_value   = COALESCE($3, current_value),
            invested_amount = COALESCE($4, invested_amount),
            returns_percent = CASE
                WHEN COALESCE($4, invested_amount) = 0 THEN NULL
                ELSE (COALESCE($3, current_value) - COALESCE($4, invested_amount))
                     / COALESCE($4, invested_amount) * 100
            END,
            is_sip          = COALESCE($5, is_sip),
            sip_amount      = COALESCE($6, sip_amount),
            sip_date        = COALESCE($7, sip_date),
            last_updated    = NOW()
        WHERE id = $8 AND user_id = $9
        RETURNING {INVESTMENT_COLS}
        "#
    ))
    .bind(p.current_price)
    .bind(p.units)
    .bind(p.current_value)
    .bind(p.invested_amount)
    .bind(p.is_sip)
    .bind(p.sip_amount)
    .bind(p.sip_date)
    .bind(id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

pub async fn delete_investment(pool: &PgPool, id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    let rows = sqlx::query("DELETE FROM investments WHERE id = $1 AND user_id = $2")
        .bind(id)
        .bind(user_id)
        .execute(pool)
        .await
        .map_err(AppError::from)?
        .rows_affected();

    if rows == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

pub async fn sum_investments(pool: &PgPool, user_id: Uuid) -> Result<Decimal, AppError> {
    let row: (Decimal,) = sqlx::query_as(
        "SELECT COALESCE(SUM(current_value), 0) FROM investments WHERE user_id = $1",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row.0)
}

#[derive(Debug, sqlx::FromRow)]
pub struct InvestmentTypeSummary {
    pub investment_type: String,
    pub total_invested: Decimal,
    pub total_current: Decimal,
}

pub async fn get_investment_type_sums(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<InvestmentTypeSummary>, AppError> {
    sqlx::query_as::<_, InvestmentTypeSummary>(
        r#"
        SELECT investment_type,
               COALESCE(SUM(invested_amount), 0) AS total_invested,
               COALESCE(SUM(current_value), 0)   AS total_current
        FROM investments
        WHERE user_id = $1
        GROUP BY investment_type
        ORDER BY total_current DESC
        "#,
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

// ── Properties ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
#[allow(dead_code)]
pub struct DbProperty {
    pub id: Uuid,
    pub user_id: Uuid,
    pub property_type: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub purchase_price: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub loan_outstanding: Decimal,
    pub is_rented: bool,
    pub monthly_rent: Option<Decimal>,
    pub created_at: DateTime<Utc>,
}

pub struct CreatePropertyParams {
    pub property_type: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub purchase_price: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub loan_outstanding: Decimal,
    pub is_rented: bool,
    pub monthly_rent: Option<Decimal>,
}

pub struct UpdatePropertyParams {
    pub property_type: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub purchase_price: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub loan_outstanding: Option<Decimal>,
    pub is_rented: Option<bool>,
    pub monthly_rent: Option<Decimal>,
}

pub async fn get_properties(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<DbProperty>, AppError> {
    sqlx::query_as::<_, DbProperty>(
        r#"
        SELECT id, user_id, property_type, address, city, purchase_price,
               current_value, purchase_date, loan_outstanding, is_rented, monthly_rent, created_at
        FROM properties
        WHERE user_id = $1
        ORDER BY created_at DESC
        "#,
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn create_property(
    pool: &PgPool,
    user_id: Uuid,
    p: CreatePropertyParams,
) -> Result<DbProperty, AppError> {
    sqlx::query_as::<_, DbProperty>(
        r#"
        INSERT INTO properties (
            user_id, property_type, address, city, purchase_price,
            current_value, purchase_date, loan_outstanding, is_rented, monthly_rent
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id, user_id, property_type, address, city, purchase_price,
                  current_value, purchase_date, loan_outstanding, is_rented, monthly_rent, created_at
        "#,
    )
    .bind(user_id)
    .bind(p.property_type)
    .bind(p.address)
    .bind(p.city)
    .bind(p.purchase_price)
    .bind(p.current_value)
    .bind(p.purchase_date)
    .bind(p.loan_outstanding)
    .bind(p.is_rented)
    .bind(p.monthly_rent)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

pub async fn update_property(
    pool: &PgPool,
    id: Uuid,
    user_id: Uuid,
    p: UpdatePropertyParams,
) -> Result<DbProperty, AppError> {
    sqlx::query_as::<_, DbProperty>(
        r#"
        UPDATE properties SET
            property_type    = COALESCE($1, property_type),
            address          = COALESCE($2, address),
            city             = COALESCE($3, city),
            purchase_price   = COALESCE($4, purchase_price),
            current_value    = COALESCE($5, current_value),
            purchase_date    = COALESCE($6, purchase_date),
            loan_outstanding = COALESCE($7, loan_outstanding),
            is_rented        = COALESCE($8, is_rented),
            monthly_rent     = COALESCE($9, monthly_rent)
        WHERE id = $10 AND user_id = $11
        RETURNING id, user_id, property_type, address, city, purchase_price,
                  current_value, purchase_date, loan_outstanding, is_rented, monthly_rent, created_at
        "#,
    )
    .bind(p.property_type)
    .bind(p.address)
    .bind(p.city)
    .bind(p.purchase_price)
    .bind(p.current_value)
    .bind(p.purchase_date)
    .bind(p.loan_outstanding)
    .bind(p.is_rented)
    .bind(p.monthly_rent)
    .bind(id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

pub async fn delete_property(pool: &PgPool, id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    let rows = sqlx::query("DELETE FROM properties WHERE id = $1 AND user_id = $2")
        .bind(id)
        .bind(user_id)
        .execute(pool)
        .await
        .map_err(AppError::from)?
        .rows_affected();

    if rows == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

pub async fn sum_properties(pool: &PgPool, user_id: Uuid) -> Result<Decimal, AppError> {
    let row: (Decimal,) = sqlx::query_as(
        "SELECT COALESCE(SUM(current_value), 0) FROM properties WHERE user_id = $1",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row.0)
}

// ── Loans ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
#[allow(dead_code)]
pub struct DbLoan {
    pub id: Uuid,
    pub user_id: Uuid,
    pub loan_type: String,
    pub lender_name: Option<String>,
    pub principal_amount: Option<Decimal>,
    pub outstanding_amount: Option<Decimal>,
    pub emi_amount: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
    pub emi_date: Option<i32>,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub struct CreateLoanParams {
    pub loan_type: String,
    pub lender_name: Option<String>,
    pub principal_amount: Option<Decimal>,
    pub outstanding_amount: Option<Decimal>,
    pub emi_amount: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
    pub emi_date: Option<i32>,
}

pub struct UpdateLoanParams {
    pub lender_name: Option<String>,
    pub outstanding_amount: Option<Decimal>,
    pub emi_amount: Option<Decimal>,
    pub interest_rate: Option<Decimal>,
    pub end_date: Option<NaiveDate>,
    pub emi_date: Option<i32>,
    pub is_active: Option<bool>,
}

const LOAN_COLS: &str = r#"
    id, user_id, loan_type, lender_name, principal_amount, outstanding_amount,
    emi_amount, interest_rate, start_date, end_date, emi_date, is_active, created_at, updated_at
"#;

pub async fn get_loans(pool: &PgPool, user_id: Uuid) -> Result<Vec<DbLoan>, AppError> {
    sqlx::query_as::<_, DbLoan>(&format!(
        "SELECT {LOAN_COLS} FROM loans WHERE user_id = $1 ORDER BY is_active DESC, created_at DESC"
    ))
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn create_loan(
    pool: &PgPool,
    user_id: Uuid,
    p: CreateLoanParams,
) -> Result<DbLoan, AppError> {
    sqlx::query_as::<_, DbLoan>(&format!(
        r#"
        INSERT INTO loans (
            user_id, loan_type, lender_name, principal_amount, outstanding_amount,
            emi_amount, interest_rate, start_date, end_date, emi_date
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING {LOAN_COLS}
        "#
    ))
    .bind(user_id)
    .bind(&p.loan_type)
    .bind(p.lender_name)
    .bind(p.principal_amount)
    .bind(p.outstanding_amount)
    .bind(p.emi_amount)
    .bind(p.interest_rate)
    .bind(p.start_date)
    .bind(p.end_date)
    .bind(p.emi_date)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

pub async fn update_loan(
    pool: &PgPool,
    id: Uuid,
    user_id: Uuid,
    p: UpdateLoanParams,
) -> Result<DbLoan, AppError> {
    sqlx::query_as::<_, DbLoan>(&format!(
        r#"
        UPDATE loans SET
            lender_name        = COALESCE($1, lender_name),
            outstanding_amount = COALESCE($2, outstanding_amount),
            emi_amount         = COALESCE($3, emi_amount),
            interest_rate      = COALESCE($4, interest_rate),
            end_date           = COALESCE($5, end_date),
            emi_date           = COALESCE($6, emi_date),
            is_active          = COALESCE($7, is_active),
            updated_at         = NOW()
        WHERE id = $8 AND user_id = $9
        RETURNING {LOAN_COLS}
        "#
    ))
    .bind(p.lender_name)
    .bind(p.outstanding_amount)
    .bind(p.emi_amount)
    .bind(p.interest_rate)
    .bind(p.end_date)
    .bind(p.emi_date)
    .bind(p.is_active)
    .bind(id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

pub async fn delete_loan(pool: &PgPool, id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    let rows = sqlx::query("DELETE FROM loans WHERE id = $1 AND user_id = $2")
        .bind(id)
        .bind(user_id)
        .execute(pool)
        .await
        .map_err(AppError::from)?
        .rows_affected();

    if rows == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

pub async fn sum_loans(pool: &PgPool, user_id: Uuid) -> Result<Decimal, AppError> {
    let row: (Decimal,) = sqlx::query_as(
        "SELECT COALESCE(SUM(outstanding_amount), 0) FROM loans WHERE user_id = $1 AND is_active = TRUE",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row.0)
}

pub async fn get_monthly_income(pool: &PgPool, user_id: Uuid) -> Result<Option<Decimal>, AppError> {
    let row: Option<(Option<Decimal>,)> = sqlx::query_as(
        "SELECT monthly_income FROM financial_profiles WHERE user_id = $1",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row.and_then(|(v,)| v))
}

pub async fn get_risk_appetite(pool: &PgPool, user_id: Uuid) -> Result<Option<String>, AppError> {
    let row: Option<(Option<String>,)> = sqlx::query_as(
        "SELECT risk_appetite FROM financial_profiles WHERE user_id = $1",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row.and_then(|(v,)| v))
}

// ── Goals ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
#[allow(dead_code)]
pub struct DbGoal {
    pub id: Uuid,
    pub user_id: Uuid,
    pub goal_name: String,
    pub goal_type: Option<String>,
    pub target_amount: Decimal,
    pub current_amount: Decimal,
    pub target_date: Option<NaiveDate>,
    pub priority: i32,
    pub status: String,
    pub monthly_required: Option<Decimal>,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub struct CreateGoalParams {
    pub goal_name: String,
    pub goal_type: Option<String>,
    pub target_amount: Decimal,
    pub target_date: Option<NaiveDate>,
    pub priority: i32,
    pub notes: Option<String>,
    pub monthly_required: Option<Decimal>,
}

pub struct UpdateGoalParams {
    pub goal_name: Option<String>,
    pub goal_type: Option<String>,
    pub target_amount: Option<Decimal>,
    pub target_date: Option<NaiveDate>,
    pub priority: Option<i32>,
    pub status: Option<String>,
    pub notes: Option<String>,
    pub monthly_required: Option<Decimal>,
}

const GOAL_COLS: &str = r#"
    id, user_id, goal_name, goal_type, target_amount, current_amount,
    target_date, priority, status, monthly_required, notes, created_at, updated_at
"#;

pub async fn get_goals(pool: &PgPool, user_id: Uuid) -> Result<Vec<DbGoal>, AppError> {
    sqlx::query_as::<_, DbGoal>(&format!(
        "SELECT {GOAL_COLS} FROM financial_goals WHERE user_id = $1 ORDER BY priority ASC, created_at DESC"
    ))
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_goal(pool: &PgPool, id: Uuid, user_id: Uuid) -> Result<Option<DbGoal>, AppError> {
    sqlx::query_as::<_, DbGoal>(&format!(
        "SELECT {GOAL_COLS} FROM financial_goals WHERE id = $1 AND user_id = $2"
    ))
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn create_goal(
    pool: &PgPool,
    user_id: Uuid,
    p: CreateGoalParams,
) -> Result<DbGoal, AppError> {
    sqlx::query_as::<_, DbGoal>(&format!(
        r#"
        INSERT INTO financial_goals (
            user_id, goal_name, goal_type, target_amount, target_date,
            priority, notes, monthly_required
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING {GOAL_COLS}
        "#
    ))
    .bind(user_id)
    .bind(&p.goal_name)
    .bind(p.goal_type)
    .bind(p.target_amount)
    .bind(p.target_date)
    .bind(p.priority)
    .bind(p.notes)
    .bind(p.monthly_required)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

pub async fn update_goal(
    pool: &PgPool,
    id: Uuid,
    user_id: Uuid,
    p: UpdateGoalParams,
) -> Result<DbGoal, AppError> {
    sqlx::query_as::<_, DbGoal>(&format!(
        r#"
        UPDATE financial_goals SET
            goal_name        = COALESCE($1, goal_name),
            goal_type        = COALESCE($2, goal_type),
            target_amount    = COALESCE($3, target_amount),
            target_date      = COALESCE($4, target_date),
            priority         = COALESCE($5, priority),
            status           = COALESCE($6, status),
            notes            = COALESCE($7, notes),
            monthly_required = COALESCE($8, monthly_required),
            updated_at       = NOW()
        WHERE id = $9 AND user_id = $10
        RETURNING {GOAL_COLS}
        "#
    ))
    .bind(p.goal_name)
    .bind(p.goal_type)
    .bind(p.target_amount)
    .bind(p.target_date)
    .bind(p.priority)
    .bind(p.status)
    .bind(p.notes)
    .bind(p.monthly_required)
    .bind(id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })
}

pub async fn delete_goal(pool: &PgPool, id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    let rows = sqlx::query("DELETE FROM financial_goals WHERE id = $1 AND user_id = $2")
        .bind(id)
        .bind(user_id)
        .execute(pool)
        .await
        .map_err(AppError::from)?
        .rows_affected();

    if rows == 0 {
        return Err(AppError::NotFound);
    }
    Ok(())
}

/// Inserts a contribution and atomically adds it to goal.current_amount.
/// Returns the updated goal.
pub async fn add_contribution(
    pool: &PgPool,
    goal_id: Uuid,
    user_id: Uuid,
    amount: Decimal,
    contribution_date: NaiveDate,
    notes: Option<String>,
) -> Result<DbGoal, AppError> {
    let mut tx = pool.begin().await.map_err(AppError::from)?;

    sqlx::query(
        r#"
        INSERT INTO goal_contributions (goal_id, user_id, amount, contribution_date, notes)
        SELECT id, $2, $3, $4, $5
        FROM financial_goals
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(goal_id)
    .bind(user_id)
    .bind(amount)
    .bind(contribution_date)
    .bind(notes)
    .execute(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })?;

    let goal = sqlx::query_as::<_, DbGoal>(&format!(
        r#"
        UPDATE financial_goals SET
            current_amount = current_amount + $1,
            status = CASE
                WHEN current_amount + $1 >= target_amount THEN 'achieved'
                ELSE status
            END,
            updated_at = NOW()
        WHERE id = $2 AND user_id = $3
        RETURNING {GOAL_COLS}
        "#
    ))
    .bind(amount)
    .bind(goal_id)
    .bind(user_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::RowNotFound => AppError::NotFound,
        other => AppError::Database(other),
    })?;

    tx.commit().await.map_err(AppError::from)?;
    Ok(goal)
}

// ── Goal contribution history ─────────────────────────────────────────────────

#[derive(Debug, sqlx::FromRow)]
pub struct DbMonthlyContribution {
    pub month: String,
    pub amount: Decimal,
}

pub async fn get_contribution_history(
    pool: &PgPool,
    goal_id: Uuid,
    user_id: Uuid,
) -> Result<Vec<DbMonthlyContribution>, AppError> {
    sqlx::query_as::<_, DbMonthlyContribution>(
        r#"
        SELECT TO_CHAR(contribution_date, 'YYYY-MM') AS month,
               SUM(amount) AS amount
        FROM goal_contributions
        WHERE goal_id = $1 AND user_id = $2
        GROUP BY month
        ORDER BY month DESC
        LIMIT 24
        "#,
    )
    .bind(goal_id)
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_avg_monthly_contribution(
    pool: &PgPool,
    goal_id: Uuid,
    user_id: Uuid,
) -> Result<Decimal, AppError> {
    let row: (Option<Decimal>,) = sqlx::query_as(
        r#"
        SELECT AVG(monthly_total)
        FROM (
            SELECT SUM(amount) AS monthly_total
            FROM goal_contributions
            WHERE goal_id = $1 AND user_id = $2
              AND contribution_date >= CURRENT_DATE - INTERVAL '6 months'
            GROUP BY DATE_TRUNC('month', contribution_date::TIMESTAMPTZ)
        ) sub
        "#,
    )
    .bind(goal_id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row.0.unwrap_or(Decimal::ZERO))
}

// ── Notifications ─────────────────────────────────────────────────────────────

#[derive(Debug, sqlx::FromRow, serde::Serialize)]
pub struct DbNotification {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub body: String,
    #[sqlx(rename = "type")]
    pub notification_type: String,
    pub is_read: bool,
    pub metadata: Option<JsonValue>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, sqlx::FromRow, serde::Serialize)]
pub struct DbNotificationPrefs {
    pub goal_milestones: bool,
    pub logins: bool,
    pub payments: bool,
    pub recommendations: bool,
    pub market_alerts: bool,
}

pub async fn get_notifications(
    pool: &PgPool,
    user_id: Uuid,
    limit: i64,
    offset: i64,
) -> Result<Vec<DbNotification>, AppError> {
    sqlx::query_as::<_, DbNotification>(
        r#"
        SELECT id, user_id, title, body, type, is_read, metadata, created_at
        FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
        "#,
    )
    .bind(user_id)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn mark_notification_read(
    pool: &PgPool,
    notification_id: Uuid,
    user_id: Uuid,
) -> Result<bool, AppError> {
    let rows = sqlx::query(
        "UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2",
    )
    .bind(notification_id)
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(rows.rows_affected() > 0)
}

pub async fn mark_all_notifications_read(pool: &PgPool, user_id: Uuid) -> Result<u64, AppError> {
    let rows = sqlx::query(
        "UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(rows.rows_affected())
}

pub async fn get_notification_prefs(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Option<DbNotificationPrefs>, AppError> {
    sqlx::query_as::<_, DbNotificationPrefs>(
        r#"
        SELECT goal_milestones, logins, payments, recommendations, market_alerts
        FROM notification_preferences
        WHERE user_id = $1
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn upsert_notification_prefs(
    pool: &PgPool,
    user_id: Uuid,
    goal_milestones: bool,
    logins: bool,
    payments: bool,
    recommendations: bool,
    market_alerts: bool,
) -> Result<DbNotificationPrefs, AppError> {
    sqlx::query_as::<_, DbNotificationPrefs>(
        r#"
        INSERT INTO notification_preferences
            (user_id, goal_milestones, logins, payments, recommendations, market_alerts)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (user_id) DO UPDATE SET
            goal_milestones = EXCLUDED.goal_milestones,
            logins          = EXCLUDED.logins,
            payments        = EXCLUDED.payments,
            recommendations = EXCLUDED.recommendations,
            market_alerts   = EXCLUDED.market_alerts,
            updated_at      = NOW()
        RETURNING goal_milestones, logins, payments, recommendations, market_alerts
        "#,
    )
    .bind(user_id)
    .bind(goal_milestones)
    .bind(logins)
    .bind(payments)
    .bind(recommendations)
    .bind(market_alerts)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)
}

// ── Subscriptions ─────────────────────────────────────────────────────────────

#[derive(Debug, sqlx::FromRow, serde::Serialize, Clone)]
pub struct DbPlan {
    pub id: Uuid,
    pub plan_name: String,
    pub price_monthly: Option<Decimal>,
    pub price_yearly: Option<Decimal>,
    pub features: JsonValue,
    pub is_active: bool,
}

#[derive(Debug, sqlx::FromRow, serde::Serialize)]
pub struct DbSubscription {
    pub id: Uuid,
    pub user_id: Uuid,
    pub plan_id: Uuid,
    pub plan_name: String,
    pub status: String,
    pub started_at: DateTime<Utc>,
    pub expires_at: Option<DateTime<Utc>>,
    pub auto_renew: bool,
    pub payment_method: Option<String>,
    pub cashfree_sub_id: Option<String>,
    pub features: JsonValue,
}

#[derive(Debug, sqlx::FromRow, serde::Serialize)]
pub struct DbPaymentTransaction {
    pub id: Uuid,
    pub user_id: Uuid,
    pub subscription_id: Option<Uuid>,
    pub amount: Decimal,
    pub currency: String,
    pub status: Option<String>,
    pub payment_gateway: Option<String>,
    pub gateway_order_id: Option<String>,
    pub gateway_payment_id: Option<String>,
    pub created_at: DateTime<Utc>,
}

pub async fn list_plans(pool: &PgPool) -> Result<Vec<DbPlan>, AppError> {
    sqlx::query_as::<_, DbPlan>(
        "SELECT id, plan_name, price_monthly, price_yearly, features, is_active
         FROM subscription_plans WHERE is_active = TRUE ORDER BY price_monthly ASC NULLS FIRST",
    )
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_plan_by_name(pool: &PgPool, plan_name: &str) -> Result<Option<DbPlan>, AppError> {
    sqlx::query_as::<_, DbPlan>(
        "SELECT id, plan_name, price_monthly, price_yearly, features, is_active
         FROM subscription_plans WHERE plan_name = $1 AND is_active = TRUE",
    )
    .bind(plan_name)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_current_subscription(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Option<DbSubscription>, AppError> {
    sqlx::query_as::<_, DbSubscription>(
        r#"
        SELECT us.id, us.user_id, us.plan_id, sp.plan_name, us.status,
               us.started_at, us.expires_at, us.auto_renew,
               us.payment_method, us.cashfree_sub_id, sp.features
        FROM user_subscriptions us
        JOIN subscription_plans sp ON sp.id = us.plan_id
        WHERE us.user_id = $1 AND us.status = 'active'
        ORDER BY us.created_at DESC
        LIMIT 1
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn create_subscription(
    pool: &PgPool,
    user_id: Uuid,
    plan_id: Uuid,
    expires_at: Option<DateTime<Utc>>,
    payment_method: Option<&str>,
    cashfree_sub_id: Option<&str>,
) -> Result<Uuid, AppError> {
    let row = sqlx::query_scalar::<_, Uuid>(
        r#"
        INSERT INTO user_subscriptions (user_id, plan_id, status, started_at, expires_at,
                                        payment_method, cashfree_sub_id)
        VALUES ($1, $2, 'active', NOW(), $3, $4, $5)
        RETURNING id
        "#,
    )
    .bind(user_id)
    .bind(plan_id)
    .bind(expires_at)
    .bind(payment_method)
    .bind(cashfree_sub_id)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row)
}

pub async fn cancel_subscription(
    pool: &PgPool,
    user_id: Uuid,
    subscription_id: Uuid,
) -> Result<bool, AppError> {
    let rows = sqlx::query(
        "UPDATE user_subscriptions SET status = 'cancelled', auto_renew = FALSE
         WHERE id = $1 AND user_id = $2 AND status = 'active'",
    )
    .bind(subscription_id)
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(rows.rows_affected() > 0)
}

pub async fn deactivate_old_subscriptions(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE user_subscriptions SET status = 'expired'
         WHERE user_id = $1 AND status = 'active'",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(AppError::from)?;
    Ok(())
}

pub async fn update_user_subscription_tier(
    pool: &PgPool,
    user_id: Uuid,
    tier: &str,
) -> Result<(), AppError> {
    sqlx::query("UPDATE users SET subscription_tier = $1 WHERE id = $2")
        .bind(tier)
        .bind(user_id)
        .execute(pool)
        .await
        .map_err(AppError::from)?;
    Ok(())
}

pub async fn create_payment_transaction(
    pool: &PgPool,
    user_id: Uuid,
    subscription_id: Option<Uuid>,
    amount: Decimal,
    gateway_order_id: &str,
) -> Result<Uuid, AppError> {
    let row = sqlx::query_scalar::<_, Uuid>(
        r#"
        INSERT INTO payment_transactions
            (user_id, subscription_id, amount, status, payment_gateway, gateway_order_id)
        VALUES ($1, $2, $3, 'pending', 'cashfree', $4)
        RETURNING id
        "#,
    )
    .bind(user_id)
    .bind(subscription_id)
    .bind(amount)
    .bind(gateway_order_id)
    .fetch_one(pool)
    .await
    .map_err(AppError::from)?;
    Ok(row)
}

pub async fn update_payment_transaction(
    pool: &PgPool,
    gateway_order_id: &str,
    status: &str,
    gateway_payment_id: Option<&str>,
) -> Result<Option<DbPaymentTransaction>, AppError> {
    sqlx::query_as::<_, DbPaymentTransaction>(
        r#"
        UPDATE payment_transactions
        SET status = $2, gateway_payment_id = $3
        WHERE gateway_order_id = $1
        RETURNING id, user_id, subscription_id, amount, currency, status,
                  payment_gateway, gateway_order_id, gateway_payment_id, created_at
        "#,
    )
    .bind(gateway_order_id)
    .bind(status)
    .bind(gateway_payment_id)
    .fetch_optional(pool)
    .await
    .map_err(AppError::from)
}

pub async fn get_invoices(
    pool: &PgPool,
    user_id: Uuid,
    limit: i64,
) -> Result<Vec<DbPaymentTransaction>, AppError> {
    sqlx::query_as::<_, DbPaymentTransaction>(
        r#"
        SELECT id, user_id, subscription_id, amount, currency, status,
               payment_gateway, gateway_order_id, gateway_payment_id, created_at
        FROM payment_transactions
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT $2
        "#,
    )
    .bind(user_id)
    .bind(limit)
    .fetch_all(pool)
    .await
    .map_err(AppError::from)
}
