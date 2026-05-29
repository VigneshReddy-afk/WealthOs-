-- WealthOS Initial Schema
-- Migration: 001_initial_schema
-- Applies the complete production schema.

-- ============================================
-- USERS & AUTHENTICATION
-- ============================================

CREATE TABLE users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone               VARCHAR(15) UNIQUE,
    email               VARCHAR(255) UNIQUE,
    full_name           VARCHAR(255) NOT NULL,
    avatar_url          TEXT,
    date_of_birth       DATE,
    gender              VARCHAR(20),
    pan_number          VARCHAR(10),
    aadhaar_last4       VARCHAR(4),
    is_verified         BOOLEAN NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    kyc_status          VARCHAR(20) NOT NULL DEFAULT 'pending',
    subscription_tier   VARCHAR(20) NOT NULL DEFAULT 'free',
    preferred_language  VARCHAR(10) NOT NULL DEFAULT 'en',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at       TIMESTAMPTZ,
    CONSTRAINT chk_users_kyc_status
        CHECK (kyc_status IN ('pending', 'submitted', 'verified', 'rejected')),
    CONSTRAINT chk_users_subscription_tier
        CHECK (subscription_tier IN ('free', 'pro', 'enterprise')),
    CONSTRAINT chk_users_phone_or_email
        CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

CREATE TABLE user_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token   TEXT NOT NULL UNIQUE,
    device_id       VARCHAR(255),
    device_type     VARCHAR(50),
    ip_address      INET,
    user_agent      TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_sessions_device_type
        CHECK (device_type IN ('ios', 'android', 'web'))
);

CREATE TABLE oauth_providers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        VARCHAR(50) NOT NULL,
    provider_uid    VARCHAR(255) NOT NULL,
    access_token    TEXT,
    refresh_token   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(provider, provider_uid),
    CONSTRAINT chk_oauth_provider CHECK (provider IN ('google', 'apple'))
);

CREATE TABLE otp_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    identifier      VARCHAR(255) NOT NULL,
    otp_hash        TEXT NOT NULL,
    purpose         VARCHAR(50) NOT NULL,
    attempts        INTEGER NOT NULL DEFAULT 0,
    expires_at      TIMESTAMPTZ NOT NULL,
    used_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_otp_purpose CHECK (purpose IN ('login', 'register', 'reset_pin', 'verify'))
);

-- ============================================
-- FINANCIAL PROFILE
-- ============================================

CREATE TABLE financial_profiles (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    monthly_income          DECIMAL(15,2),
    income_type             VARCHAR(50),
    employer_name           VARCHAR(255),
    job_title               VARCHAR(255),
    industry                VARCHAR(100),
    years_of_experience     INTEGER,
    city                    VARCHAR(100),
    state                   VARCHAR(100),
    monthly_expenses        DECIMAL(15,2),
    existing_emi            DECIMAL(15,2),
    dependents              INTEGER NOT NULL DEFAULT 0,
    risk_appetite           VARCHAR(20),
    investment_horizon      VARCHAR(20),
    financial_knowledge     VARCHAR(20),
    onboarding_completed    BOOLEAN NOT NULL DEFAULT FALSE,
    last_updated            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_fp_income_type
        CHECK (income_type IN ('salaried', 'self_employed', 'business', 'freelance')),
    CONSTRAINT chk_fp_risk_appetite
        CHECK (risk_appetite IN ('conservative', 'moderate', 'aggressive')),
    CONSTRAINT chk_fp_investment_horizon
        CHECK (investment_horizon IN ('short', 'medium', 'long')),
    CONSTRAINT chk_fp_financial_knowledge
        CHECK (financial_knowledge IN ('beginner', 'intermediate', 'advanced'))
);

CREATE TABLE net_worth_snapshots (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    snapshot_date       DATE NOT NULL,
    total_assets        DECIMAL(15,2) NOT NULL DEFAULT 0,
    total_liabilities   DECIMAL(15,2) NOT NULL DEFAULT 0,
    net_worth           DECIMAL(15,2) GENERATED ALWAYS AS (total_assets - total_liabilities) STORED,
    breakdown           JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, snapshot_date)
);

-- ============================================
-- ASSETS
-- ============================================

