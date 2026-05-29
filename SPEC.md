# WealthOS — Complete Production-Grade Technical Specification
### India's Financial Intelligence Platform
**Version 1.0 | Confidential | Tiding Technologies Pvt. Ltd.**

---

## TABLE OF CONTENTS

1. Product Vision & Core Philosophy
2. System Architecture Overview
3. Tech Stack (Full)
4. Monorepo Structure
5. Database Design (Full Schema)
6. Authentication & Authorization
7. API Design (Full REST + WebSocket)
8. Backend Services (Rust)
9. Frontend Architecture
10. Feature Specifications (Every Screen)
11. AI/ML Engine
12. Infrastructure & DevOps
13. Security Architecture
14. Compliance (SEBI, DPDPA, RBI)
15. Monetization Implementation
16. Performance Targets
17. Scaling Strategy
18. Launch Sequence

---

# 1. PRODUCT VISION & CORE PHILOSOPHY

## What WealthOS Is

WealthOS is India's first career-aware financial intelligence platform. It connects what you earn to what you own — giving India's 300 million working middle class a personalized, AI-driven wealth roadmap in plain language.

## The Core Problem It Solves

- Financial advisors serve only people with 50L+ investable assets
- Existing apps (Zerodha, Groww) teach trading, not wealth building
- No platform connects career stage + income + life goals + market data
- Financial jargon excludes 90% of Indians who need guidance most

## Design Philosophy

- **No jargon** — every recommendation in plain Hindi/English
- **No generic advice** — everything personalized to user's exact situation
- **No information overload** — one clear action at a time
- **Trust first** — transparency in every recommendation
- **Mobile first** — 80% of Indian users are phone-only

---

# 2. SYSTEM ARCHITECTURE OVERVIEW

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT LAYER                          │
│  React Native (Mobile)  │  Next.js (Web)  │  Admin Panel    │
└─────────────┬───────────┴────────┬────────┴────────┬────────┘
              │                    │                  │
              └────────────────────┼──────────────────┘
                                   │
              ┌────────────────────▼──────────────────┐
              │           API GATEWAY (Rust)           │
              │     Rate Limiting │ Auth │ Routing      │
              └────────────────────┬──────────────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                           │
┌───────▼───────┐    ┌─────────────▼──────────┐   ┌──────────▼────────┐
│  Auth Service  │    │   Core API Service      │   │  AI/ML Service    │
│  (Rust/Axum)  │    │   (Rust/Axum)           │   │  (Python/FastAPI) │
└───────┬───────┘    └─────────────┬──────────┘   └──────────┬────────┘
        │                          │                           │
        └──────────────────────────┼──────────────────────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                           │
┌───────▼───────┐    ┌─────────────▼──────────┐   ┌──────────▼────────┐
│  PostgreSQL    │    │     Redis Cache         │   │  ClickHouse       │
│  (Primary DB)  │    │     (Session/Cache)     │   │  (Analytics DB)   │
└───────────────┘    └────────────────────────┘   └───────────────────┘
        │
┌───────▼───────────────────────────────────────────────────────────┐
│                    MESSAGE QUEUE (Apache Kafka)                     │
│  user.events │ financial.updates │ ai.requests │ notifications      │
└───────────────────────────────────────────────────────────────────┘
        │
┌───────▼───────┐    ┌──────────────────┐    ┌────────────────────┐
│  Notification  │    │  Market Data      │    │  Document Service  │
│  Service (Rust)│    │  Service (Rust)   │    │  (Rust)            │
└───────────────┘    └──────────────────┘    └────────────────────┘
```

## Architecture Principles

- **Microservices** — each service owns its domain, deploys independently
- **Event-driven** — Kafka for async communication between services
- **CQRS pattern** — separate read and write paths for performance
- **API Gateway** — single entry point, handles auth, rate limiting, routing
- **Zero trust security** — every service authenticates every request

---

# 3. TECH STACK (FULL)

## Backend — Rust First

| Layer | Technology | Why |
|-------|-----------|-----|
| Primary language | **Rust** | Performance, memory safety, concurrency |
| Web framework | **Axum** | Best async Rust web framework |
| Async runtime | **Tokio** | Industry standard Rust async |
| ORM | **SQLx** | Compile-time SQL verification, async |
| Serialization | **Serde** | Zero-cost serialization |
| Auth tokens | **jsonwebtoken** | JWT handling in Rust |
| Password hashing | **argon2** | Best-in-class hashing |
| HTTP client | **reqwest** | Async HTTP for external calls |
| Message queue | **rdkafka** | Rust Kafka client |
| Redis client | **deadpool-redis** | Async Redis connection pool |
| Logging | **tracing** | Structured logging, async-aware |
| Error handling | **thiserror + anyhow** | Clean error types |
| Config | **config + dotenvy** | Environment config |
| Validation | **validator** | Request validation |
| Task queue | **tokio-cron-scheduler** | Scheduled jobs |

## AI/ML Service — Python

| Layer | Technology |
|-------|-----------|
| Framework | FastAPI |
| ML runtime | PyTorch + Transformers |
| LLM integration | Anthropic Claude API |
| Data processing | Pandas + Polars |
| Vector database | Qdrant |
| Financial models | scikit-learn |

## Frontend — Web

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| State management | Zustand |
| Data fetching | TanStack Query v5 |
| UI components | Radix UI (headless) |
| Styling | Tailwind CSS |
| Charts | Recharts + D3 |
| Forms | React Hook Form + Zod |
| Animation | Framer Motion |
| i18n | next-intl (EN + HI) |

## Frontend — Mobile

| Layer | Technology |
|-------|-----------|
| Framework | React Native (Expo) |
| Navigation | Expo Router |
| State | Zustand |
| Data fetching | TanStack Query |
| Charts | Victory Native |
| Biometrics | expo-local-authentication |
| Push notifications | Expo Notifications |
| Secure storage | expo-secure-store |

## Infrastructure

| Layer | Technology |
|-------|-----------|
| Cloud | AWS (Primary) |
| Container orchestration | Kubernetes (EKS) |
| Service mesh | Istio |
| Database | PostgreSQL 16 (RDS) |
| Cache | Redis 7 (ElastiCache) |
| Analytics DB | ClickHouse (self-hosted) |
| Object storage | S3 |
| CDN | CloudFront |
| Message queue | Apache Kafka (MSK) |
| Search | OpenSearch |
| Secrets | AWS Secrets Manager |
| CI/CD | GitHub Actions + ArgoCD |
| Container registry | ECR |
| Monitoring | Prometheus + Grafana |
| Logging | Loki + Grafana |
| Tracing | Jaeger |
| Alerting | PagerDuty |
| DNS | Route53 |
| SSL | AWS Certificate Manager |

---

# 4. MONOREPO STRUCTURE

```
wealthos/
├── apps/
│   ├── web/                          # Next.js web app
│   ├── mobile/                       # React Native app
│   └── admin/                        # Admin dashboard
│
├── services/
│   ├── gateway/                      # API Gateway (Rust)
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── middleware/
│   │   │   │   ├── auth.rs
│   │   │   │   ├── rate_limit.rs
│   │   │   │   └── cors.rs
│   │   │   ├── router.rs
│   │   │   └── config.rs
│   │   └── Cargo.toml
│   │
│   ├── auth/                         # Auth Service (Rust)
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── handlers/
│   │   │   │   ├── login.rs
│   │   │   │   ├── register.rs
│   │   │   │   ├── oauth.rs
│   │   │   │   ├── refresh.rs
│   │   │   │   └── logout.rs
│   │   │   ├── models/
│   │   │   │   ├── user.rs
│   │   │   │   └── session.rs
│   │   │   ├── services/
│   │   │   │   ├── jwt.rs
│   │   │   │   ├── otp.rs
│   │   │   │   └── password.rs
│   │   │   └── db/
│   │   │       └── queries.rs
│   │   └── Cargo.toml
│   │
│   ├── core-api/                     # Main API (Rust)
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── handlers/
│   │   │   │   ├── user.rs
│   │   │   │   ├── wealth.rs
│   │   │   │   ├── goals.rs
│   │   │   │   ├── investments.rs
│   │   │   │   ├── insights.rs
│   │   │   │   ├── community.rs
│   │   │   │   └── subscriptions.rs
│   │   │   ├── models/
│   │   │   ├── services/
│   │   │   ├── db/
│   │   │   └── events/
│   │   └── Cargo.toml
│   │
│   ├── ai-engine/                    # AI Service (Python)
│   │   ├── app/
│   │   │   ├── main.py
│   │   │   ├── routers/
│   │   │   │   ├── recommendations.py
│   │   │   │   ├── roadmap.py
│   │   │   │   ├── chat.py
│   │   │   │   └── analysis.py
│   │   │   ├── models/
│   │   │   ├── services/
│   │   │   │   ├── claude_client.py
│   │   │   │   ├── rag.py
│   │   │   │   └── financial_models.py
│   │   │   └── data/
│   │   └── requirements.txt
│   │
│   ├── market-data/                  # Market Data Service (Rust)
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── feeds/
│   │   │   │   ├── nse.rs
│   │   │   │   ├── bse.rs
│   │   │   │   ├── mf.rs           # Mutual fund NAVs
│   │   │   │   └── rbi.rs          # RBI rates
│   │   │   ├── processors/
│   │   │   └── cache.rs
│   │   └── Cargo.toml
│   │
│   ├── notification/                 # Notification Service (Rust)
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── channels/
│   │   │   │   ├── push.rs
│   │   │   │   ├── email.rs
│   │   │   │   ├── sms.rs
│   │   │   │   └── whatsapp.rs
│   │   │   └── templates/
│   │   └── Cargo.toml
│   │
│   └── document/                    # Document Service (Rust)
│       ├── src/
│       │   ├── main.rs
│       │   ├── generators/
│       │   │   ├── report.rs
│       │   │   └── statement.rs
│       │   └── storage.rs
│       └── Cargo.toml
│
├── packages/
│   ├── shared-types/                 # Shared TypeScript types
│   ├── ui-components/               # Shared React components
│   └── utils/                       # Shared utilities
│
├── infrastructure/
│   ├── terraform/                   # IaC
│   │   ├── environments/
│   │   │   ├── dev/
│   │   │   ├── staging/
│   │   │   └── prod/
│   │   └── modules/
│   │       ├── eks/
│   │       ├── rds/
│   │       ├── kafka/
│   │       └── redis/
│   └── kubernetes/
│       ├── base/
│       └── overlays/
│
├── migrations/                      # Database migrations (SQLx)
├── scripts/                         # Dev scripts
├── docker-compose.yml               # Local development
├── Cargo.toml                       # Workspace Cargo.toml
└── pnpm-workspace.yaml             # JS monorepo
```

---

# 5. DATABASE DESIGN (FULL SCHEMA)

## PostgreSQL — Primary Database

```sql
-- ============================================
-- USERS & AUTHENTICATION
-- ============================================

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone           VARCHAR(15) UNIQUE,
    email           VARCHAR(255) UNIQUE,
    full_name       VARCHAR(255) NOT NULL,
    avatar_url      TEXT,
    date_of_birth   DATE,
    gender          VARCHAR(20),
    pan_number      VARCHAR(10),               -- Encrypted
    aadhaar_last4   VARCHAR(4),
    is_verified     BOOLEAN DEFAULT FALSE,
    is_active       BOOLEAN DEFAULT TRUE,
    kyc_status      VARCHAR(20) DEFAULT 'pending',  -- pending, submitted, verified, rejected
    subscription_tier VARCHAR(20) DEFAULT 'free',   -- free, pro, enterprise
    preferred_language VARCHAR(10) DEFAULT 'en',
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    last_login_at   TIMESTAMPTZ
);

