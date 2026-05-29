# WealthOS — Build Prompt Plan

Each phase has a prompt to paste into Claude Code.
After each phase: review → test → commit → then proceed to next.
Mark phases [x] as completed.

---

## PHASE 1: Project Foundation
**Status: [ ] Not started**

```
Read CLAUDE.md and SPEC.md fully before doing anything.

Set up the complete WealthOS monorepo foundation:

1. Create Cargo.toml workspace at root with members:
   services/gateway, services/auth, services/core-api, 
   services/market-data, services/notification

2. Create each Rust service with:
   - Cargo.toml with correct dependencies from CLAUDE.md tech stack
   - src/main.rs with basic Axum server setup
   - src/config.rs loading from environment variables
   - src/errors.rs with AppError enum implementing IntoResponse
   - /health endpoint returning 200 OK

3. Create pnpm-workspace.yaml for JS monorepo

4. Create docker-compose.yml with:
   - postgres:16
   - redis:7-alpine
   - zookeeper + kafka (confluentinc)
   - clickhouse
   - All 5 Rust services
   - Port mappings as per CLAUDE.md

5. Create .env.example with all required variables from SPEC.md Appendix

6. Create migrations/ directory with first migration:
   001_initial_schema.sql — paste the COMPLETE schema from SPEC.md Section 5

7. Create sqlx-data.json placeholder

8. Verify: cargo check --workspace passes with zero errors
9. Verify: docker-compose up -d starts all services without errors

Commit: "feat: monorepo foundation, docker-compose, initial schema"
```

---

## PHASE 2: Auth Service (Complete)
**Status: [ ] Not started**

```
Read SPEC.md Section 6 (Authentication) fully.

Build the complete Auth Service at services/auth/:

1. handlers/
   - send_otp.rs — rate limited, stores hashed OTP, sends via SMS/email stub
   - verify_otp.rs — verifies hash, creates/gets user, returns JWT + refresh token
   - google_oauth.rs — Google OAuth flow
   - refresh.rs — refresh access token
   - logout.rs — invalidates session
   - sessions.rs — list and revoke sessions

2. services/
   - jwt.rs — Claims struct, generate_access_token, verify_token
   - otp.rs — generate_otp (6 digit), hash_otp (argon2), verify_otp_hash
   - password.rs — hash_password, verify_password (argon2)

3. db/
   - queries.rs — all DB operations (get_or_create_user, store_otp, create_session, etc.)

4. middleware/
   - rate_limit.rs — Redis-based sliding window rate limiter
     * 3 OTP sends per 10 min per identifier
     * 5 OTP verify attempts per 10 min per identifier

5. All DB queries use SQLx with compile-time verification

6. Write tests for:
   - OTP generation and hashing
   - JWT generation and verification  
   - Rate limiter logic

7. Verify: cargo test -p wealthos-auth passes
8. Verify: Manual test — POST /v1/auth/send-otp with valid phone returns 200

Commit: "feat: complete auth service with OTP, JWT, sessions"
```

---

## PHASE 3: API Gateway
**Status: [ ] Not started**

```
Read SPEC.md Section 7 (API Design) for routing structure.

Build the API Gateway at services/gateway/:

1. middleware/
   - auth.rs — extract + verify JWT from Authorization header, inject user_id into request extensions
   - rate_limit.rs — global rate limiting (100 req/min per user)
   - cors.rs — CORS with whitelist of our domains

2. router.rs — proxy routing to downstream services:
   /v1/auth/* → auth service (8001) — NO auth middleware
   /v1/users/* → core-api (8002) — WITH auth middleware
   /v1/networth/* → core-api — WITH auth middleware
   /v1/investments/* → core-api — WITH auth middleware
   /v1/goals/* → core-api — WITH auth middleware
   /v1/loans/* → core-api — WITH auth middleware
   /v1/roadmap/* → ai-engine (8003) — WITH auth middleware
   /v1/chat/* → ai-engine — WITH auth middleware
   /v1/market/* → market-data (8004) — WITH auth middleware
   /v1/community/* → core-api — WITH auth middleware

3. Standardized error responses matching SPEC.md Section 7 response format

4. Request ID injection (UUID in X-Request-ID header, included in all responses)

5. Request/response logging via tracing (NO logging of Authorization headers or PAN)

6. Verify: Gateway correctly routes to each service
7. Verify: JWT validation blocks unauthenticated requests to protected routes

Commit: "feat: API gateway with auth middleware, routing, rate limiting"
```

