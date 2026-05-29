/**
 * k6 load test — Auth flow
 * Simulates 1000 concurrent users hitting the OTP send/verify endpoints.
 *
 * Run:
 *   k6 run --env BASE_URL=http://localhost:8000 tests/load/auth.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { BASE_URL, THRESHOLDS, STAGES_RAMP, headers, randomPhone } from './k6.config.js';

export const options = {
  stages: STAGES_RAMP,
  thresholds: {
    ...THRESHOLDS,
    otp_send_errors: ['count<50'],
  },
};

const otpSendErrors = new Counter('otp_send_errors');
const otpSendDuration = new Trend('otp_send_duration');
const rateLimitHits = new Counter('rate_limit_hits');

export default function () {
  const phone = randomPhone();

  // POST /v1/auth/send-otp
  const sendStart = Date.now();
  const sendRes = http.post(
    `${BASE_URL}/v1/auth/send-otp`,
    JSON.stringify({ identifier: phone, purpose: 'login' }),
    { headers: headers() }
  );
  otpSendDuration.add(Date.now() - sendStart);

  const sendOk = check(sendRes, {
    'send-otp status 200 or 429': (r) => r.status === 200 || r.status === 429,
    'send-otp response time < 2s': (r) => r.timings.duration < 2000,
  });

  if (sendRes.status === 429) {
    rateLimitHits.add(1);
    sleep(10);
    return;
  }

  if (!sendOk || sendRes.status !== 200) {
    otpSendErrors.add(1);
    return;
  }

  // In real load test, OTP comes from Twilio — use test OTP (000000) in sandbox
  const verifyRes = http.post(
    `${BASE_URL}/v1/auth/verify-otp`,
    JSON.stringify({
      identifier: phone,
      otp: '000000',
      device_id: `load-test-${__VU}`,
      device_type: 'web',
    }),
    { headers: headers() }
  );

  check(verifyRes, {
    'verify-otp response time < 1s': (r) => r.timings.duration < 1000,
    'verify-otp returns 200 or 401': (r) => r.status === 200 || r.status === 401,
  });

  sleep(1);
}
