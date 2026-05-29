# WealthOS — Claude Code Project Context

## WHAT THIS IS
India's financial intelligence platform. Connects career data + income + life goals →
personalized AI-driven wealth roadmap. B2C subscription + B2B employer benefits +
financial product distribution. Built by Tiding Technologies Pvt. Ltd.

Full spec: `SPEC.md`
Build phases: `PROMPT_PLAN.md`
Zero mistake rules: `ZERO_MISTAKE_PROTOCOL.md` ← READ THIS BEFORE EVERY PHASE

---

## NON-NEGOTIABLE RULES (Violation = Restart the task)

1. `cargo clippy --workspace -- -D warnings` must pass with zero warnings
2. `cargo test --workspace` must pass with zero failures
3. No `.unwrap()` or `.expect()` outside test code — ever
4. No hardcoded secrets, passwords, API keys in code
5. Every endpoint touching user data has auth middleware
6. Every DB query uses SQLx parameterized inputs
7. User can only access their OWN data — ownership check on every query
8. No `todo!()`, `unimplemented!()`, or placeholder implementations
9. Run `bash scripts/verify.sh` before every commit — all checks must pass
10. If unsure — STOP and ASK, never guess on security or architecture

---

## TECH STACK

**Backend (Rust — ALL services except AI)**
- Framework: Axum + Tokio
- DB: SQLx (compile-time verified, async)
- Serialization: Serde
- Auth: jsonwebtoken + argon2
- HTTP client: reqwest
- Redis: deadpool-redis
- Kafka: rdkafka
- Logging: tracing + tracing-subscriber (JSON, structured)
- Errors: thiserror (library) + anyhow (application)
- Validation: validator

**AI Service (Python ONLY)**
- FastAPI + uvicorn
- Anthropic SDK (model: claude-sonnet-4-20250514)
- SQLAlchemy async

**Frontend Web:** Next.js 14 + TypeScript + Zustand + TanStack Query + Tailwind + Radix UI
**Frontend Mobile:** React Native (Expo) + TypeScript + Expo Router

**Infrastructure:** PostgreSQL 16 | Redis 7 | Apache Kafka | ClickHouse | AWS EKS

---

## PROJECT STRUCTURE

```
wealthos/
├── services/
│   ├── gateway/        # API Gateway (Rust) — port 8000
│   ├── auth/           # Auth (Rust) — port 8001
│   ├── core-api/       # Core API (Rust) — port 8002
│   ├── ai-engine/      # AI (Python) — port 8003
│   ├── market-data/    # Market Data (Rust) — port 8004
│   └── notification/   # Notifications (Rust) — port 8005
├── apps/
│   ├── web/            # Next.js
│   ├── mobile/         # React Native (Expo)
│   └── admin/          # Admin dashboard
├── migrations/         # SQLx migrations
├── scripts/
│   └── verify.sh       # Run before every commit
└── docker-compose.yml
```

---

## KEY COMMANDS

```bash
# Local dev
docker-compose up -d

# Verify before every commit (MANDATORY)
bash scripts/verify.sh

# Rust
cargo build --workspace
cargo test --workspace
cargo clippy --workspace -- -D warnings
cargo fmt --all
cargo audit

# Migrations
sqlx migrate run --database-url $DATABASE_URL
sqlx migrate add <name>

# Web
cd apps/web && pnpm dev

# Mobile
cd apps/mobile && pnpm start

# Python AI service
cd services/ai-engine && uvicorn app.main:app --reload --port 8003
```

---

## CODE PATTERNS (Use these exactly)

**Handler pattern:**
```rust
pub async fn handler_name(
    State(state): State<AppState>,
    Extension(user): Extension<AuthUser>,  // injected by auth middleware
    Json(req): Json<RequestType>,
) -> Result<Json<ApiResponse<ResponseType>>, AppError> {
    req.validate()?;
    // business logic
    Ok(Json(ApiResponse::success(data)))
}
```

**DB query pattern:**
```rust
// Always in db/ module, never inline in handlers
pub async fn get_user_by_id(pool: &PgPool, user_id: Uuid) -> Result<User, AppError> {
    sqlx::query_as!(User, "SELECT * FROM users WHERE id = $1", user_id)
        .fetch_one(pool)
        .await
        .map_err(AppError::from)
}
```

**Error pattern:**
```rust
#[derive(thiserror::Error, Debug)]
pub enum AppError {
    #[error("Not found")]
    NotFound,
    #[error("Unauthorized")]
    Unauthorized,
    #[error("Validation error: {0}")]
    Validation(String),
    #[error("Database error")]
    Database(#[from] sqlx::Error),
    #[error("Internal error")]
    Internal(#[from] anyhow::Error),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code) = match &self {
            AppError::NotFound => (StatusCode::NOT_FOUND, "NOT_FOUND"),
            AppError::Unauthorized => (StatusCode::UNAUTHORIZED, "UNAUTHORIZED"),
            AppError::Validation(_) => (StatusCode::BAD_REQUEST, "VALIDATION_ERROR"),
            AppError::Database(_) | AppError::Internal(_) => {
                tracing::error!(error = %self, "Internal error");
                (StatusCode::INTERNAL_SERVER_ERROR, "INTERNAL_ERROR")
            }
        };
        // Return generic message for 500s — never leak internals
        let message = if status == StatusCode::INTERNAL_SERVER_ERROR {
            "An internal error occurred".to_string()
        } else {
            self.to_string()
        };
        Json(ApiResponse::<()>::error(code, message)).into_response()
    }
}
```

**Logging pattern:**
```rust
tracing::info!(
    user_id = %user_id,
    event = "payment.success",
    amount = amount,
    "Payment processed"
);
// NEVER: tracing::info!("User {} paid {}", user_id, amount);
// NEVER log: passwords, OTPs, tokens, PAN, Aadhaar
```

---

## SECURITY RULES

- NEVER log PAN, Aadhaar, tokens, OTPs, passwords
- NEVER skip auth middleware on user data endpoints
- ALWAYS verify user_id from JWT matches the resource owner
- ALWAYS use parameterized queries (SQLx enforces at compile time)
- Rate limit: auth endpoints 3-5 req/10min, general API 100 req/min

---

## WHERE TO FIND THINGS

- Full DB schema: `SPEC.md` Section 5
- All API endpoints: `SPEC.md` Section 7
- Every screen spec: `SPEC.md` Section 10
- AI prompts: `SPEC.md` Section 11
- Infrastructure: `SPEC.md` Section 12
- Compliance rules: `SPEC.md` Section 14
- Build phases: `PROMPT_PLAN.md`
- All banned patterns + security checklist: `ZERO_MISTAKE_PROTOCOL.md`