CREATE TABLE user_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token   TEXT NOT NULL UNIQUE,
    device_id       VARCHAR(255),
    device_type     VARCHAR(50),              -- ios, android, web
    ip_address      INET,
    user_agent      TEXT,
    is_active       BOOLEAN DEFAULT TRUE,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE oauth_providers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        VARCHAR(50) NOT NULL,     -- google, apple
    provider_uid    VARCHAR(255) NOT NULL,
    access_token    TEXT,                     -- Encrypted
    refresh_token   TEXT,                     -- Encrypted
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(provider, provider_uid)
);

CREATE TABLE otp_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    identifier      VARCHAR(255) NOT NULL,    -- phone or email
    otp_hash        TEXT NOT NULL,
    purpose         VARCHAR(50) NOT NULL,     -- login, verify, reset
    attempts        INTEGER DEFAULT 0,
    expires_at      TIMESTAMPTZ NOT NULL,
    used_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- FINANCIAL PROFILE
-- ============================================

CREATE TABLE financial_profiles (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    monthly_income      DECIMAL(15,2),
    income_type         VARCHAR(50),          -- salaried, self_employed, business, freelance
    employer_name       VARCHAR(255),
    job_title           VARCHAR(255),
    industry            VARCHAR(100),
    years_of_experience INTEGER,
    city                VARCHAR(100),
    state               VARCHAR(100),
    monthly_expenses    DECIMAL(15,2),
    existing_emi        DECIMAL(15,2),
    dependents          INTEGER DEFAULT 0,
    risk_appetite       VARCHAR(20),          -- conservative, moderate, aggressive
    investment_horizon  VARCHAR(20),          -- short (1-3y), medium (3-7y), long (7y+)
    financial_knowledge VARCHAR(20),          -- beginner, intermediate, advanced
    onboarding_completed BOOLEAN DEFAULT FALSE,
    last_updated        TIMESTAMPTZ DEFAULT NOW(),
    created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE net_worth_snapshots (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    snapshot_date   DATE NOT NULL,
    total_assets    DECIMAL(15,2) NOT NULL DEFAULT 0,
    total_liabilities DECIMAL(15,2) NOT NULL DEFAULT 0,
    net_worth       DECIMAL(15,2) GENERATED ALWAYS AS (total_assets - total_liabilities) STORED,
    breakdown       JSONB,                    -- {savings, investments, property, gold, other}
    created_at      TIMESTAMPTZ DEFAULT NOW(),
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
    account_type    VARCHAR(50),              -- savings, current, fd, rd
    masked_account  VARCHAR(20),
    balance         DECIMAL(15,2) DEFAULT 0,
    interest_rate   DECIMAL(5,2),
    maturity_date   DATE,
    is_primary      BOOLEAN DEFAULT FALSE,
    is_manual       BOOLEAN DEFAULT TRUE,     -- false = connected via AA
    last_synced_at  TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE investments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    investment_type VARCHAR(50) NOT NULL,     -- mutual_fund, stock, ppf, nps, epf, fd, gold, crypto
    instrument_name VARCHAR(255) NOT NULL,
    instrument_code VARCHAR(50),             -- ISIN, fund code
    units           DECIMAL(15,4),
    purchase_price  DECIMAL(15,4),
    current_price   DECIMAL(15,4),
    purchase_date   DATE,
    current_value   DECIMAL(15,2),
    invested_amount DECIMAL(15,2),
    returns_percent DECIMAL(8,2),
    returns_amount  DECIMAL(15,2) GENERATED ALWAYS AS (current_value - invested_amount) STORED,
    is_sip          BOOLEAN DEFAULT FALSE,
    sip_amount      DECIMAL(10,2),
    sip_date        INTEGER,                 -- day of month
    is_manual       BOOLEAN DEFAULT TRUE,
    last_updated    TIMESTAMPTZ DEFAULT NOW(),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE properties (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    property_type   VARCHAR(50),             -- residential, commercial, plot
    address         TEXT,
    city            VARCHAR(100),
    purchase_price  DECIMAL(15,2),
    current_value   DECIMAL(15,2),
    purchase_date   DATE,
    loan_outstanding DECIMAL(15,2) DEFAULT 0,
    is_rented       BOOLEAN DEFAULT FALSE,
    monthly_rent    DECIMAL(10,2),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- LIABILITIES
-- ============================================

CREATE TABLE loans (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    loan_type       VARCHAR(50) NOT NULL,     -- home, personal, car, education, credit_card
    lender_name     VARCHAR(255),
    principal_amount DECIMAL(15,2),
    outstanding_amount DECIMAL(15,2),
    emi_amount      DECIMAL(10,2),
    interest_rate   DECIMAL(5,2),
    start_date      DATE,
    end_date        DATE,
    emi_date        INTEGER,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- GOALS
-- ============================================

CREATE TABLE financial_goals (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    goal_name       VARCHAR(255) NOT NULL,
    goal_type       VARCHAR(50),             -- emergency_fund, home, retirement, education, marriage, travel, vehicle, other
    target_amount   DECIMAL(15,2) NOT NULL,
    current_amount  DECIMAL(15,2) DEFAULT 0,
    target_date     DATE,
    priority        INTEGER DEFAULT 1,       -- 1=high, 2=medium, 3=low
    status          VARCHAR(20) DEFAULT 'active',  -- active, achieved, paused, cancelled
    monthly_required DECIMAL(10,2),         -- AI-calculated required monthly savings
    notes           TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE goal_contributions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id         UUID NOT NULL REFERENCES financial_goals(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    amount          DECIMAL(15,2) NOT NULL,
    contribution_date DATE NOT NULL,
    notes           TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- AI & RECOMMENDATIONS
-- ============================================

CREATE TABLE wealth_roadmaps (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    version         INTEGER NOT NULL DEFAULT 1,
    generated_at    TIMESTAMPTZ DEFAULT NOW(),
    valid_until     TIMESTAMPTZ,
    roadmap_data    JSONB NOT NULL,          -- Full roadmap from AI
    summary         TEXT,
    is_active       BOOLEAN DEFAULT TRUE
);

CREATE TABLE recommendations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category        VARCHAR(50),             -- investment, insurance, tax, debt, emergency
    title           VARCHAR(255) NOT NULL,
    description     TEXT NOT NULL,
    action_type     VARCHAR(50),             -- start_sip, buy_insurance, prepay_loan, etc
    priority        INTEGER DEFAULT 1,
    impact_score    DECIMAL(4,2),            -- 0-10 impact score
    is_dismissed    BOOLEAN DEFAULT FALSE,
    is_completed    BOOLEAN DEFAULT FALSE,
    expires_at      TIMESTAMPTZ,
    metadata        JSONB,                   -- product details, links, amounts
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE ai_chat_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           VARCHAR(255),
    context_type    VARCHAR(50),             -- general, goal_planning, investment_query
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    last_message_at TIMESTAMPTZ
);

CREATE TABLE ai_chat_messages (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id      UUID NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
    role            VARCHAR(20) NOT NULL,    -- user, assistant
    content         TEXT NOT NULL,
    metadata        JSONB,                   -- references, sources, actions suggested
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- COMMUNITY & BENCHMARKS
-- ============================================

CREATE TABLE wealth_cohorts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cohort_name     VARCHAR(255) NOT NULL,
    age_range_min   INTEGER,
    age_range_max   INTEGER,
    income_range_min DECIMAL(15,2),
    income_range_max DECIMAL(15,2),
    city_tier       INTEGER,                 -- 1, 2, 3
    industry        VARCHAR(100),
    member_count    INTEGER DEFAULT 0,
    avg_net_worth   DECIMAL(15,2),
    avg_savings_rate DECIMAL(5,2),
    avg_investment_rate DECIMAL(5,2),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE user_cohort_memberships (
    user_id         UUID NOT NULL REFERENCES users(id),
    cohort_id       UUID NOT NULL REFERENCES wealth_cohorts(id),
    joined_at       TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY(user_id, cohort_id)
);

CREATE TABLE community_posts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    post_type       VARCHAR(50),             -- milestone, question, tip, win
    content         TEXT NOT NULL,
    is_anonymous    BOOLEAN DEFAULT TRUE,    -- Default anonymous for financial posts
    likes_count     INTEGER DEFAULT 0,
    comments_count  INTEGER DEFAULT 0,
    is_moderated    BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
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
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE stocks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol          VARCHAR(20) NOT NULL,
    exchange        VARCHAR(10),             -- NSE, BSE
    company_name    VARCHAR(500),
    sector          VARCHAR(100),
    current_price   DECIMAL(15,2),
    market_cap      DECIMAL(20,2),
    pe_ratio        DECIMAL(10,2),
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(symbol, exchange)
);

-- ============================================
-- SUBSCRIPTIONS & BILLING
-- ============================================

CREATE TABLE subscription_plans (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_name       VARCHAR(50) NOT NULL,    -- free, pro, enterprise
    price_monthly   DECIMAL(10,2),
    price_yearly    DECIMAL(10,2),
    features        JSONB NOT NULL,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE user_subscriptions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    plan_id         UUID NOT NULL REFERENCES subscription_plans(id),
    status          VARCHAR(20) DEFAULT 'active',  -- active, cancelled, expired, paused
    started_at      TIMESTAMPTZ NOT NULL,
    expires_at      TIMESTAMPTZ,
    auto_renew      BOOLEAN DEFAULT TRUE,
    payment_method  VARCHAR(50),
    cashfree_sub_id VARCHAR(255),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE payment_transactions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    subscription_id UUID REFERENCES user_subscriptions(id),
    amount          DECIMAL(10,2) NOT NULL,
    currency        VARCHAR(10) DEFAULT 'INR',
    status          VARCHAR(20),             -- pending, success, failed, refunded
    payment_gateway VARCHAR(50),             -- cashfree
    gateway_order_id VARCHAR(255),
    gateway_payment_id VARCHAR(255),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_sessions_user ON user_sessions(user_id);
CREATE INDEX idx_sessions_token ON user_sessions(refresh_token);
CREATE INDEX idx_financial_profiles_user ON financial_profiles(user_id);
CREATE INDEX idx_investments_user ON investments(user_id);
CREATE INDEX idx_investments_type ON investments(investment_type);
CREATE INDEX idx_goals_user ON financial_goals(user_id);
CREATE INDEX idx_recommendations_user ON recommendations(user_id, is_dismissed);
CREATE INDEX idx_networth_user_date ON net_worth_snapshots(user_id, snapshot_date);
CREATE INDEX idx_chat_sessions_user ON ai_chat_sessions(user_id);
CREATE INDEX idx_chat_messages_session ON ai_chat_messages(session_id);
CREATE INDEX idx_mf_scheme ON mutual_funds(scheme_code);
CREATE INDEX idx_stocks_symbol ON stocks(symbol, exchange);
```

---

# 6. AUTHENTICATION & AUTHORIZATION

## Auth Flow Design

```
REGISTRATION FLOW:
Phone/Email → OTP → Basic Info → Financial Profile → Onboarding → Dashboard

LOGIN FLOWS:
1. Phone + OTP (Primary)
2. Email + OTP
3. Google OAuth
4. Apple OAuth (iOS)
5. Biometric (after initial login, mobile only)

TOKEN ARCHITECTURE:
- Access Token: JWT, 15 minutes expiry
- Refresh Token: Opaque, 30 days, stored in DB
- Device Token: Per-device, used for push notifications
```

## Rust Auth Service — Key Code Patterns

```rust
// services/auth/src/handlers/login.rs

use axum::{extract::State, Json};
use serde::{Deserialize, Serialize};
use validator::Validate;

#[derive(Deserialize, Validate)]
pub struct SendOtpRequest {
    #[validate(length(min = 10, max = 15))]
    pub identifier: String,           // phone or email
    pub purpose: OtpPurpose,
}

#[derive(Deserialize)]
pub enum OtpPurpose {
    Login,
    Register,
    ResetPin,
}

#[derive(Deserialize, Validate)]
pub struct VerifyOtpRequest {
    pub identifier: String,
    #[validate(length(equal = 6))]
    pub otp: String,
    pub device_id: String,
    pub device_type: DeviceType,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: u64,
    pub user: UserProfile,
    pub is_new_user: bool,
}

pub async fn send_otp(
    State(state): State<AppState>,
    Json(req): Json<SendOtpRequest>,
) -> Result<Json<MessageResponse>, AppError> {
    req.validate()?;
    
    // Rate limit: 3 OTPs per 10 minutes per identifier
    state.rate_limiter.check_otp_limit(&req.identifier).await?;
    
    // Generate 6-digit OTP
    let otp = generate_otp();
    let otp_hash = hash_otp(&otp);
    
    // Store with 10 min expiry
    state.db.store_otp(&req.identifier, &otp_hash, req.purpose).await?;
    
    // Send via appropriate channel
    match is_phone(&req.identifier) {
        true => state.sms.send_otp(&req.identifier, &otp).await?,
        false => state.email.send_otp(&req.identifier, &otp).await?,
    }
    
    Ok(Json(MessageResponse { message: "OTP sent successfully".into() }))
}

pub async fn verify_otp_and_login(
    State(state): State<AppState>,
    Json(req): Json<VerifyOtpRequest>,
) -> Result<Json<AuthResponse>, AppError> {
    // Verify OTP
    let otp_record = state.db.get_valid_otp(&req.identifier).await?
        .ok_or(AppError::InvalidOtp)?;
    
    if otp_record.attempts >= 3 {
        return Err(AppError::TooManyAttempts);
    }
    
    if !verify_otp_hash(&req.otp, &otp_record.otp_hash) {
        state.db.increment_otp_attempts(&otp_record.id).await?;
        return Err(AppError::InvalidOtp);
    }
    
    // Mark OTP used
    state.db.mark_otp_used(&otp_record.id).await?;
    
    // Get or create user
    let (user, is_new) = state.db.get_or_create_user(&req.identifier).await?;
    
    // Generate tokens
    let access_token = generate_access_token(&user, &state.config.jwt_secret)?;
    let refresh_token = generate_refresh_token();
    
    // Store session
    state.db.create_session(CreateSession {
        user_id: user.id,
        refresh_token: hash_refresh_token(&refresh_token),
        device_id: req.device_id,
        device_type: req.device_type,
        expires_at: Utc::now() + Duration::days(30),
    }).await?;
    
    // Publish login event
    state.kafka.publish("user.events", UserEvent::Login {
        user_id: user.id,
        timestamp: Utc::now(),
    }).await?;
    
    Ok(Json(AuthResponse {
        access_token,
        refresh_token,
        expires_in: 900,
        user: user.into(),
        is_new_user: is_new,
    }))
}
```

## JWT Structure

```rust
// services/auth/src/services/jwt.rs

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,          // user_id
    pub iat: i64,             // issued at
    pub exp: i64,             // expiry
    pub tier: String,         // subscription tier
    pub jti: String,          // unique token id
}
```

## RBAC (Role-Based Access Control)

```
Roles:
- user:free       → basic features, limited AI queries (10/month)
- user:pro        → all features, unlimited AI queries
- user:enterprise → all features + team management
- admin           → admin panel access
- moderator       → community moderation
```

---

# 7. API DESIGN (FULL REST + WEBSOCKET)

## Base URL Structure

```
Production:  https://api.wealthos.in/v1
Staging:     https://api-staging.wealthos.in/v1
Development: http://localhost:8000/v1
```

## Complete API Endpoints

```yaml
# AUTH SERVICE
POST   /auth/send-otp              # Send OTP
POST   /auth/verify-otp            # Verify OTP + Login
POST   /auth/google                # Google OAuth
POST   /auth/apple                 # Apple OAuth
POST   /auth/refresh               # Refresh access token
POST   /auth/logout                # Logout (invalidate session)
POST   /auth/logout-all            # Logout all devices
GET    /auth/sessions              # List active sessions
DELETE /auth/sessions/:id          # Revoke specific session

# USER PROFILE
GET    /users/me                   # Get current user
PATCH  /users/me                   # Update profile
POST   /users/me/avatar            # Upload avatar
DELETE /users/me                   # Delete account (DPDPA compliance)
GET    /users/me/financial-profile # Get financial profile
POST   /users/me/financial-profile # Create financial profile (onboarding)
PATCH  /users/me/financial-profile # Update financial profile
GET    /users/me/kyc-status        # KYC status

# NET WORTH
GET    /networth                   # Current net worth summary
GET    /networth/history           # Historical snapshots
POST   /networth/snapshot          # Manual snapshot trigger
GET    /networth/breakdown         # Detailed breakdown by category

# BANK ACCOUNTS
GET    /accounts                   # List all accounts
POST   /accounts                   # Add manual account
PATCH  /accounts/:id               # Update account
DELETE /accounts/:id               # Remove account
POST   /accounts/:id/sync          # Manual sync

# INVESTMENTS
GET    /investments                # List all investments
POST   /investments                # Add manual investment
PATCH  /investments/:id            # Update investment
DELETE /investments/:id            # Remove investment
GET    /investments/summary        # Portfolio summary
GET    /investments/performance    # Performance analytics
GET    /investments/:id/history    # Investment history

# PROPERTIES
GET    /properties                 # List properties
POST   /properties                 # Add property
PATCH  /properties/:id             # Update property
DELETE /properties/:id             # Remove property

# LOANS
GET    /loans                      # List loans
POST   /loans                      # Add loan
PATCH  /loans/:id                  # Update loan
DELETE /loans/:id                  # Remove loan
GET    /loans/analysis             # Loan optimization analysis

# FINANCIAL GOALS
GET    /goals                      # List goals
POST   /goals                      # Create goal
PATCH  /goals/:id                  # Update goal
DELETE /goals/:id                  # Delete goal
POST   /goals/:id/contribute       # Log contribution
GET    /goals/:id/plan             # AI-generated goal plan
GET    /goals/:id/progress         # Progress analytics

# AI FEATURES
GET    /roadmap                    # Get current wealth roadmap
POST   /roadmap/generate           # Force regenerate roadmap
GET    /recommendations            # Get all recommendations
PATCH  /recommendations/:id/dismiss # Dismiss recommendation
PATCH  /recommendations/:id/complete # Mark complete
POST   /chat/sessions              # Start new AI chat session
GET    /chat/sessions              # List chat sessions
GET    /chat/sessions/:id          # Get chat session with messages
POST   /chat/sessions/:id/messages # Send message to AI
DELETE /chat/sessions/:id          # Delete chat session
POST   /insights/generate          # Generate financial insights

# MARKET DATA
GET    /market/mutual-funds        # Search mutual funds
GET    /market/mutual-funds/:code  # Get specific fund details
GET    /market/stocks              # Search stocks
GET    /market/stocks/:symbol      # Get stock details
GET    /market/rates               # Interest rates, inflation
GET    /market/indices             # NIFTY, SENSEX

# COMMUNITY
GET    /community/feed             # Community feed
POST   /community/posts            # Create post
GET    /community/posts/:id        # Get post
DELETE /community/posts/:id        # Delete own post
POST   /community/posts/:id/like   # Like post
GET    /community/leaderboard      # Wealth builders leaderboard
GET    /community/cohort           # Your cohort data
GET    /community/benchmarks       # How you compare to peers

# SUBSCRIPTIONS
GET    /subscriptions/plans        # List plans
GET    /subscriptions/current      # Current subscription
POST   /subscriptions/upgrade      # Upgrade plan
POST   /subscriptions/cancel       # Cancel subscription
GET    /subscriptions/invoices     # Billing history
POST   /payments/create-order      # Create Cashfree order
POST   /payments/webhook           # Cashfree webhook

# DOCUMENTS
GET    /documents                  # List generated documents
POST   /documents/report           # Generate wealth report PDF
POST   /documents/statement        # Generate investment statement

# NOTIFICATIONS
GET    /notifications              # List notifications
PATCH  /notifications/:id/read     # Mark as read
POST   /notifications/mark-all-read # Mark all read
PATCH  /notifications/preferences  # Update preferences
```

## WebSocket Events

```
Connection: wss://api.wealthos.in/v1/ws

Client → Server:
  { type: "subscribe", channels: ["portfolio", "notifications", "market"] }
  { type: "unsubscribe", channels: ["market"] }
  { type: "ping" }

Server → Client:
  { type: "portfolio.updated", data: { net_worth, change_percent } }
  { type: "notification", data: { title, body, type } }
  { type: "market.update", data: { index, value, change } }
  { type: "recommendation.new", data: { id, title, priority } }
  { type: "goal.milestone", data: { goal_id, milestone, message } }
  { type: "pong" }
```

## Standard Response Format

```json
// Success
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "per_page": 20,
    "total": 150,
    "request_id": "uuid"
  }
}

// Error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Phone number is invalid",
    "details": [
      { "field": "phone", "message": "Must be 10 digits" }
    ]
  },
  "meta": { "request_id": "uuid" }
}
```

---

# 8. BACKEND SERVICES (RUST) — KEY IMPLEMENTATIONS

## Core API Service — Main Setup

```rust
// services/core-api/src/main.rs

use axum::{Router, middleware};
use std::sync::Arc;
use tower_http::{cors::CorsLayer, compression::CompressionLayer};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env())
        .json()
        .init();

    // Load config
    let config = Config::from_env()?;
    
    // Database pool
    let db_pool = PgPoolOptions::new()
        .max_connections(25)
        .min_connections(5)
        .connect(&config.database_url)
        .await?;
    
    // Run migrations
    sqlx::migrate!("../../migrations").run(&db_pool).await?;
    
    // Redis pool
    let redis_pool = deadpool_redis::Config::from_url(&config.redis_url)
        .create_pool(Some(Runtime::Tokio1))?;
    
    // Kafka producer
    let kafka_producer = create_kafka_producer(&config.kafka_brokers)?;
    
    // App state
    let state = Arc::new(AppState {
        db: db_pool,
        redis: redis_pool,
        kafka: kafka_producer,
        config: config.clone(),
        http_client: reqwest::Client::new(),
    });
    
    // Build router
    let app = Router::new()
        .nest("/v1", api_router())
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth_middleware,
        ))
        .layer(CompressionLayer::new())
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(state);
    
    let listener = tokio::net::TcpListener::bind(&config.bind_addr).await?;
    tracing::info!("Starting WealthOS Core API on {}", config.bind_addr);
    
    axum::serve(listener, app).await?;
    Ok(())
}
```

## Wealth Calculation Service

```rust
// services/core-api/src/services/wealth.rs

