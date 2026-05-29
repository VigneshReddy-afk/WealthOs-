# WealthOS — Zero Mistake Protocol
# Read this before every Claude Code session. No exceptions.

---

## THE CORE PROBLEM WITH AI CODING

Claude Code can:
- Write code that compiles but has logic errors
- Skip edge cases it didn't think about
- Hallucinate library APIs that don't exist
- Miss security vulnerabilities
- Build something that works in dev but breaks in production
- Take shortcuts when it thinks you won't notice

This document prevents all of that.

---

## RULE 1: CLAUDE NEVER MOVES FORWARD WITHOUT VERIFICATION

After EVERY task, Claude must:
1. Compile (zero warnings, zero errors)
2. Run tests (all pass)
3. Run clippy (zero warnings)
4. Explicitly state what it built and what it tested

If any step fails — fix it. Do not continue.

---

## RULE 2: TEST-DRIVEN DEVELOPMENT IS MANDATORY

Claude writes tests BEFORE or ALONGSIDE implementation. Never after.

For every handler:
- Happy path test
- Invalid input test
- Unauthorized access test
- Edge case test (empty data, max values, concurrent requests)

For every service:
- Unit tests for every function with business logic
- Integration tests for DB operations

Minimum test coverage per service: 80%

---

## RULE 3: SECURITY CHECKLIST BEFORE EVERY COMMIT

Claude must run through this before any commit:

```
[ ] No .unwrap() or .expect() outside test code
[ ] No hardcoded secrets, API keys, passwords
[ ] Every endpoint that touches user data has auth middleware
[ ] Every DB query uses parameterized inputs (SQLx compile-time check)
[ ] User can only access their OWN data (ownership check on every query)
[ ] PAN, Aadhaar, tokens never appear in tracing/log statements
[ ] Rate limiting on all auth endpoints
[ ] Input validation on all request bodies
[ ] Sensitive fields encrypted before DB storage
```

---

## RULE 4: NO PLACEHOLDER CODE IN PRODUCTION PATHS

Claude is NOT allowed to write:
- `todo!()` in any non-test code
- `unimplemented!()` in non-test code
- `// TODO: implement this`
- `panic!()` in request handlers
- Empty function bodies that return dummy data
- `Ok(())` where real logic should be

If something is genuinely not ready yet, it must return a proper error:
```rust
Err(AppError::NotImplemented("Feature coming in Phase X"))
```

---

## RULE 5: EVERY RUST FUNCTION MUST HANDLE ERRORS PROPERLY

NEVER allowed:
```rust
let result = some_operation().unwrap();  // BANNED
let result = some_operation().expect("this won't fail");  // BANNED
let _ = some_operation();  // BANNED - silently ignoring errors
```

ALWAYS required:
```rust
let result = some_operation().await?;  // Propagate
// OR
match some_operation().await {
    Ok(val) => val,
    Err(e) => {
        tracing::error!("Operation failed: {}", e);
        return Err(AppError::from(e));
    }
}
```

---

## RULE 6: DATABASE RULES (NON-NEGOTIABLE)

- Every query uses SQLx — compile-time SQL verification is mandatory
- No raw string queries with format!() or string concatenation
- Every write operation is wrapped in a transaction if it touches multiple tables
- Connection pool is always used — never create ad-hoc connections
- Every query has a timeout (set in pool config, max 30 seconds)
- Migrations are additive only — never drop columns or tables

```rust
// WRONG:
let query = format!("SELECT * FROM users WHERE id = '{}'", user_id);

// RIGHT:
let user = sqlx::query_as!(User, "SELECT * FROM users WHERE id = $1", user_id)
    .fetch_one(&pool)
    .await?;
```

---

## RULE 7: API RESPONSE CONSISTENCY

Every response MUST use this exact format:

```rust
// Success
Json(ApiResponse {
    success: true,
    data: Some(payload),
    error: None,
    meta: Some(Meta { request_id, timestamp }),
})

// Error
Json(ApiResponse {
    success: false,
    data: None,
    error: Some(ApiError { code, message, details }),
    meta: Some(Meta { request_id, timestamp }),
})
```

No raw returns. No inconsistent formats. Every handler uses this wrapper.

---

## RULE 8: LOGGING STANDARDS

Every log statement must be structured (key-value, not string concat):

```rust
// WRONG:
tracing::info!("User {} logged in from {}", user_id, ip);

// RIGHT:
tracing::info!(
    user_id = %user_id,
    ip = %ip,
    event = "user.login",
    "User authenticated successfully"
);
```

Log levels:
- ERROR: Something broke that needs immediate attention
- WARN: Something unexpected happened but recovered
- INFO: Important business events (login, payment, roadmap generated)
- DEBUG: Development only (never in production)

NEVER log: passwords, OTPs, JWT tokens, PAN numbers, Aadhaar numbers

---

## RULE 9: DEPENDENCY MANAGEMENT

Before adding ANY new crate or npm package:
1. Check it has >1000 GitHub stars OR is from a trusted org
2. Check last updated (must be within 18 months)
3. Check for known CVEs: `cargo audit`
4. Confirm it's truly needed — don't add dependencies for things doable in stdlib

When adding to Cargo.toml — always pin to exact minor version:
```toml
axum = "0.7"          # Correct
axum = "*"            # BANNED
axum = ">=0.6"        # BANNED
```

---

## RULE 10: ENVIRONMENT & CONFIG MANAGEMENT

```rust
// WRONG — hardcoded config:
let db_url = "postgresql://localhost/wealthos";

// RIGHT — from environment:
let db_url = std::env::var("DATABASE_URL")
    .expect("DATABASE_URL must be set");
// Or via config crate struct with validation
```