CREATE TABLE bank_accounts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_name    VARCHAR(255) NOT NULL,
    bank_name       VARCHAR(255),
    account_type    VARCHAR(50),
    masked_account  VARCHAR(20),
    balance         DECIMAL(15,2) NOT NULL DEFAULT 0,
    interest_rate   DECIMAL(5,2),
    maturity_date   DATE,
    is_primary      BOOLEAN NOT NULL DEFAULT FALSE,
    is_manual       BOOLEAN NOT NULL DEFAULT TRUE,
    last_synced_at  TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_bank_account_type
        CHECK (account_type IN ('savings', 'current', 'fd', 'rd'))
);

CREATE TABLE investments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    investment_type VARCHAR(50) NOT NULL,
    instrument_name VARCHAR(255) NOT NULL,
    instrument_code VARCHAR(50),
    units           DECIMAL(15,4),
    purchase_price  DECIMAL(15,4),
    current_price   DECIMAL(15,4),
    purchase_date   DATE,
    current_value   DECIMAL(15,2),
    invested_amount DECIMAL(15,2),
    returns_percent DECIMAL(8,2),
    returns_amount  DECIMAL(15,2) GENERATED ALWAYS AS (current_value - invested_amount) STORED,
    is_sip          BOOLEAN NOT NULL DEFAULT FALSE,
    sip_amount      DECIMAL(10,2),
    sip_date        INTEGER,
    is_manual       BOOLEAN NOT NULL DEFAULT TRUE,
    last_updated    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_investment_type
        CHECK (investment_type IN ('mutual_fund', 'stock', 'ppf', 'nps', 'epf', 'fd', 'gold', 'crypto', 'other'))
);

CREATE TABLE properties (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_type       VARCHAR(50),
    address             TEXT,
    city                VARCHAR(100),
    purchase_price      DECIMAL(15,2),
    current_value       DECIMAL(15,2),
    purchase_date       DATE,
    loan_outstanding    DECIMAL(15,2) NOT NULL DEFAULT 0,
    is_rented           BOOLEAN NOT NULL DEFAULT FALSE,
    monthly_rent        DECIMAL(10,2),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_property_type
        CHECK (property_type IN ('residential', 'commercial', 'plot'))
);

-- ============================================
-- LIABILITIES
-- ============================================

CREATE TABLE loans (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    loan_type           VARCHAR(50) NOT NULL,
    lender_name         VARCHAR(255),
    principal_amount    DECIMAL(15,2),
    outstanding_amount  DECIMAL(15,2),
    emi_amount          DECIMAL(10,2),
    interest_rate       DECIMAL(5,2),
    start_date          DATE,
    end_date            DATE,
    emi_date            INTEGER,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_loan_type
        CHECK (loan_type IN ('home', 'personal', 'car', 'education', 'credit_card', 'other'))
);

-- ============================================
-- GOALS
-- ============================================

CREATE TABLE financial_goals (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    goal_name           VARCHAR(255) NOT NULL,
    goal_type           VARCHAR(50),
    target_amount       DECIMAL(15,2) NOT NULL,
    current_amount      DECIMAL(15,2) NOT NULL DEFAULT 0,
    target_date         DATE,
    priority            INTEGER NOT NULL DEFAULT 1,
    status              VARCHAR(20) NOT NULL DEFAULT 'active',
    monthly_required    DECIMAL(10,2),
    notes               TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_goal_type
        CHECK (goal_type IN ('emergency_fund', 'home', 'retirement', 'education',
                             'marriage', 'travel', 'vehicle', 'business', 'other')),
    CONSTRAINT chk_goal_status
        CHECK (status IN ('active', 'achieved', 'paused', 'cancelled')),
    CONSTRAINT chk_goal_priority CHECK (priority IN (1, 2, 3))
);

CREATE TABLE goal_contributions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id             UUID NOT NULL REFERENCES financial_goals(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id),
    amount              DECIMAL(15,2) NOT NULL,
    contribution_date   DATE NOT NULL,
    notes               TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- AI & RECOMMENDATIONS
-- ============================================