pub struct WealthCalculator;

impl WealthCalculator {
    pub async fn calculate_net_worth(
        db: &PgPool,
        user_id: Uuid,
    ) -> Result<NetWorthSummary, AppError> {
        
        // Fetch all asset categories in parallel
        let (bank_total, investment_total, property_total, other_total) = tokio::try_join!(
            Self::sum_bank_accounts(db, user_id),
            Self::sum_investments(db, user_id),
            Self::sum_properties(db, user_id),
            Self::sum_other_assets(db, user_id),
        )?;
        
        let total_assets = bank_total + investment_total + property_total + other_total;
        
        // Fetch all liabilities in parallel
        let total_liabilities = Self::sum_loans(db, user_id).await?;
        
        let net_worth = total_assets - total_liabilities;
        
        // Compare with previous snapshot
        let previous = Self::get_latest_snapshot(db, user_id).await?;
        let change = previous.map(|p| {
            NetWorthChange {
                absolute: net_worth - p.net_worth,
                percent: ((net_worth - p.net_worth) / p.net_worth * 100.0),
                period_days: (Utc::now().date_naive() - p.snapshot_date).num_days(),
            }
        });
        
        Ok(NetWorthSummary {
            net_worth,
            total_assets,
            total_liabilities,
            breakdown: AssetBreakdown {
                bank: bank_total,
                investments: investment_total,
                property: property_total,
                other: other_total,
            },
            change,
            last_updated: Utc::now(),
        })
    }
    