Config struct must validate at startup — if required env vars are missing, the service refuses to start with a clear error message. Never silently use defaults for security-critical config.

---

## VERIFICATION COMMANDS — RUN AFTER EVERY PHASE

```bash
# 1. Zero compilation errors
cargo build --workspace 2>&1 | grep -E "^error" | wc -l
# Must output: 0

# 2. Zero clippy warnings
cargo clippy --workspace -- -D warnings 2>&1 | tail -5
# Must output: no warnings

# 3. All tests pass
cargo test --workspace 2>&1 | tail -10
# Must show: test result: ok. X passed; 0 failed

# 4. No unwrap in production code (test code excluded)
grep -r "\.unwrap()\|\.expect(" services/*/src --include="*.rs" \
  | grep -v "#\[cfg(test)\]" | grep -v "mod tests" | grep -v "//.*unwrap"
# Must output: nothing

# 5. No hardcoded secrets
grep -rE "(password|secret|api_key|token)\s*=\s*\"[^\"]{8,}\"" \
  services/ apps/ --include="*.rs" --include="*.ts" --include="*.tsx"
# Must output: nothing

# 6. No TODO in production code
grep -rn "todo!()\|// TODO\|// FIXME\|unimplemented!()" \
  services/*/src --include="*.rs" | grep -v "mod tests"
# Must output: nothing

# 7. TypeScript strict check
cd apps/web && npx tsc --noEmit
# Must output: nothing (no errors)

# 8. No any types in TypeScript
grep -rn ": any" apps/web/src apps/mobile/src
# Must output: nothing
```

Add this as a script: `scripts/verify.sh` — run it before every commit.

---

## THE PHASE COMPLETION CHECKLIST

Claude must confirm ALL of these before marking a phase done:

```
PHASE [N] COMPLETION CHECKLIST

Code Quality:
[ ] cargo build --workspace — 0 errors
[ ] cargo clippy --workspace -- -D warnings — 0 warnings
[ ] cargo test --workspace — 0 failures
[ ] No .unwrap() outside tests
[ ] No hardcoded secrets
[ ] No TODO/unimplemented in production paths

Security:
[ ] All new endpoints have auth middleware (unless explicitly public)
[ ] All new endpoints have input validation
[ ] All new DB queries use parameterized inputs
[ ] Ownership checks on all user data queries
[ ] No sensitive data in logs

Architecture:
[ ] DB queries in db/ module, not inline in handlers
[ ] Business logic in services/ not in handlers
[ ] Config from environment, not hardcoded
[ ] All errors use AppError enum with proper HTTP codes

Testing:
[ ] Happy path tested
[ ] Invalid input tested
[ ] Unauthorized access tested
[ ] At least one edge case tested

Documentation:
[ ] Complex business logic has inline comments explaining WHY
[ ] New environment variables added to .env.example
[ ] New endpoints documented in API comments

Git:
[ ] Single focused commit with descriptive message
[ ] No unrelated changes in this commit
[ ] No .env files committed
```

---

## WHEN CLAUDE MAKES A MISTAKE

Do not accept the fix without understanding it. Use this prompt:

```
You made a mistake. Before fixing it:
1. Explain exactly what the bug is
2. Explain why it happened
3. Explain what the correct approach is and why
4. Show me the fix
5. Add a test that would have caught this bug originally

Do not just patch it. Understand it.
```

---

## ANTI-PATTERNS THAT ARE BANNED IN THIS CODEBASE

**Rust:**
```rust
// BANNED: Silent error ignoring
let _ = important_operation();

// BANNED: Panic in handlers
panic!("something went wrong");

// BANNED: Blocking async context
std::thread::sleep(Duration::from_secs(1)); // use tokio::time::sleep

// BANNED: Shared mutable state without sync primitives
static mut COUNTER: u64 = 0; // use Arc<AtomicU64>

// BANNED: String SQL
format!("SELECT * FROM users WHERE id = '{}'", id)
```

**TypeScript:**
```typescript
// BANNED
const data: any = response.data;
as any
// @ts-ignore
// @ts-expect-error (unless with explicit documented reason)
fetch('/api/...') // use api.ts client, never raw fetch
localStorage.setItem('token', ...) // use secure store
```

**General:**
```
// BANNED: Console.log debugging left in code
// BANNED: Commented-out code blocks
// BANNED: Magic numbers without named constants
// BANNED: Functions longer than 50 lines (extract to smaller functions)
// BANNED: Files longer than 300 lines (split into modules)
```

---

## PRODUCTION ENVIRONMENT DIFFERENCES

Claude must always code for production, not just local dev:

| Concern | Dev OK | Production Required |
|---------|--------|---------------------|
| DB connections | 1-5 | Connection pool, min 5, max 25 |
| Error messages | Detailed | Generic message + log internally |
| Logging | Debug level | Info level, structured JSON |
| CORS | Permissive | Whitelist only |
| Secrets | .env file | AWS Secrets Manager |
| SSL | No | Mandatory |
| Rate limiting | Optional | Mandatory |
| Timeouts | None | All external calls have timeouts |

---

## FINAL RULE: IF IN DOUBT, DON'T

If Claude is unsure about:
- The correct way to implement a security feature
- Whether a query is safe from injection
- Whether a design decision is correct for scale

It must STOP and ASK. Not guess. Not proceed with "this should work."

The prompt to use:
```
I'm unsure about [specific thing]. 
Here are my two options:
Option A: [description]
Option B: [description]
Which is correct for production and why?
```

Production systems don't tolerate educated guesses.