CREATE TABLE wealth_roadmaps (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    version         INTEGER NOT NULL DEFAULT 1,
    generated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valid_until     TIMESTAMPTZ,
    roadmap_data    JSONB NOT NULL,
    summary         TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE recommendations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category        VARCHAR(50),
    title           VARCHAR(255) NOT NULL,
    description     TEXT NOT NULL,
    action_type     VARCHAR(50),
    priority        INTEGER NOT NULL DEFAULT 1,
    impact_score    DECIMAL(4,2),
    is_dismissed    BOOLEAN NOT NULL DEFAULT FALSE,
    is_completed    BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at      TIMESTAMPTZ,
    metadata        JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_recommendation_category
        CHECK (category IN ('investment', 'insurance', 'tax', 'debt', 'emergency', 'other'))
);

CREATE TABLE ai_chat_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           VARCHAR(255),
    context_type    VARCHAR(50),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_message_at TIMESTAMPTZ
);

CREATE TABLE ai_chat_messages (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id  UUID NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
    role        VARCHAR(20) NOT NULL,
    content     TEXT NOT NULL,
    metadata    JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_chat_message_role CHECK (role IN ('user', 'assistant'))
);

-- ============================================
-- COMMUNITY & BENCHMARKS
-- ============================================

CREATE TABLE wealth_cohorts (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cohort_name             VARCHAR(255) NOT NULL,
    age_range_min           INTEGER,
    age_range_max           INTEGER,
    income_range_min        DECIMAL(15,2),
    income_range_max        DECIMAL(15,2),
    city_tier               INTEGER,
    industry                VARCHAR(100),
    member_count            INTEGER NOT NULL DEFAULT 0,
    avg_net_worth           DECIMAL(15,2),
    avg_savings_rate        DECIMAL(5,2),
    avg_investment_rate     DECIMAL(5,2),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_cohort_memberships (
    user_id     UUID NOT NULL REFERENCES users(id),
    cohort_id   UUID NOT NULL REFERENCES wealth_cohorts(id),
    joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY(user_id, cohort_id)
);

CREATE TABLE community_posts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    post_type       VARCHAR(50),
    content         TEXT NOT NULL,
    is_anonymous    BOOLEAN NOT NULL DEFAULT TRUE,
    likes_count     INTEGER NOT NULL DEFAULT 0,
    comments_count  INTEGER NOT NULL DEFAULT 0,
    is_moderated    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_post_type
        CHECK (post_type IN ('milestone', 'question', 'tip', 'win'))
);

-- ============================================
-- MARKET DATA (Reference Data)
-- ============================================

CREATE TABLE mutual_funds (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scheme_code     VARCHAR(20) UNIQUE NOT NULL,
    scheme_name     VARCHAR(500) NOT NULL,
    fund_house      VARCHAR(255),
    category        VARCHAR(100),
    sub_category    VARCHAR(100),
    current_nav     DECIMAL(15,4),
    nav_date        DATE,
    expense_ratio   DECIMAL(5,2),
    aum_crores      DECIMAL(15,2),
    returns_1y      DECIMAL(8,2),
    returns_3y      DECIMAL(8,2),
    returns_5y      DECIMAL(8,2),
    risk_rating     VARCHAR(20),
    min_sip_amount  DECIMAL(10,2),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE stocks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol          VARCHAR(20) NOT NULL,
    exchange        VARCHAR(10),
    company_name    VARCHAR(500),
    sector          VARCHAR(100),
    current_price   DECIMAL(15,2),
    market_cap      DECIMAL(20,2),
    pe_ratio        DECIMAL(10,2),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(symbol, exchange),
    CONSTRAINT chk_stock_exchange CHECK (exchange IN ('NSE', 'BSE'))
);

-- ============================================
-- SUBSCRIPTIONS & BILLING
-- ============================================

CREATE TABLE subscription_plans (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_name       VARCHAR(50) NOT NULL UNIQUE,
    price_monthly   DECIMAL(10,2),
    price_yearly    DECIMAL(10,2),
    features        JSONB NOT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_plan_name CHECK (plan_name IN ('free', 'pro', 'enterprise'))
);

CREATE TABLE user_subscriptions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    plan_id         UUID NOT NULL REFERENCES subscription_plans(id),
    status          VARCHAR(20) NOT NULL DEFAULT 'active',
    started_at      TIMESTAMPTZ NOT NULL,
    expires_at      TIMESTAMPTZ,
    auto_renew      BOOLEAN NOT NULL DEFAULT TRUE,
    payment_method  VARCHAR(50),
    cashfree_sub_id VARCHAR(255),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_subscription_status
        CHECK (status IN ('active', 'cancelled', 'expired', 'paused'))
);