    pub fn calculate_savings_rate(income: Decimal, expenses: Decimal, emi: Decimal) -> Decimal {
        if income == Decimal::ZERO {
            return Decimal::ZERO;
        }
        let savings = income - expenses - emi;
        (savings / income * Decimal::from(100)).max(Decimal::ZERO)
    }
    
    pub fn calculate_fire_number(monthly_expenses: Decimal) -> Decimal {
        // FIRE = 25x annual expenses (4% safe withdrawal rate)
        monthly_expenses * Decimal::from(12) * Decimal::from(25)
    }
    
    pub fn calculate_debt_to_income(monthly_emi: Decimal, monthly_income: Decimal) -> Decimal {
        if monthly_income == Decimal::ZERO {
            return Decimal::ZERO;
        }
        monthly_emi / monthly_income * Decimal::from(100)
    }
}
```

## Market Data Service — NSE Feed

```rust
// services/market-data/src/feeds/mf.rs

use tokio::time::{interval, Duration};

pub struct MutualFundFeed {
    http: reqwest::Client,
    db: PgPool,
    cache: deadpool_redis::Pool,
}

impl MutualFundFeed {
    pub async fn start_nav_updater(&self) {
        // AMFI publishes NAV daily at 11 PM
        let mut scheduler = tokio_cron_scheduler::JobScheduler::new().await.unwrap();
        
        scheduler.add(
            tokio_cron_scheduler::Job::new_async("0 30 23 * * *", |_uuid, _l| {
                Box::pin(async move {
                    self.fetch_and_update_navs().await.unwrap_or_else(|e| {
                        tracing::error!("NAV update failed: {}", e);
                    });
                })
            }).unwrap()
        ).await.unwrap();
        
        scheduler.start().await.unwrap();
    }
    