---

## PHASE 4: Financial Profile & Onboarding API
**Status: [ ] Not started**

```
Read SPEC.md Section 5 (DB Schema) for financial_profiles table.
Read SPEC.md Section 10 (Onboarding screens 4-5).

Build in services/core-api/:

1. handlers/user.rs:
   GET  /users/me — return full user profile
   PATCH /users/me — update name, avatar_url, preferred_language
   DELETE /users/me — soft delete (set is_active=false)

2. handlers/financial_profile.rs:
   GET  /users/me/financial-profile
   POST /users/me/financial-profile — create (onboarding step)
   PATCH /users/me/financial-profile — update

3. Validation (validator crate):
   - monthly_income: must be > 0
   - risk_appetite: must be one of conservative/moderate/aggressive
   - income_type: must be valid enum value

4. After financial profile created:
   - Publish user.profile_completed event to Kafka topic "user.events"
   - Calculate and store initial net_worth_snapshot

5. db/ queries for all above operations

6. Write integration tests using a test database

7. Verify: Full onboarding flow works end to end:
   Register → verify OTP → POST /users/me/financial-profile → GET /users/me/financial-profile

Commit: "feat: user profile and financial onboarding API"
```

---

## PHASE 5: Asset Tracking APIs
**Status: [ ] Not started**

```
Read SPEC.md Section 5 (bank_accounts, investments, properties, loans tables).
Read SPEC.md Section 7 (asset endpoints).

Build in services/core-api/handlers/:

1. accounts.rs — CRUD for bank_accounts
   - Ownership check on every operation (user_id from JWT must match)
   - Balance cannot be negative

2. investments.rs — CRUD for investments
   - Support all investment_type values from schema
   - On create/update: recalculate returns_percent
   - Bulk import endpoint: POST /investments/bulk (array of investments)

3. properties.rs — CRUD for properties

4. loans.rs — CRUD for loans
   - Calculate months_remaining from end_date
   - GET /loans/analysis — returns:
     * Total EMI burden
     * Debt-to-income ratio
     * Highest interest rate loan (prepayment recommendation)

5. Net worth calculation service (services/wealth_calculator.rs):
   - Sums all assets and liabilities for a user
   - Creates net_worth_snapshot on any asset/liability change
   - Runs via Kafka consumer listening to asset.changed events

6. GET /networth — calls wealth_calculator, returns current summary
7. GET /networth/history — returns last 24 monthly snapshots

8. Write tests for wealth_calculator with various asset combinations

Commit: "feat: complete asset tracking — accounts, investments, properties, loans, net worth"
```

---

## PHASE 6: Goals Engine
**Status: [ ] Not started**

```
Read SPEC.md Section 5 (financial_goals, goal_contributions).
Read SPEC.md Section 10 (Goals screen).

Build in services/core-api/handlers/goals.rs:

1. CRUD for financial_goals
2. POST /goals/:id/contribute — log a contribution, update current_amount
3. GET /goals/:id/progress — returns:
   - Percentage complete
   - Amount remaining
   - Months remaining to target_date
   - Required monthly savings to hit target
   - On track / behind / ahead status
   - Monthly contribution history (chart data)

4. Goal calculator service:
   - calculate_monthly_required(target_amount, current_amount, target_date, expected_return) 
   - Use compound interest formula
   - Expected return based on risk_appetite:
     * conservative: 8% per year
     * moderate: 11% per year
     * aggressive: 14% per year

5. On goal creation: immediately calculate and store monthly_required field

6. Kafka event: goal.milestone published when progress crosses 25%, 50%, 75%, 100%

Commit: "feat: goals engine with progress tracking and milestone events"
```

