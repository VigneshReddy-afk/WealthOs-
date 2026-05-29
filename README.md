<div align="center">

<br/>

```
██╗    ██╗███████╗ █████╗ ██╗  ████████╗██╗  ██╗ ██████╗ ███████╗
██║    ██║██╔════╝██╔══██╗██║  ╚══██╔══╝██║  ██║██╔═══██╗██╔════╝
██║ █╗ ██║█████╗  ███████║██║     ██║   ███████║██║   ██║███████╗
██║███╗██║██╔══╝  ██╔══██║██║     ██║   ██╔══██║██║   ██║╚════██║
╚███╔███╔╝███████╗██║  ██║███████╗██║   ██║  ██║╚██████╔╝███████║
 ╚══╝╚══╝ ╚══════╝╚═╝  ╚═╝╚══════╝╚═╝   ╚═╝  ╚═╝ ╚═════╝ ╚══════╝
```

### **India's First Career-Aware Financial Intelligence Platform**

*Connect what you earn to what you own. Build wealth with AI — in plain language.*

<br/>

[![Rust](https://img.shields.io/badge/Backend-Rust-orange?style=for-the-badge&logo=rust&logoColor=white)](https://rust-lang.org)
[![Next.js](https://img.shields.io/badge/Web-Next.js_14-black?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org)
[![React Native](https://img.shields.io/badge/Mobile-React_Native-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactnative.dev)
[![Python](https://img.shields.io/badge/AI-Python_FastAPI-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/DB-PostgreSQL_16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://postgresql.org)

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-F59E0B?style=flat-square)](https://github.com/VigneshReddy-afk/WealthOs-/pulls)
[![Made in India](https://img.shields.io/badge/Made_in-India_🇮🇳-FF9933?style=flat-square)](https://github.com/VigneshReddy-afk/WealthOs-)

<br/>

[**What is WealthOS?**](#-what-is-wealthos) · [**Features**](#-features) · [**Architecture**](#-architecture) · [**Tech Stack**](#-tech-stack) · [**Getting Started**](#-getting-started) · [**Screens**](#-screens) · [**Roadmap**](#-roadmap)

<br/>

</div>

---

## 🇮🇳 What is WealthOS?

> **India has 300 million working middle-class people. Less than 1% have a real financial plan.**

Financial advisors only serve those with ₹50L+ in investable assets. Apps like Zerodha and Groww teach trading — not wealth building. No platform today connects your **career stage + income + life goals + market data** into one clear, actionable roadmap.

**WealthOS is that platform.**

It's India's first **career-aware financial intelligence platform** — built specifically for salaried employees, freelancers, and early-stage professionals who deserve the same quality of financial guidance that wealthy Indians pay lakhs for.

<table>
<tr>
<td width="33%">

**🚫 The Problem**

Financial advisors are inaccessible to 99% of Indians. Generic apps give generic advice. Financial jargon excludes the people who need help most.

</td>
<td width="33%">

**🎯 The Gap**

No single platform combines net worth tracking + AI-driven planning + career-aware recommendations + Indian market data — all in one place.

</td>
<td width="33%">

**⚡ WealthOS**

One app. Your complete financial picture. An AI advisor that knows your actual numbers and gives you a specific, personalized plan — in plain Hindi/English.

</td>
</tr>
</table>

---

## ✨ Features

<table>
<tr>
<td width="50%">

### 💰 Net Worth Dashboard
Track everything in one place — bank accounts, mutual funds, stocks, PPF, EPF, property, gold, and loans. Watch your net worth grow in real time with beautiful charts.

</td>
<td width="50%">

### 🧠 AI Wealth Roadmap
Powered by Google Gemini. Your roadmap is generated from your actual income, expenses, goals, risk profile, and market conditions. Not generic advice — your specific plan.

</td>
</tr>
<tr>
<td width="50%">

### 🎯 Smart Goal Engine
Set goals (home, retirement, education, emergency fund) and get AI-calculated monthly savings targets with exact fund recommendations and projected timelines.

</td>
<td width="50%">

### 💬 AI Financial Advisor Chat
Ask anything — "Should I prepay my home loan?", "Best SIP for ₹10,000/month?" — and get answers based on **your** actual financial profile, not generic templates.

</td>
</tr>
<tr>
<td width="50%">

### 📈 Live Market Data
Real-time mutual fund NAVs from AMFI, NSE/BSE indices, RBI interest rates — all updated daily and woven into your personalized recommendations.

</td>
<td width="50%">

### 👥 Community & Benchmarks
See how you compare to anonymous peers in your age/income/city cohort. Learn from the community, celebrate milestones, and stay motivated.

</td>
</tr>
<tr>
<td width="50%">

### 🔒 Bank-Grade Security
Zero-trust architecture. JWT auth with 15-min expiry. PAN/Aadhaar encrypted at rest. All data stored in India (AWS ap-south-1). DPDPA 2023 compliant.

</td>
<td width="50%">

### 📱 Mobile + Web
Full-featured React Native app (iOS & Android) with biometric login + Next.js 14 web dashboard. One account, any device.

</td>
</tr>
</table>

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                                 │
│   Next.js 14 (Web)  │  React Native / Expo (Mobile)  │  Admin Panel │
└────────────────────────────────┬────────────────────────────────────┘
                                 │  HTTPS
                                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    API GATEWAY  :8000  (Rust/Axum)                   │
│              JWT Auth · Rate Limiting · CORS · Routing               │
└──────┬────────────────────┬─────────────────────┬───────────────────┘
       │                    │                      │
┌──────▼──────┐   ┌─────────▼────────┐   ┌────────▼──────────┐
│ Auth Service │   │  Core API :8002   │   │ AI Engine :8003   │
│   :8001     │   │  (Rust/Axum)      │   │ (Python/FastAPI)  │
│  OTP · JWT  │   │  Net Worth · Goals│   │  Gemini · RAG     │
│  OAuth      │   │  Investments · ... │   │  Roadmap · Chat   │
└──────┬──────┘   └─────────┬────────┘   └────────┬──────────┘
       │                    │                      │
       └────────────────────┼──────────────────────┘
                            │
       ┌────────────────────┼──────────────────────┐
       │                    │                      │
┌──────▼──────┐   ┌─────────▼────────┐   ┌────────▼──────────┐
│  PostgreSQL  │   │     Redis 7      │   │    ClickHouse     │
│  (Primary)   │   │  Sessions·Cache  │   │   (Analytics)     │
└─────────────┘   └─────────────────┘   └───────────────────┘
                            │
┌───────────────────────────┼──────────────────────────────────┐
│              Apache Kafka (Event Bus)                         │
│   user.events · financial.updates · ai.requests · notifs     │
└───────────────┬───────────────────────────┬──────────────────┘
                │                           │
┌───────────────▼────────┐   ┌──────────────▼──────────────────┐
│  Market Data  :8004    │   │  Notification Service  :8005     │
│  (Rust)                │   │  (Rust)                          │
│  AMFI · NSE · RBI      │   │  SMS · Email · Push · WhatsApp   │
└────────────────────────┘   └──────────────────────────────────┘
```

**Key principles:** Microservices · Event-driven (Kafka) · Zero-trust security · API Gateway single entry point · Sub-100ms P50 latency target

---

## 🛠️ Tech Stack

### Backend — Rust First

| Layer | Technology | Why |
|-------|-----------|-----|
| Language | **Rust** | Memory safety, zero-cost abstractions, blazing performance |
| Web framework | **Axum + Tokio** | Best async web stack in Rust |
| Database ORM | **SQLx** | Compile-time verified SQL queries — no runtime surprises |
| Auth | **jsonwebtoken + argon2** | Industry-standard JWT + best-in-class password hashing |
| Cache/Queues | **deadpool-redis + rdkafka** | Production-grade async clients |
| Observability | **tracing** | Structured, async-aware logging |
| Errors | **thiserror + anyhow** | Clean error types with zero boilerplate |

### AI Engine — Python

| Layer | Technology |
|-------|-----------|
| Framework | FastAPI + uvicorn |
| LLM | Google Gemini Flash API |
| Data | Pandas + Polars |
| Vector DB | Qdrant (RAG for financial knowledge) |

### Frontend — Web

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Styling | Tailwind CSS + Glassmorphism design system |
| State | Zustand + TanStack Query v5 |
| UI | Radix UI (headless) + custom components |
| Charts | Recharts with custom gold theme |
| Forms | React Hook Form + Zod |
| Typography | Plus Jakarta Sans + Inter |

### Frontend — Mobile

| Layer | Technology |
|-------|-----------|
| Framework | React Native + Expo |
| Navigation | Expo Router |
| Auth | expo-local-authentication (biometric) |
| Storage | expo-secure-store |

### Infrastructure

| Layer | Technology |
|-------|-----------|
| Cloud | AWS (ap-south-1 — India region) |
| Orchestration | Kubernetes (EKS) + Istio service mesh |
| Databases | PostgreSQL 16 (RDS) · Redis 7 (ElastiCache) · ClickHouse |
| Queue | Apache Kafka (MSK) |
| CI/CD | GitHub Actions + ArgoCD |
| Monitoring | Prometheus + Grafana + Jaeger |
| IaC | Terraform |

---

## 📱 Screens

| Screen | What you get |
|--------|-------------|
| **Dashboard** | Net worth hero with gold chart, AI recommendation card, goal ring progress indicators, quick access grid |
| **Net Worth** | Full asset/liability breakdown, historical chart with 6M/1Y/All toggle, donut allocation chart |
| **Investments** | Portfolio summary (XIRR), mutual funds/stocks/FD tabs, individual holding performance |
| **Goals** | Ring progress cards, AI-generated monthly savings plan, timeline visualization, contribution tracker |
| **Loans** | Outstanding amounts, EMI tracker, prepayment optimization analysis |
| **AI Roadmap** | Financial health score (0–100), 10-year wealth timeline, priority action cards, FIRE calculator, tax optimizer |
| **AI Advisor Chat** | WhatsApp-style chat with full financial context, suggested prompts, calculation transparency |
| **Community** | Anonymous peer feed, cohort benchmarks, wealth leaderboard |
| **Settings** | Subscription management, security sessions, notification preferences, data export |

---

## 🚀 Getting Started

### Prerequisites

- Docker + Docker Compose
- Rust (for local service dev)
- Node.js 20+ + pnpm
- Python 3.11+ (for AI engine)

### Quick Start

```bash
# Clone the repo
git clone https://github.com/VigneshReddy-afk/WealthOs-.git
cd WealthOs-

# Configure environment
cp .env.example .env
# Edit .env — add your API keys (Gemini, Cashfree, Twilio, SendGrid)

# Start all services
docker-compose up -d

# Services come up at:
# Gateway    → http://localhost:8000
# Auth       → http://localhost:8001
# Core API   → http://localhost:8002
# AI Engine  → http://localhost:8003
# Market Data→ http://localhost:8004
```

### Web Dashboard

```bash
cd apps/web
pnpm install
pnpm dev
# → http://localhost:3000
```

### Mobile App

```bash
cd apps/mobile
pnpm install
pnpm start
# Scan QR code with Expo Go app
```

### Run Tests

```bash
# Rust — all services
cargo test --workspace

# Python AI engine
cd services/ai-engine
pytest

# TypeScript
cd apps/web
pnpm type-check
```

---

## 💰 Monetization

| Stream | Details |
|--------|---------|
| **Subscriptions** | Free · Pro (₹299/mo or ₹2,499/yr) · Enterprise (₹499/employee/mo) |
| **Product distribution** | Trail commissions on MF referrals · Insurance commissions · Loan/FD leads |
| **B2B Employer API** | Workforce financial health dashboard, bulk onboarding, HR integration |

**Enterprise target:** 50 companies × 500 employees × ₹300 = **₹75L/month ARR**

---

## 📋 Compliance

| Regulation | Status |
|-----------|--------|
| **SEBI Investment Adviser** | Registration in progress — all recommendations carry required disclaimers |
| **DPDPA 2023** | Data export endpoint, consent tracking, right to deletion, 72-hr breach notification |
| **RBI Guidelines** | No lending activity — referral only model |
| **Data Residency** | 100% AWS ap-south-1 (Mumbai) — no data leaves India |

---

## 📅 Roadmap

```
Month 1-2   ✅  Auth · DB · onboarding · core dashboard
Month 3-4   ✅  Net worth engine · investments · goals · loans · AI roadmap · mobile app
Month 5-6   🔄  AI chat advisor · market data (AMFI/NSE) · community · push notifications
Month 7-8   🔜  Security pentest · SEBI compliance audit · production Terraform · CI/CD
Month 9     🔜  Beta (100 users) · App Store + Play Store · Product Hunt launch
```

---

## 🤝 Contributing

WealthOS is open source. Contributions are welcome.

```bash
# Run the mandatory pre-commit check
bash scripts/verify.sh

# clippy must be zero warnings
cargo clippy --workspace -- -D warnings

# All tests must pass
cargo test --workspace
```

**Rules before submitting a PR:**
- No `.unwrap()` or `.expect()` outside test code
- No hardcoded secrets or API keys
- Every endpoint touching user data must have auth middleware
- Every DB query must use SQLx parameterized inputs
- User can only access their own data — ownership check on every query

---

## 📄 License

MIT License © 2026 [Tiding Technologies Pvt. Ltd.](https://github.com/VigneshReddy-afk)

---

<div align="center">

**Built with Rust · Python · React · PostgreSQL · Kafka · Love for India 🇮🇳**

*No generic advice. No data sold. No compromises.*

**WealthOS — Built for India's wealth builders.**

</div>