    async fn fetch_and_update_navs(&self) -> Result<(), AppError> {
        // AMFI free NAV data
        let url = "https://www.amfiindia.com/spages/NAVAll.txt";
        let response = self.http.get(url).send().await?;
        let text = response.text().await?;
        
        let funds = self.parse_amfi_data(&text)?;
        
        // Batch upsert
        for chunk in funds.chunks(500) {
            sqlx::query!(
                "INSERT INTO mutual_funds (scheme_code, scheme_name, current_nav, nav_date)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (scheme_code) DO UPDATE
                 SET current_nav = EXCLUDED.current_nav, nav_date = EXCLUDED.nav_date,
                     updated_at = NOW()",
                // ... batch values
            ).execute(&self.db).await?;
        }
        
        // Invalidate cache
        let mut conn = self.cache.get().await?;
        redis::cmd("DEL").arg("market:mf:*").query_async(&mut conn).await?;
        
        tracing::info!("Updated {} mutual fund NAVs", funds.len());
        Ok(())
    }
}
```

---

# 9. FRONTEND ARCHITECTURE

## Next.js App Structure

```
apps/web/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   └── layout.tsx
│   ├── (onboarding)/
│   │   ├── step-1-basics/page.tsx
│   │   ├── step-2-income/page.tsx
│   │   ├── step-3-assets/page.tsx
│   │   ├── step-4-goals/page.tsx
│   │   └── layout.tsx
│   ├── (dashboard)/
│   │   ├── page.tsx                 # Main dashboard
│   │   ├── networth/page.tsx
│   │   ├── investments/
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx
│   │   ├── goals/
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx
│   │   ├── loans/page.tsx
│   │   ├── roadmap/page.tsx
│   │   ├── insights/page.tsx
│   │   ├── community/page.tsx
│   │   ├── ai-advisor/page.tsx
│   │   └── settings/
│   │       ├── page.tsx
│   │       ├── profile/page.tsx
│   │       ├── notifications/page.tsx
│   │       ├── subscription/page.tsx
│   │       └── security/page.tsx
│   ├── api/
│   │   └── webhooks/
│   │       └── cashfree/route.ts
│   ├── layout.tsx
│   └── globals.css
├── components/
│   ├── ui/                          # Base UI components
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── input.tsx
│   │   ├── modal.tsx
│   │   ├── toast.tsx
│   │   └── skeleton.tsx
│   ├── charts/
│   │   ├── NetWorthChart.tsx
│   │   ├── PortfolioDonut.tsx
│   │   ├── GoalProgress.tsx
│   │   └── ReturnsTrend.tsx
│   ├── dashboard/
│   │   ├── NetWorthCard.tsx
│   │   ├── RecommendationCard.tsx
│   │   ├── GoalCard.tsx
│   │   └── QuickActions.tsx
│   ├── onboarding/
│   │   ├── ProgressBar.tsx
│   │   └── StepWrapper.tsx
│   └── shared/
│       ├── Navbar.tsx
│       ├── Sidebar.tsx
│       ├── CurrencyInput.tsx
│       └── LoadingScreen.tsx
├── hooks/
│   ├── useAuth.ts
│   ├── useNetWorth.ts
│   ├── useInvestments.ts
│   ├── useGoals.ts
│   └── useWebSocket.ts
├── stores/
│   ├── authStore.ts
│   ├── userStore.ts
│   └── notificationStore.ts
├── lib/
│   ├── api.ts                       # Axios instance + interceptors
│   ├── queryClient.ts
│   ├── formatters.ts                # Currency, % formatters
│   └── validators.ts
└── types/
    └── api.ts
```

## API Client (TypeScript)

```typescript
// apps/web/lib/api.ts

import axios, { AxiosInstance } from 'axios';
import { useAuthStore } from '@/stores/authStore';

const createApiClient = (): AxiosInstance => {
  const client = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL + '/v1',
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
      'X-Client': 'web',
      'X-App-Version': process.env.NEXT_PUBLIC_VERSION,
    },
  });

  // Request interceptor — attach access token
  client.interceptors.request.use((config) => {
    const token = useAuthStore.getState().accessToken;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  // Response interceptor — handle token refresh
  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config;
      
      if (error.response?.status === 401 && !original._retry) {
        original._retry = true;
        
        try {
          const refreshToken = useAuthStore.getState().refreshToken;
          const { data } = await client.post('/auth/refresh', { refresh_token: refreshToken });
          
          useAuthStore.getState().setTokens(data.data.access_token, data.data.refresh_token);
          original.headers.Authorization = `Bearer ${data.data.access_token}`;
          
          return client(original);
        } catch {
          useAuthStore.getState().logout();
          window.location.href = '/login';
        }
      }
      
      return Promise.reject(error);
    }
  );

  return client;
};

export const api = createApiClient();
```

---

# 10. FEATURE SPECIFICATIONS (EVERY SCREEN)

## Screen 1: Splash / Landing

```
- App logo animation (500ms)
- Check for existing session
  → Valid session: redirect to Dashboard
  → No session: redirect to Login
- Background: smooth gradient animation
```

## Screen 2: Login

```
ELEMENTS:
- WealthOS logo
- "India ka Financial Advisor"
- Phone number input (auto-format: +91)
- "Send OTP" button
- Divider: "or continue with"
- Google Sign-In button
- Apple Sign-In button (iOS only)
- "New user? Register" link
- Terms & Privacy links

VALIDATION:
- Phone: 10 digits, Indian mobile
- Show error inline, not as alert

BEHAVIOR:
- Auto-detect if user exists (login vs register)
- If new user → after OTP → go to Register
- If existing user → after OTP → go to Dashboard
```

## Screen 3: OTP Verification

```
ELEMENTS:
- "Verify your number" heading
- Phone number shown (masked: +91 98***1234)
- 6-box OTP input (auto-advance on digit entry)
- 30s countdown timer
- "Resend OTP" (active after 30s)
- "Change number" link

BEHAVIOR:
- Auto-paste OTP from SMS (Android)
- Auto-submit when all 6 digits entered
- 3 wrong attempts → lock for 10 minutes
- Success → haptic feedback (mobile)
```

## Screen 4: Registration (New Users Only)

```
ELEMENTS:
- "Tell us about yourself"
- Full name input
- Date of birth (date picker)
- Gender selector (optional)
- City selector (searchable dropdown)
- "Continue" button

VALIDATION:
- Name: 2-100 chars
- Age: must be 18+
```

## Screen 5: Onboarding — 4 Steps

```
STEP 1: FINANCIAL BASICS
- Monthly income (slider + manual input)
- Income type: Salaried / Self-Employed / Business / Freelance
- Employer/business name (optional)
- Job title
- Industry dropdown

STEP 2: EXPENSES & LIABILITIES
- Monthly expenses estimate
- Existing EMIs total
- Number of dependents

STEP 3: CURRENT ASSETS (Quick Add)
- Approximate savings in bank
- Do you have any investments? Y/N
  → If yes: rough total value
- Do you own property? Y/N
- Do you have any loans? Y/N

STEP 4: GOALS (Pick up to 3)
- Emergency fund
- Buy a home
- Children's education
- Retirement
- Travel
- Vehicle
- Marriage
- Business
- Other (custom)

STEP 5: RISK PROFILE QUIZ (5 questions)
Q1: If your investment drops 20%, you would?
Q2: When do you need this money?
Q3: Your investment knowledge is?
Q4: Your primary goal is?
Q5: Your job security is?
→ Calculate: Conservative / Moderate / Aggressive

COMPLETION:
- "Building your personalized roadmap..." (AI processing)
- 3-5 second loading with progress animation
- → Dashboard
```

## Screen 6: Main Dashboard

```
SECTIONS (top to bottom):