---

## PHASE 7: AI Engine — Roadmap & Chat
**Status: [ ] Not started**

```
Read SPEC.md Section 11 (AI Engine) completely.
This is Python/FastAPI at services/ai-engine/

1. app/main.py — FastAPI app with routes

2. app/services/context_builder.py:
   - Fetches complete user financial context from PostgreSQL
   - Formats as structured dict for Claude prompts
   - Includes: profile, net_worth, goals, investments, loans

3. app/routers/roadmap.py:
   GET  /roadmap — fetch latest active roadmap for user
   POST /roadmap/generate — call Claude, store result, return roadmap
   
   Claude system prompt (from SPEC.md Section 11):
   - Include full user financial context
   - Include current market data (repo rate, inflation, NIFTY P/E)
   - Request JSON response matching WealthRoadmap schema
   - Schema: health_score, priority_actions (5), projections (3 scenarios), 
     emergency_status, insurance_gap, tax_opportunities, debt_strategy

4. app/routers/chat.py:
   POST /chat/sessions — create session
   GET  /chat/sessions/:id — get with message history
   POST /chat/sessions/:id/messages — send message, get AI response
   
   - Always inject full user financial context in system prompt
   - Maintain conversation history (last 20 messages)
   - Store all messages to DB

5. app/routers/recommendations.py:
   POST /recommendations/generate — generate 5-10 recommendations from roadmap data
   Each recommendation: category, title, description, action_type, impact_score, metadata

6. Rate limiting: 10 AI messages/month for free tier (check Redis counter)

7. Error handling: Claude API errors return 503 with retry-after header

Commit: "feat: AI engine — roadmap generation, chat advisor, recommendations"
```

---

## PHASE 8: Market Data Service
**Status: [ ] Not started**

```
Read SPEC.md Section 8 (Market Data Service).

Build services/market-data/ in Rust:

1. feeds/mf.rs — AMFI NAV fetcher:
   - Fetch https://www.amfiindia.com/spages/NAVAll.txt daily at 11:30 PM
   - Parse pipe-delimited format
   - Upsert to mutual_funds table in batches of 500
   - Cache results in Redis with 24h TTL

2. feeds/rbi.rs — RBI rates:
   - Repo rate, inflation, bank rates
   - Fetch weekly from RBI API
   - Store in Redis with key "market:rates"

3. feeds/nse.rs — Index data:
   - NIFTY 50, NIFTY Midcap, SENSEX
   - Fetch every 5 minutes during market hours (9:15 AM - 3:30 PM IST weekdays)
   - Store in Redis with 5-minute TTL

4. handlers/market.rs:
   GET /market/mutual-funds?q=<search>&category=<cat> — search with filters
   GET /market/mutual-funds/:code — specific fund details + historical NAV
   GET /market/rates — current RBI rates
   GET /market/indices — NIFTY, SENSEX current values

5. Scheduled job manager using tokio-cron-scheduler

Commit: "feat: market data service — mutual funds, RBI rates, index data"
```

---

## PHASE 9: Notification Service
**Status: [ ] Not started**

```
Build services/notification/ in Rust:

1. Kafka consumer listening to:
   - user.events (login, registration)
   - goal.milestone (25%, 50%, 75%, 100% progress)
   - recommendation.new
   - payment.success / payment.failed

2. channels/
   - push.rs — FCM (Firebase Cloud Messaging) for mobile push
   - email.rs — SendGrid integration
   - sms.rs — Twilio SMS (OTP + critical alerts)

3. templates/ — message templates for each event type

4. handlers/notifications.rs in core-api:
   GET  /notifications — list user notifications (paginated)
   PATCH /notifications/:id/read
   POST /notifications/mark-all-read
   PATCH /notifications/preferences — toggle each notification type

5. Push notification preferences stored in financial_profiles or separate table

Commit: "feat: notification service — push, email, SMS via Kafka events"
```

