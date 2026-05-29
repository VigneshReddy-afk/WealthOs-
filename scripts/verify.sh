#!/bin/bash

# WealthOS — Phase Verification Script
# Run after every phase: bash scripts/verify.sh
# All checks must pass before committing.

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

PASS=0
FAIL=0

check() {
    local name=$1
    local cmd=$2
    local expect_empty=${3:-false}

    echo -n "Checking: $name ... "

    if [ "$expect_empty" = true ]; then
        result=$(eval "$cmd" 2>&1)
        if [ -z "$result" ]; then
            echo -e "${GREEN}PASS${NC}"
            ((PASS++))
        else
            echo -e "${RED}FAIL${NC}"
            echo -e "${YELLOW}Found:${NC}"
            echo "$result"
            ((FAIL++))
        fi
    else
        if eval "$cmd" > /dev/null 2>&1; then
            echo -e "${GREEN}PASS${NC}"
            ((PASS++))
        else
            echo -e "${RED}FAIL${NC}"
            eval "$cmd" 2>&1 | tail -20
            ((FAIL++))
        fi
    fi
}

echo "========================================"
echo "  WealthOS — Production Verification"
echo "========================================"
echo ""

# ── RUST CHECKS ──────────────────────────────

echo "── Rust ──────────────────────────────────"

check "Rust compilation (zero errors)" \
    "cargo build --workspace 2>&1 | grep -c '^error' | grep -q '^0$'"

check "Clippy (zero warnings)" \
    "cargo clippy --workspace -- -D warnings"

check "All tests pass" \
    "cargo test --workspace"

check "No .unwrap() in production code" \
    "grep -rn '\.unwrap()' services/*/src --include='*.rs' \
     | grep -v '/tests/' | grep -v 'mod tests {' \
     | grep -v '#\[cfg(test)\]' | grep -v '// safe:'" \
    true

check "No .expect() in production code" \
    "grep -rn '\.expect(' services/*/src --include='*.rs' \
     | grep -v '/tests/' | grep -v 'mod tests {' \
     | grep -v '#\[cfg(test)\]' | grep -v '// safe:'" \
    true

check "No todo!() in production code" \
    "grep -rn 'todo!()' services/*/src --include='*.rs' \
     | grep -v '/tests/'" \
    true

check "No unimplemented!() in production code" \
    "grep -rn 'unimplemented!()' services/*/src --include='*.rs' \
     | grep -v '/tests/'" \
    true

check "No panic!() in handlers" \
    "grep -rn 'panic!' services/*/src/handlers --include='*.rs'" \
    true

check "No blocking thread::sleep in async code" \
    "grep -rn 'std::thread::sleep' services/*/src --include='*.rs'" \
    true

echo ""

# ── SECURITY CHECKS ──────────────────────────

echo "── Security ──────────────────────────────"

check "No hardcoded passwords" \
    "grep -rEn '(password|passwd)\s*=\s*\"[^\"]{4,}\"' \
     services/ apps/ --include='*.rs' --include='*.ts' --include='*.tsx' \
     | grep -v '.env.example' | grep -v 'test'" \
    true

check "No hardcoded API keys" \
    "grep -rEn '(api_key|apikey|api_secret)\s*=\s*\"[^\"]{8,}\"' \
     services/ apps/ --include='*.rs' --include='*.ts' \
     | grep -v '.env.example' | grep -v 'test'" \
    true

check "No raw SQL string formatting" \
    "grep -rn 'format!(.*SELECT\|format!(.*INSERT\|format!(.*UPDATE\|format!(.*DELETE' \
     services/*/src --include='*.rs'" \
    true

check "No .env file committed" \
    "git ls-files | grep -E '^\.env$'" \
    true

echo ""

# ── TYPESCRIPT CHECKS ────────────────────────

echo "── TypeScript ────────────────────────────"

if [ -d "apps/web" ]; then
    check "TypeScript compilation (web)" \
        "cd apps/web && npx tsc --noEmit"

    check "No 'any' types in web app" \
        "grep -rn ': any\b\|as any\b' apps/web/src --include='*.ts' --include='*.tsx' \
         | grep -v '// safe-any'" \
        true

    check "No raw fetch() calls (must use api client)" \
        "grep -rn '\bfetch(' apps/web/src --include='*.ts' --include='*.tsx' \
         | grep -v 'lib/api.ts' | grep -v '//__fetch'" \
        true

    check "No localStorage for tokens" \
        "grep -rn 'localStorage.setItem.*[Tt]oken\|localStorage.setItem.*[Aa]uth' \
         apps/web/src apps/mobile/src --include='*.ts' --include='*.tsx'" \
        true
fi

echo ""

# ── CODE QUALITY CHECKS ──────────────────────

echo "── Code Quality ──────────────────────────"

check "No console.log left in production code" \
    "grep -rn 'console\.log\|console\.error\|console\.warn' \
     apps/web/src apps/mobile/src --include='*.ts' --include='*.tsx' \
     | grep -v '// dev-only'" \
    true

check "No commented-out code blocks" \
    "grep -rn '// .*= \|// .*fn \|// .*let \|// .*const ' \
     services/*/src --include='*.rs' | head -5" \
    true

check "No TODO comments in production" \
    "grep -rn '// TODO\|// FIXME\|// HACK\|// XXX' \
     services/*/src --include='*.rs' \
     apps/web/src apps/mobile/src --include='*.ts' --include='*.tsx'" \
    true

echo ""

# ── DEPENDENCY CHECKS ────────────────────────

echo "── Dependencies ──────────────────────────"

check "No known Rust vulnerabilities" \
    "cargo audit 2>&1 | grep -c 'error\[' | grep -q '^0$'"

echo ""

# ── RESULTS ──────────────────────────────────

echo "========================================"
echo "  Results: ${GREEN}${PASS} passed${NC} | ${RED}${FAIL} failed${NC}"
echo "========================================"

if [ $FAIL -gt 0 ]; then
    echo -e "${RED}VERIFICATION FAILED — Do not commit until all checks pass.${NC}"
    exit 1
else
    echo -e "${GREEN}All checks passed. Safe to commit.${NC}"
    exit 0
fi