1. HEADER
   - "Good morning, Vignesh" 
   - Notification bell (badge count)
   - Avatar → Profile menu

2. NET WORTH CARD (Hero element)
   - Total net worth (large, prominent)
   - Change from last month (+₹X / +X%)
   - Green/red color indicator
   - Tap → Net Worth detail screen

3. QUICK STATS ROW
   - Total Assets | Total Liabilities | Savings Rate%
   - Each tappable → detail screen

4. TOP RECOMMENDATION (AI-generated)
   - Card with priority indicator
   - Title + 1-line description
   - Action button (Start SIP, Buy Insurance, etc.)
   - "X more recommendations →"

5. GOALS PROGRESS
   - Horizontal scroll of goal cards
   - Each shows: name, % complete, amount remaining
   - "+ Add Goal" card at end

6. PORTFOLIO PERFORMANCE
   - Mini chart (7-day or 30-day)
   - Total invested | Current value | Returns%
   - "View portfolio →"

7. AI INSIGHT OF THE DAY
   - One specific, personalized insight
   - Example: "You can save ₹2,340 in tax this month by..."

8. COMMUNITY SNIPPET
   - "People like you are doing this" 
   - Anonymous peer benchmark
   - "See how you compare →"

9. MARKET UPDATES (Pro only)
   - NIFTY, SENSEX quick view
   - Top mover of the day
```

## Screen 7: Net Worth Detail

```
SECTIONS:

1. NET WORTH OVER TIME CHART
   - Line chart: 6M / 1Y / All time toggle
   - Milestone markers on chart
   - Current value prominently displayed

2. ASSETS BREAKDOWN
   - Donut chart with legend
   - Bank & Savings: ₹X
   - Investments: ₹X
   - Property: ₹X
   - Gold/Other: ₹X
   - Each section expandable

3. LIABILITIES BREAKDOWN
   - Home loan: ₹X
   - Personal loan: ₹X
   - Other: ₹X

4. ADD ASSET BUTTONS
   - + Add Bank Account
   - + Add Investment
   - + Add Property
   - + Add Other Asset

5. HISTORY TABLE
   - Monthly snapshots table
   - Date | Net Worth | Change
```

## Screen 8: Investments

```
TABS: All | Mutual Funds | Stocks | Fixed Income | Other

SUMMARY CARD:
- Total invested: ₹X
- Current value: ₹X
- Total returns: ₹X (X%)
- XIRR: X% (Internal Rate of Return)

INVESTMENT LIST:
Each card shows:
- Fund/stock name
- Type badge
- Invested: ₹X → Current: ₹X
- Returns: +₹X (+X%)
- SIP badge if applicable

DETAIL VIEW (tap any investment):
- Full performance chart
- Transaction history
- Returns vs benchmark
- AI commentary on this holding

ADD INVESTMENT:
- Type selection
- Search fund/stock (with autocomplete from our DB)
- Or add manually
- Purchase details form
```

## Screen 9: Financial Goals

```
GOAL LIST:
Each goal card shows:
- Goal icon + name
- Progress bar (%)
- ₹X saved of ₹X target
- On track / Behind / Ahead indicator
- Target date

GOAL DETAIL:
- Progress visualization
- Monthly required savings
- AI-generated plan:
  → "Invest ₹3,500/month in [specific fund] to reach this in [X] months"
- Timeline chart
- Add contribution button
- Transaction history

CREATE GOAL:
- Goal type picker (icons)
- Custom name if "Other"
- Target amount
- Target date
- Current savings toward this goal
→ AI immediately calculates monthly required
```

## Screen 10: AI Wealth Roadmap

```
SECTIONS:

1. ROADMAP SUMMARY
   - Current financial health score (0-100)
   - Score breakdown: Savings | Debt | Investments | Insurance | Emergency
   - "Last updated X days ago" + Refresh button

2. YOUR FINANCIAL TIMELINE
   - Horizontal timeline visualization
   - Age markers
   - Key milestones: Emergency fund, First crore, Home, Retirement
   - Current position marker

3. PRIORITY ACTION CARDS
   - Ordered list of actions (1 through N)
   - Each has:
     → Category tag (Investment / Debt / Insurance / Tax)
     → Impact score (1-10)
     → Time to implement
     → Specific action (e.g., "Start SIP of ₹5,000 in Parag Parikh Flexi Cap Fund")
     → "Do this" button → product link or in-app action
     → "Dismiss" option

4. FINANCIAL HEALTH METRICS
   Metric cards:
   - Emergency fund: X months (target: 6)
   - Debt-to-income ratio: X% (target: <40%)
   - Savings rate: X% (target: >30%)
   - Insurance coverage: Adequate / Insufficient
   - Investment diversification: Score

5. FIRE CALCULATOR
   - Your FIRE number: ₹X crore
   - At current savings rate: age X
   - "What if I save X% more?" slider
   - Projected FIRE date updates in real-time

6. TAX SAVINGS SECTION
   - Estimated tax liability
   - Section 80C utilization (of ₹1.5L limit)
   - Recommended tax-saving instruments
   - Potential savings: ₹X
```

## Screen 11: AI Advisor Chat

```
ELEMENTS:
- Chat interface (WhatsApp-style)
- Message history with timestamps
- Suggested prompts at start:
  → "What should I do with ₹50,000?"
  → "How to reach ₹1 crore faster?"
  → "Should I prepay my home loan?"
  → "Best SIP funds for me right now?"
  → "How much insurance do I need?"
- Message input + send button
- "Powered by AI" disclaimer
- Sources shown for factual claims

AI BEHAVIOR:
- Always has full user financial context
- Gives specific recommendations (not generic)
- Asks clarifying questions when needed
- Shows calculations transparently
- Suggests actions that can be done in-app

PRO GATE:
- Free: 10 AI messages/month
- Pro: Unlimited
- Show counter for free users
```

## Screen 12: Community

```
TABS: Feed | Leaderboard | Peers

FEED:
- Anonymous posts from users
- Post types:
  → Milestones ("Hit ₹10L savings!")
  → Questions ("Best NPS fund?")
  → Tips ("This tax hack saved me ₹20K")
  → Wins ("Paid off my car loan!")
- Like, comment, share
- Report button
- Create post FAB button

LEADERBOARD:
- Top wealth builders this month
- All anonymous (username only)
- Filters: age group, city tier, industry

PEERS (Your Cohort):
- "People like you" stats
- Average net worth
- Average savings rate
- Top investments in your cohort
- How you rank (percentile)
```

## Screen 13: Settings

```
SECTIONS:

ACCOUNT:
- Profile photo + name
- Phone number
- Email (add/change)
- Date of birth
- City

FINANCIAL PROFILE:
- Monthly income (update)
- Risk appetite (retake quiz)

SECURITY:
- Active sessions list (with device info)
- Revoke specific sessions
- Enable/disable biometric login
- Change PIN

NOTIFICATIONS:
- Toggle each type:
  → Weekly wealth summary
  → Goal milestones
  → New recommendations
  → Market alerts (Pro)
  → SIP reminders
  → Community replies

SUBSCRIPTION:
- Current plan
- Upgrade CTA
- Billing history
- Cancel subscription

DATA & PRIVACY:
- Download my data (DPDPA compliance)
- Delete account
- Privacy policy
- What data we collect

ABOUT:
- App version
- Terms of service
- Contact support
- Rate the app
```

---

# 11. AI/ML ENGINE

## Architecture

```
User Query → Context Builder → Prompt Builder → Claude API → Response Parser → User
                    ↑
            User Financial Profile
            + Market Data
            + RAG (Financial Knowledge Base)
```

## Context Builder

```python
# services/ai-engine/app/services/context_builder.py

class FinancialContextBuilder:
    def build_user_context(self, user_id: str) -> dict:
        """Build complete financial context for AI prompts"""
        
        profile = self.db.get_financial_profile(user_id)
        net_worth = self.db.get_latest_net_worth(user_id)
        goals = self.db.get_active_goals(user_id)
        investments = self.db.get_investments_summary(user_id)
        loans = self.db.get_loans(user_id)
        
        return {
            "user": {
                "age": profile.age,
                "city_tier": profile.city_tier,
                "income_type": profile.income_type,
                "industry": profile.industry,
                "years_experience": profile.years_experience,
            },
            "finances": {
                "monthly_income": float(profile.monthly_income),
                "monthly_expenses": float(profile.monthly_expenses),
                "existing_emi": float(profile.existing_emi),
                "savings_rate": float(profile.savings_rate),
                "net_worth": float(net_worth.net_worth),
                "total_assets": float(net_worth.total_assets),
                "total_liabilities": float(net_worth.total_liabilities),
            },
            "investments": {
                "total_invested": float(investments.total_invested),
                "current_value": float(investments.current_value),
                "asset_allocation": investments.allocation_breakdown,
                "has_sip": investments.has_active_sip,
            },
            "loans": [
                {
                    "type": loan.loan_type,
                    "outstanding": float(loan.outstanding_amount),
                    "emi": float(loan.emi_amount),
                    "interest_rate": float(loan.interest_rate),
                }
                for loan in loans
            ],
            "goals": [
                {
                    "name": goal.goal_name,
                    "target": float(goal.target_amount),
                    "current": float(goal.current_amount),
                    "timeline_months": goal.months_remaining,
                }
                for goal in goals
            ],
            "risk_profile": profile.risk_appetite,
            "financial_knowledge": profile.financial_knowledge,
        }