---

## PHASE 10: Subscriptions & Payments
**Status: [ ] Not started**

```
Read SPEC.md Section 15 (Monetization).

Build in services/core-api/:

1. handlers/subscriptions.rs:
   GET  /subscriptions/plans — list all plans with features
   GET  /subscriptions/current — user's current subscription
   POST /subscriptions/upgrade — create Cashfree order, return payment URL
   POST /subscriptions/cancel — cancel with reason, maintain until period end
   GET  /subscriptions/invoices — billing history

2. Cashfree integration:
   - POST /payments/create-order — create order via Cashfree API
   - POST /payments/webhook — verify signature, update subscription status
   - Cashfree webhook secret validation (HMAC-SHA256)

3. Feature gate middleware:
   - check_feature(feature: Feature, user: &User) → bool
   - Features: AI_UNLIMITED, MARKET_DATA, AUTO_SYNC, ADVANCED_ANALYTICS
   - Free tier: AI limited to 10 messages/month (track in Redis)

4. Insert default "free" subscription on user creation

5. Seed subscription_plans table in migration

Commit: "feat: subscriptions, Cashfree payments, feature gating"
```

---

## PHASE 11: Web Frontend — Auth & Onboarding
**Status: [ ] Not started**

```
Read SPEC.md Section 10 (Screens 1-5: Splash, Login, OTP, Register, Onboarding).

Build apps/web/ with Next.js 14:

1. lib/api.ts — Axios instance with:
   - Base URL from NEXT_PUBLIC_API_URL
   - Request interceptor: attach access token
   - Response interceptor: auto-refresh on 401
   - Standard error handling

2. stores/authStore.ts — Zustand store:
   - accessToken, refreshToken, user
   - setTokens, setUser, logout actions
   - Persist to localStorage

3. app/(auth)/login/page.tsx:
   - Phone input with +91 prefix
   - "Send OTP" → POST /auth/send-otp
   - Google OAuth button
   - Responsive, mobile-first design

4. app/(auth)/otp/page.tsx:
   - 6-box OTP input (auto-advance)
   - 30s countdown + resend
   - Auto-submit on completion

5. app/(onboarding)/ — 5-step flow:
   - Step 1: Basic info (name, DOB, city)
   - Step 2: Income details
   - Step 3: Expenses + liabilities
   - Step 4: Goal selection (icon grid)
   - Step 5: Risk profile quiz
   - Progress bar showing steps
   - All validated with Zod schemas

6. Route protection:
   - Unauthenticated → /login
   - Authenticated, no profile → /onboarding/step-1
   - Authenticated, profile complete → /dashboard

Design requirements:
- Dark theme with deep navy/slate palette
- Clean financial app aesthetic — no gradients, sharp typography
- Mobile-first (works perfectly on 375px width)
- Loading states on every API call
- Error messages inline (never alert popups)

Commit: "feat: web app auth flow and onboarding (5 steps)"
```

---

## PHASE 12: Web Frontend — Core Dashboard
**Status: [ ] Not started**