CREATE TABLE payment_transactions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id),
    subscription_id     UUID REFERENCES user_subscriptions(id),
    amount              DECIMAL(10,2) NOT NULL,
    currency            VARCHAR(10) NOT NULL DEFAULT 'INR',
    status              VARCHAR(20),
    payment_gateway     VARCHAR(50),
    gateway_order_id    VARCHAR(255),
    gateway_payment_id  VARCHAR(255),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_payment_status
        CHECK (status IN ('pending', 'success', 'failed', 'refunded'))
);

-- ============================================
-- COMPLIANCE (DPDPA)
-- ============================================

CREATE TABLE user_consents (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    consent_type    VARCHAR(100) NOT NULL,
    granted         BOOLEAN NOT NULL,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_consent_type
        CHECK (consent_type IN ('data_processing', 'marketing', 'analytics'))
);

-- ============================================
-- SEED DATA — Subscription Plans
-- ============================================

INSERT INTO subscription_plans (plan_name, price_monthly, price_yearly, features) VALUES
    ('free', 0, 0, '{
        "ai_messages_per_month": 10,
        "manual_asset_entry": true,
        "basic_dashboard": true,
        "market_data": false,
        "auto_sync": false,
        "advanced_analytics": false,
        "unlimited_ai": false
    }'),
    ('pro', 299, 2499, '{
        "ai_messages_per_month": -1,
        "manual_asset_entry": true,
        "basic_dashboard": true,
        "market_data": true,
        "auto_sync": true,
        "advanced_analytics": true,
        "unlimited_ai": true
    }'),
    ('enterprise', 499, 4999, '{
        "ai_messages_per_month": -1,
        "manual_asset_entry": true,
        "basic_dashboard": true,
        "market_data": true,
        "auto_sync": true,
        "advanced_analytics": true,
        "unlimited_ai": true,
        "team_dashboard": true,
        "bulk_onboarding": true,
        "hr_integration": true,
        "custom_branding": true
    }');

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_subscription_tier ON users(subscription_tier);
CREATE INDEX idx_sessions_user ON user_sessions(user_id);
CREATE INDEX idx_sessions_token ON user_sessions(refresh_token);
CREATE INDEX idx_sessions_active ON user_sessions(user_id, is_active);
CREATE INDEX idx_otp_identifier ON otp_tokens(identifier, expires_at);
CREATE INDEX idx_financial_profiles_user ON financial_profiles(user_id);
CREATE INDEX idx_networth_user_date ON net_worth_snapshots(user_id, snapshot_date DESC);
CREATE INDEX idx_bank_accounts_user ON bank_accounts(user_id);
CREATE INDEX idx_investments_user ON investments(user_id);
CREATE INDEX idx_investments_type ON investments(user_id, investment_type);
CREATE INDEX idx_properties_user ON properties(user_id);
CREATE INDEX idx_loans_user ON loans(user_id, is_active);
CREATE INDEX idx_goals_user ON financial_goals(user_id, status);
CREATE INDEX idx_goal_contributions_goal ON goal_contributions(goal_id);
CREATE INDEX idx_goal_contributions_user ON goal_contributions(user_id);
CREATE INDEX idx_roadmaps_user ON wealth_roadmaps(user_id, is_active);
CREATE INDEX idx_recommendations_user ON recommendations(user_id, is_dismissed, is_completed);
CREATE INDEX idx_chat_sessions_user ON ai_chat_sessions(user_id, last_message_at DESC);
CREATE INDEX idx_chat_messages_session ON ai_chat_messages(session_id, created_at);
CREATE INDEX idx_community_posts_user ON community_posts(user_id);
CREATE INDEX idx_community_posts_created ON community_posts(created_at DESC);
CREATE INDEX idx_mf_scheme ON mutual_funds(scheme_code);
CREATE INDEX idx_stocks_symbol ON stocks(symbol, exchange);
CREATE INDEX idx_subscriptions_user ON user_subscriptions(user_id, status);
CREATE INDEX idx_payments_user ON payment_transactions(user_id, created_at DESC);
CREATE INDEX idx_consents_user ON user_consents(user_id, consent_type);
