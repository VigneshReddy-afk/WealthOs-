# WealthOS Load Tests

Uses [k6](https://k6.io) — install with `brew install k6` or `choco install k6`.

## Scripts

| Script | Purpose | VUs |
|---|---|---|
| `auth.js` | OTP send/verify under load | 1000 |
| `dashboard.js` | Authenticated dashboard reads | 1000 |
| `journey.js` | Full user journey (integration + load) | 1000 |

## Running

**Prerequisites:** Services running via `docker-compose up -d`

```bash
# Smoke test (10 VUs, 1 min) — fast sanity check
k6 run --env BASE_URL=http://localhost:8000 --env SMOKE=true tests/load/journey.js

# Full auth load test (1000 concurrent)
k6 run --env BASE_URL=http://localhost:8000 tests/load/auth.js

# Dashboard load test (requires a valid JWT)
export TOKEN=$(curl -s -X POST http://localhost:8000/v1/auth/verify-otp \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"9999999999","otp":"000000","device_id":"k6","device_type":"web"}' \
  | jq -r '.data.access_token')

k6 run --env BASE_URL=http://localhost:8000 --env ACCESS_TOKEN=$TOKEN tests/load/dashboard.js

# Full journey (integration test mode)
k6 run --env BASE_URL=http://localhost:8000 --env SMOKE=true tests/load/journey.js
```

## Pass/Fail Criteria

- P99 latency < 500ms for all endpoints
- P95 latency < 200ms
- Error rate < 1%
- Journey failures < 5

These thresholds are defined in `k6.config.js` and enforced by k6 — exit code 1 on failure.

## Twilio sandbox note

OTP `000000` only works if Twilio Verify is configured in test/sandbox mode.
For pure load testing of auth infrastructure (without real Twilio), point `BASE_URL`
at a staging environment with `TWILIO_VERIFY_SERVICE_SID` set to a test service.