```
Read SPEC.md Section 10 (Screen 6: Dashboard, Screen 7: Net Worth).

Build apps/web/app/(dashboard)/:

1. Layout: sidebar nav (desktop) + bottom nav (mobile)
   Navigation: Dashboard, Net Worth, Investments, Goals, Loans, Roadmap, AI Advisor, Community

2. page.tsx (Main Dashboard):
   - Net worth hero card with month-over-month change
   - Quick stats row: Assets | Liabilities | Savings Rate
   - Top recommendation card (from /recommendations)
   - Goals horizontal scroll
   - Portfolio mini-chart
   - AI insight of the day
   - All data via TanStack Query with proper loading/error states

3. components/charts/NetWorthChart.tsx:
   - Recharts LineChart
   - 6M / 1Y / All time toggle
   - Smooth curve, no dots
   - Gradient fill under line
   - Currency formatted Y-axis (₹ in lakhs/crores)
   - Responsive (uses ResponsiveContainer)

4. networth/page.tsx:
   - Historical chart (full page)
   - Assets donut chart (PortfolioDonut.tsx)
   - Liabilities breakdown
   - Add asset quick actions

5. useNetWorth hook — TanStack Query with 5-minute stale time
6. Currency formatter — ₹1,23,456 format (Indian numbering system)
7. Skeleton loading states for all cards

Commit: "feat: web dashboard — net worth, charts, goal cards, recommendations"
```

---

## PHASE 13: Web Frontend — Investments, Goals, Roadmap
**Status: [ ] Not started**

```
Read SPEC.md Section 10 (Screens 8-10: Investments, Goals, Roadmap).

1. investments/page.tsx:
   - Tabs: All | Mutual Funds | Stocks | Fixed Income | Other
   - Summary card: Invested vs Current vs Returns (XIRR)
   - Investment list with performance indicators
   - Add investment modal (type → search/manual → details)

2. goals/page.tsx:
   - Goal cards with progress bars
   - Color-coded status (on-track green, behind red, ahead blue)
   - Create goal drawer (type picker with icons + form)

3. goals/[id]/page.tsx:
   - Full progress visualization
   - Monthly required savings
   - Contribution history
   - Timeline projection chart
   - "Add contribution" action

4. roadmap/page.tsx:
   - Financial health score (large number with breakdown)
   - Priority action cards (ordered, with dismiss + complete)
   - FIRE number calculator (interactive slider)
   - 10-year wealth projection (3 scenarios)
   - Tax savings section
   - Insurance gap analysis

5. ai-advisor/page.tsx:
   - Chat interface (WhatsApp-style bubbles)
   - Suggested prompt chips at start
   - Message input with send button
   - Session history sidebar
   - Show AI message count remaining (free tier)
   - Streaming response (if Claude supports it via SSE)

Commit: "feat: investments, goals, roadmap, AI advisor screens"
```

---

## PHASE 14: Mobile App
**Status: [ ] Not started**

```
Read SPEC.md tech stack for React Native (Expo).

Build apps/mobile/ — mirror web features:

1. Expo Router navigation structure:
   (auth)/login, (auth)/otp
   (onboarding)/step-[1-5]
   (tabs)/index (dashboard), networth, investments, goals, roadmap, advisor

2. Reuse API layer from web (shared packages/api-client)

3. Mobile-specific features:
   - Biometric auth (expo-local-authentication) after first login
   - Push notification registration (Expo Notifications)
   - OTP auto-read from SMS (Android — expo-sms-retriever or similar)
   - Haptic feedback on success actions
   - Secure token storage (expo-secure-store, NOT AsyncStorage)

4. Charts using Victory Native (not Recharts — web only)

5. Bottom tab navigation with icons

6. Pull-to-refresh on dashboard and investment list

Commit: "feat: React Native mobile app — auth, onboarding, dashboard, all core screens"
```

---

## PHASE 15: Community Features
**Status: [ ] Not started**