```

## Roadmap Generator

```python
# services/ai-engine/app/services/roadmap_generator.py

class WealthRoadmapGenerator:
    def __init__(self):
        self.client = anthropic.Anthropic()
    
    async def generate_roadmap(self, user_context: dict) -> WealthRoadmap:
        
        system_prompt = """You are WealthOS AI, India's most trusted financial advisor.
        You give specific, actionable, personalized financial guidance.
        
        RULES:
        - Never give generic advice. Always be specific to numbers provided.
        - Use simple English + Hindi terms where natural (SIP, EMI are fine)
        - Give exact fund names, amounts, and timelines
        - Always explain WHY before WHAT
        - Prioritize by financial impact, not complexity
        - Be honest about risks, don't oversell
        
        Respond ONLY in valid JSON matching the WealthRoadmap schema."""
        
        user_prompt = f"""
        Generate a comprehensive wealth roadmap for this person:
        
        {json.dumps(user_context, indent=2)}
        
        Current market context:
        - NIFTY 50 trailing P/E: {self.get_market_pe()}
        - 10-year G-Sec yield: {self.get_gsec_yield()}%
        - Inflation (CPI): {self.get_inflation()}%
        - Repo rate: {self.get_repo_rate()}%
        
        Generate a roadmap with:
        1. Financial health score (0-100) with breakdown
        2. Top 5 priority actions (specific, actionable)
        3. 10-year wealth projection (3 scenarios: conservative, base, optimistic)
        4. Emergency fund status and recommendation
        5. Insurance gap analysis
        6. Tax optimization opportunities
        7. Debt optimization strategy
        8. Investment allocation recommendation
        """
        
        response = self.client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=4000,
            system=system_prompt,
            messages=[{"role": "user", "content": user_prompt}]
        )
        
        roadmap_data = json.loads(response.content[0].text)
        return WealthRoadmap(**roadmap_data)
```

## AI Chat Handler

```python
# services/ai-engine/app/routers/chat.py

@router.post("/chat/sessions/{session_id}/messages")
async def send_message(
    session_id: str,
    request: ChatMessageRequest,
    user_context: dict = Depends(get_user_context),
):
    # Get conversation history
    history = await db.get_chat_history(session_id, limit=20)
    
    # Build messages array
    messages = [
        {"role": msg.role, "content": msg.content}
        for msg in history
    ]
    messages.append({"role": "user", "content": request.message})
    
    system = f"""You are WealthOS AI advisor for this specific user:

THEIR FINANCIAL PROFILE:
{json.dumps(user_context, indent=2)}

You have full access to their financial data. Give specific advice based on THEIR actual numbers.
Never say "I don't have access to your data" — you do.
Keep responses concise (under 200 words unless complex calculation needed).
Always end with one clear next action they can take today."""

    response = anthropic_client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=1000,
        system=system,
        messages=messages,
    )
    
    ai_message = response.content[0].text
    
    # Save to DB
    await db.save_message(session_id, "user", request.message)
    await db.save_message(session_id, "assistant", ai_message)
    
    return {"message": ai_message}
```

---

# 12. INFRASTRUCTURE & DEVOPS

## Kubernetes Deployment Structure

```yaml
# infrastructure/kubernetes/base/deployments/core-api.yaml

apiVersion: apps/v1
kind: Deployment
metadata:
  name: core-api
  namespace: wealthos
spec:
  replicas: 3
  selector:
    matchLabels:
      app: core-api
  template:
    metadata:
      labels:
        app: core-api
    spec:
      containers:
      - name: core-api
        image: ECR_URI/wealthos/core-api:latest
        ports:
        - containerPort: 8001
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: redis-credentials
              key: url
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8001
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 8001
          initialDelaySeconds: 5
          periodSeconds: 5
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: core-api-hpa
  namespace: wealthos
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: core-api
  minReplicas: 3
  maxReplicas: 20
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

## Terraform — AWS Infrastructure

```hcl
# infrastructure/terraform/modules/eks/main.tf

module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.0"

  cluster_name    = "wealthos-${var.environment}"
  cluster_version = "1.29"

  vpc_id     = var.vpc_id
  subnet_ids = var.private_subnet_ids

  eks_managed_node_groups = {
    general = {
      instance_types = ["t3.medium"]
      min_size       = 2
      max_size       = 10
      desired_size   = 3
    }
    
    compute = {
      instance_types = ["c5.xlarge"]
      min_size       = 0
      max_size       = 5
      desired_size   = 1
      
      taints = [{
        key    = "workload"
        value  = "compute"
        effect = "NO_SCHEDULE"
      }]
    }
  }
}

module "rds" {
  source  = "terraform-aws-modules/rds/aws"
  
  identifier = "wealthos-${var.environment}"
  engine     = "postgres"
  engine_version = "16.1"
  
  instance_class = var.environment == "prod" ? "db.t3.large" : "db.t3.small"
  
  allocated_storage     = 100
  max_allocated_storage = 500
  
  multi_az = var.environment == "prod"
  
  backup_retention_period = 7
  deletion_protection     = var.environment == "prod"
}
```

## CI/CD Pipeline

```yaml
# .github/workflows/deploy.yml

name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v4
    
    - name: Run Rust tests
      run: cargo test --workspace
    
    - name: Run TypeScript tests
      run: pnpm test
    
    - name: Run Python tests
      run: pytest services/ai-engine

  build-and-push:
    needs: test
    runs-on: ubuntu-latest
    strategy:
      matrix:
        service: [gateway, auth, core-api, ai-engine, market-data, notification]
    
    steps:
    - uses: actions/checkout@v4
    
    - name: Configure AWS credentials
      uses: aws-actions/configure-aws-credentials@v4
      with:
        aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
        aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
        aws-region: ap-south-1
    
    - name: Login to ECR
      uses: aws-actions/amazon-ecr-login@v2
    
    - name: Build and push
      run: |
        docker build -t $ECR_URI/wealthos/${{ matrix.service }}:$GITHUB_SHA \
          ./services/${{ matrix.service }}
        docker push $ECR_URI/wealthos/${{ matrix.service }}:$GITHUB_SHA

  deploy:
    needs: build-and-push
    runs-on: ubuntu-latest
    steps:
    - name: Update manifests and deploy via ArgoCD
      run: |
        argocd app sync wealthos-${{ github.ref_name }}
        argocd app wait wealthos-${{ github.ref_name }} --health
```

## Local Development (Docker Compose)

```yaml
# docker-compose.yml

version: '3.9'

services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: wealthos_dev
      POSTGRES_USER: wealthos
      POSTGRES_PASSWORD: devpassword
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    environment:
      KAFKA_BROKER_ID: 1
      KAFKA_ZOOKEEPER_CONNECT: zookeeper:2181
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://localhost:9092
    ports:
      - "9092:9092"
    depends_on:
      - zookeeper

  zookeeper:
    image: confluentinc/cp-zookeeper:7.5.0
    environment:
      ZOOKEEPER_CLIENT_PORT: 2181

  clickhouse:
    image: clickhouse/clickhouse-server:23.8
    ports:
      - "8123:8123"
      - "9000:9000"

  gateway:
    build: ./services/gateway
    ports:
      - "8000:8000"
    environment:
      - RUST_LOG=debug
    depends_on: [postgres, redis]

  core-api:
    build: ./services/core-api
    ports:
      - "8001:8001"
    environment:
      - DATABASE_URL=postgresql://wealthos:devpassword@postgres/wealthos_dev
      - REDIS_URL=redis://redis:6379
      - KAFKA_BROKERS=kafka:9092
      - RUST_LOG=debug
    depends_on: [postgres, redis, kafka]

  ai-engine:
    build: ./services/ai-engine
    ports:
      - "8002:8002"
    environment:
      - DATABASE_URL=postgresql://wealthos:devpassword@postgres/wealthos_dev
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
    depends_on: [postgres]

volumes:
  postgres_data:
```

---

# 13. SECURITY ARCHITECTURE

## Layers of Security

```
1. NETWORK LAYER
   - All traffic HTTPS/TLS 1.3
   - AWS WAF on CloudFront
   - DDoS protection (AWS Shield Standard)
   - VPC — services not exposed to internet directly
   - Security groups — principle of least access

2. API LAYER
   - JWT authentication on every request
   - Rate limiting per user + per IP
   - CORS whitelist (only our domains)
   - Request size limits
   - Input sanitization (SQL injection, XSS)

3. APPLICATION LAYER
   - RBAC on every endpoint
   - User can only access own data
   - Audit log for sensitive operations
   - PAN/Aadhaar encrypted at rest (AES-256)

4. DATA LAYER
   - PostgreSQL encryption at rest (AWS RDS)
   - Backups encrypted
   - No PII in logs
   - Redis data encrypted in transit

5. SECRETS MANAGEMENT
   - All secrets in AWS Secrets Manager
   - Zero secrets in code or env files in production
   - Automatic secret rotation
   - IAM roles for service-to-service auth
```