```
Read SPEC.md Section 10 (Screen 12: Community).

1. DB migration: community_posts, wealth_cohorts, user_cohort_memberships

2. core-api handlers/community.rs:
   GET  /community/feed — paginated post feed
   POST /community/posts — create (anonymous by default)
   POST /community/posts/:id/like
   GET  /community/leaderboard — top builders (anonymous, this month)
   GET  /community/cohort — user's cohort stats
   GET  /community/benchmarks — percentile ranking

3. Cohort assignment logic:
   - Run weekly background job
   - Assign users to cohorts based on age_range + income_range + city_tier
   - Calculate cohort averages (savings rate, net worth, investment rate)

4. Content moderation:
   - Basic keyword filter on post creation
   - Report endpoint: POST /community/posts/:id/report
   - Flagged posts hidden pending review

5. Web + mobile community screens

Commit: "feat: community — feed, cohorts, benchmarks, leaderboard"
```

---

## PHASE 16: Infrastructure & Production Readiness
**Status: [ ] Not started**

```
Read SPEC.md Sections 12, 13, 14 (Infrastructure, Security, Compliance).

1. Terraform (infrastructure/terraform/):
   - modules/eks/ — EKS cluster
   - modules/rds/ — PostgreSQL RDS
   - modules/elasticache/ — Redis
   - modules/msk/ — Kafka
   - environments/prod/ — production config

2. Kubernetes manifests (infrastructure/kubernetes/):
   - Deployment + Service for each microservice
   - HPA (autoscaling) for core-api and ai-engine
   - ConfigMaps for non-secret config
   - Secrets reference AWS Secrets Manager via External Secrets Operator
   - Ingress (AWS ALB) with SSL termination

3. GitHub Actions (.github/workflows/):
   - test.yml — run all tests on PR
   - deploy.yml — build, push to ECR, deploy via ArgoCD on main merge

4. Monitoring:
   - Prometheus metrics endpoint on each Rust service (/metrics)
   - Grafana dashboards: API latency, error rates, DB connections, Kafka lag
   - PagerDuty alerts for: P99 > 1s, error rate > 1%, service down

5. Security hardening:
   - AWS WAF rules on CloudFront
   - VPC with private subnets for services
   - Security groups: only gateway exposed to internet
   - Enable RDS encryption at rest

6. DPDPA compliance endpoints:
   - GET /users/me/data-export — queue async job, email ZIP link
   - DELETE /users/me — 30-day soft delete → hard delete job

Commit: "feat: production infrastructure, K8s, CI/CD, monitoring, compliance"
```

---

## PHASE 17: Performance, Testing & Launch
**Status: [ ] Not started**

```
Final production readiness pass:

1. Load testing with k6:
   - Simulate 1000 concurrent users
   - Target: P99 < 500ms for all endpoints
   - Fix any bottlenecks found

2. Database optimization:
   - EXPLAIN ANALYZE on all slow queries (> 100ms)
   - Add missing indexes
   - Enable connection pooling via PgBouncer if needed

3. Integration test suite:
   - Full user journey: register → onboard → add assets → generate roadmap → chat
   - Payment flow end-to-end (Cashfree test mode)

4. Security audit:
   - Run cargo audit (check for Rust dependency vulnerabilities)
   - npm audit for JS dependencies
   - Check all endpoints for auth bypass
   - Verify PAN/Aadhaar never appears in logs

5. App Store preparation:
   - App Store screenshots (6 screens, all sizes)
   - Play Store listing
   - Privacy policy published at wealthos.in/privacy
   - App review notes (explain why financial data access needed)

6. Beta launch:
   - 100 beta users from Tiding network
   - In-app feedback button → creates Notion ticket
   - Monitor error rates in Grafana
   - Weekly bug fix cycle

7. Public launch:
   - Product Hunt submission
   - LinkedIn announcement
   - First B2B pilot outreach (10 target companies)

Commit: "chore: production launch — performance, security, app stores"
```

---

## QUICK REFERENCE: Starting a Session

Paste this at the start of each Claude Code session:

```
Read CLAUDE.md and PROMPT_PLAN.md.
Find the first phase marked [ ] Not started.
Implement it completely following all specifications.
Run the verification steps listed.
Commit with the specified commit message.
Mark the phase [x] Completed.
Stop and wait for my review before proceeding to next phase.
```