## Rate Limiting (Rust)

```rust
// services/gateway/src/middleware/rate_limit.rs

pub struct RateLimiter {
    redis: deadpool_redis::Pool,
}

impl RateLimiter {
    pub async fn check(&self, key: &str, limit: u64, window_secs: u64) -> Result<(), RateLimitError> {
        let mut conn = self.redis.get().await?;
        
        let count: u64 = redis::pipe()
            .atomic()
            .incr(&key, 1)
            .expire(&key, window_secs as i64)
            .query_async(&mut conn)
            .await?;
        
        if count > limit {
            return Err(RateLimitError::Exceeded {
                limit,
                reset_in: self.get_ttl(&key).await?,
            });
        }
        
        Ok(())
    }
}

// Limits per endpoint type:
// POST /auth/send-otp     → 3 per 10 min per identifier
// POST /auth/verify-otp  → 5 per 10 min per identifier
// POST /chat/messages    → 60 per hour (free), unlimited (pro)
// GET  /roadmap          → 5 generations per day
// General API            → 100 req/min per user
```

---

# 14. COMPLIANCE (SEBI, DPDPA, RBI)

## SEBI Compliance

```
For investment recommendations:
- Register as SEBI Investment Adviser (IA) — ₹10,000 registration fee
- Requirement: Min 2 years experience + NISM certification
- Must display IA registration number in app
- Disclaimer on every recommendation:
  "Investments are subject to market risk. 
   This is informational, not personalized advice. 
   Please consult a SEBI registered advisor."
- Cannot guarantee returns
- Must maintain suitability assessment records (the onboarding quiz)
- Annual compliance audit
```

## DPDPA 2023 Compliance

```
Digital Personal Data Protection Act requirements:
- Explicit consent before collecting each data category
- Data processing purpose stated clearly
- Right to access: export all user data (we build this)
- Right to deletion: delete account deletes all data
- Data breach notification within 72 hours
- Privacy policy in clear language (no legal jargon)
- Consent can be withdrawn at any time
- No data sold to third parties
- Data residency: all data stored in India (ap-south-1)
```

## Implementation

```rust
// Consent tracking
CREATE TABLE user_consents (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    consent_type    VARCHAR(100) NOT NULL,   -- data_processing, marketing, analytics
    granted         BOOLEAN NOT NULL,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

// Data export endpoint
GET /users/me/data-export
→ Returns ZIP with all user data in JSON format
→ Queued as async job (large users)
→ Email link when ready

// Account deletion
DELETE /users/me
→ Soft delete first (30-day recovery window)
→ Hard delete after 30 days
→ Anonymizes analytics data (keeps cohort stats)
```

---

# 15. MONETIZATION IMPLEMENTATION

## Revenue Streams (Technical Implementation)

```
STREAM 1: SUBSCRIPTIONS

Plans:
- Free: Basic dashboard, 10 AI messages/month, manual asset entry
- Pro (₹299/month or ₹2,499/year): 
  Unlimited AI, market data, auto-sync, detailed analytics
- Enterprise (₹499/employee/month):
  All Pro + team dashboard, bulk onboarding, HR integration API

Payment Gateway: Cashfree
- Subscription creation API
- Auto-debit via UPI mandate / card
- Webhook for payment events
- Invoice generation

STREAM 2: FINANCIAL PRODUCT DISTRIBUTION

When AI recommends:
- Mutual fund → Deep link to Kuvera/Groww with our ref code
- Insurance → API integration with PolicyBazaar
- Fixed deposits → Smallcase FD marketplace
- Loans → Refer to BankBazaar

Revenue model:
- Mutual fund: Trail commission (0.5-1% of AUM annually)
- Insurance: One-time commission (15-30% of premium)
- FD/Loan referral: ₹500-5,000 per successful lead

STREAM 3: B2B EMPLOYER API

Employers pay to offer WealthOS as employee benefit:
- Bulk user provisioning API
- Aggregate (anonymous) workforce financial health reports
- HR dashboard: savings rates, debt levels, retirement readiness
- Webhook for payroll integration
- Custom branding option

Pricing: ₹200-500 per employee per month
Target: 50 companies × 500 employees × ₹300 = ₹75L/month
```

---

# 16. PERFORMANCE TARGETS

| Metric | Target | Measurement |
|--------|--------|-------------|
| API response time (P50) | < 100ms | Prometheus |
| API response time (P99) | < 500ms | Prometheus |
| AI response time | < 3s | Prometheus |
| Uptime | 99.9% | PagerDuty |
| Database query time | < 50ms | SQLx metrics |
| Mobile app launch | < 2s | Firebase Performance |
| Web Core Vitals LCP | < 2.5s | Lighthouse |
| Web Core Vitals FID | < 100ms | Lighthouse |
| Concurrent users supported | 10,000 | Load testing |

---

# 17. SCALING STRATEGY

## Phase 1: 0 → 10,000 users (Months 1-6)
```
- Single region (ap-south-1)
- 3-node EKS cluster
- RDS db.t3.medium
- Manual deployment acceptable
- Cost: ~₹50,000/month
```

## Phase 2: 10,000 → 100,000 users (Months 6-18)
```
- Add read replicas to PostgreSQL
- ElastiCache Redis cluster mode
- CDN for static assets
- Kafka cluster (3 brokers)
- Dedicated AI service scaling
- Cost: ~₹2,00,000/month
```

## Phase 3: 100,000 → 1,000,000 users (Year 2+)
```
- Multi-AZ deployment
- Database sharding by user_id
- ClickHouse for analytics (move from PG)
- Separate microservices per domain
- Global CDN
- Cost: ~₹10,00,000/month
```

---

# 18. LAUNCH SEQUENCE

## Month 1-2: Foundation
```
- [ ] Monorepo setup
- [ ] Local dev environment (Docker Compose)
- [ ] Database schema + migrations
- [ ] Auth service (OTP + Google OAuth)
- [ ] Basic user profile API
- [ ] Financial profile API
- [ ] Core dashboard (manual asset entry)
- [ ] Onboarding flow (web)
```

## Month 3-4: Core Features
```
- [ ] Net worth calculation engine
- [ ] Investment tracking
- [ ] Loan tracking
- [ ] Goals engine
- [ ] Basic AI roadmap (Claude integration)
- [ ] Mobile app (React Native)
- [ ] Subscription + payments (Cashfree)
```

## Month 5-6: AI & Intelligence
```
- [ ] AI chat advisor
- [ ] Recommendations engine
- [ ] Market data integration (AMFI, NSE)
- [ ] Community features
- [ ] Push notifications
- [ ] Analytics dashboard (admin)
```

## Month 7-8: Scale & Compliance
```
- [ ] SEBI IA registration application
- [ ] DPDPA compliance audit
- [ ] Performance optimization
- [ ] Security penetration test
- [ ] Load testing
- [ ] Production infrastructure (Terraform)
- [ ] CI/CD pipeline
- [ ] Monitoring + alerting
```

## Month 9: Launch
```
- [ ] Beta with 100 users (from Tiding network)
- [ ] Bug fixes
- [ ] App Store + Play Store submission
- [ ] Product Hunt launch
- [ ] PR/media outreach
- [ ] B2B pilot with 2 companies
```

---

# APPENDIX: KEY ENVIRONMENT VARIABLES

```env
# Core
APP_ENV=production
BIND_ADDR=0.0.0.0:8001
LOG_LEVEL=info

# Database
DATABASE_URL=postgresql://user:pass@host:5432/wealthos
DATABASE_MAX_CONNECTIONS=25

# Redis
REDIS_URL=redis://host:6379

# Kafka
KAFKA_BROKERS=broker1:9092,broker2:9092

# JWT
JWT_SECRET=<256-bit-secret>
JWT_EXPIRY_SECS=900
REFRESH_TOKEN_EXPIRY_DAYS=30

# External APIs
ANTHROPIC_API_KEY=<key>
TWILIO_ACCOUNT_SID=<sid>         # SMS
TWILIO_AUTH_TOKEN=<token>
SENDGRID_API_KEY=<key>            # Email
CASHFREE_APP_ID=<id>              # Payments
CASHFREE_SECRET_KEY=<key>
GOOGLE_CLIENT_ID=<id>             # OAuth
GOOGLE_CLIENT_SECRET=<secret>
AWS_REGION=ap-south-1
AWS_S3_BUCKET=wealthos-documents

# Feature Flags
ENABLE_COMMUNITY=true
ENABLE_MARKET_DATA=true
FREE_AI_MESSAGES_PER_MONTH=10
```

---

*WealthOS — Built for India's wealth builders*
*© 2026 Tiding Technologies Pvt. Ltd.*
*Document Version 1.0 — Confidential*
