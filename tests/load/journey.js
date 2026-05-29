/**
 * k6 integration + load test — Full user journey
 * register → onboard → add assets → get roadmap → community post
 *
 * Run (smoke — 10 VUs):
 *   k6 run --env BASE_URL=http://localhost:8000 --env SMOKE=true tests/load/journey.js
 *
 * Run (full load):
 *   k6 run --env BASE_URL=http://localhost:8000 tests/load/journey.js
 */
import http from 'k6/http';
import { check, group, sleep, fail } from 'k6';
import { Counter } from 'k6/metrics';
import { BASE_URL, STAGES_RAMP, STAGES_SMOKE, THRESHOLDS, headers, randomPhone } from './k6.config.js';

const smoke = __ENV.SMOKE === 'true';

export const options = {
  stages: smoke ? STAGES_SMOKE : STAGES_RAMP,
  thresholds: {
    ...THRESHOLDS,
    journey_failures: ['count<5'],
  },
};

const journeyFailures = new Counter('journey_failures');

export default function () {
  const phone = randomPhone();
  let token = null;

  // ── Step 1: Send OTP ────────────────────────────────────────────────────────
  group('1_send_otp', () => {
    const r = http.post(
      `${BASE_URL}/v1/auth/send-otp`,
      JSON.stringify({ identifier: phone, purpose: 'login' }),
      { headers: headers() }
    );
    if (!check(r, { 'send-otp 200': (res) => res.status === 200 })) {
      journeyFailures.add(1);
      return;
    }
  });

  // ── Step 2: Verify OTP (sandbox OTP = 000000) ───────────────────────────────
  group('2_verify_otp', () => {
    const r = http.post(
      `${BASE_URL}/v1/auth/verify-otp`,
      JSON.stringify({
        identifier: phone,
        otp: '000000',
        device_id: `journey-${__VU}-${__ITER}`,
        device_type: 'web',
      }),
      { headers: headers() }
    );
    if (!check(r, { 'verify-otp 200 or 401': (res) => res.status === 200 || res.status === 401 })) {
      journeyFailures.add(1);
      return;
    }
    if (r.status === 200) {
      const body = r.json();
      token = body?.data?.access_token;
    }
  });

  if (!token) {
    // Twilio sandbox won't approve 000000 in production — skip rest of journey
    sleep(1);
    return;
  }

  // ── Step 3: Create financial profile (onboarding) ───────────────────────────
  group('3_onboard', () => {
    const r = http.post(
      `${BASE_URL}/v1/users/me/financial-profile`,
      JSON.stringify({
        monthly_income: 150000,
        monthly_expenses: 60000,
        income_type: 'salaried',
        risk_appetite: 'moderate',
        city: 'Bengaluru',
        city_tier: 'tier1',
        date_of_birth: '1992-06-15',
        dependents: 1,
        employer_name: 'Acme Corp',
      }),
      { headers: headers(token) }
    );
    check(r, { 'profile created 201 or 409': (res) => res.status === 201 || res.status === 409 });
  });

  // ── Step 4: Add a bank account ───────────────────────────────────────────────
  group('4_add_account', () => {
    const r = http.post(
      `${BASE_URL}/v1/accounts`,
      JSON.stringify({
        bank_name: 'HDFC Bank',
        account_type: 'savings',
        balance: 250000,
        currency: 'INR',
      }),
      { headers: headers(token) }
    );
    check(r, { 'account created 201': (res) => res.status === 201 });
  });

  // ── Step 5: Create a goal ────────────────────────────────────────────────────
  group('5_create_goal', () => {
    const targetDate = new Date();
    targetDate.setFullYear(targetDate.getFullYear() + 5);
    const r = http.post(
      `${BASE_URL}/v1/goals`,
      JSON.stringify({
        title: 'Emergency Fund',
        goal_type: 'emergency_fund',
        target_amount: 500000,
        target_date: targetDate.toISOString().split('T')[0],
      }),
      { headers: headers(token) }
    );
    check(r, { 'goal created 201': (res) => res.status === 201 });
  });

  // ── Step 6: Fetch roadmap (AI) ───────────────────────────────────────────────
  group('6_roadmap', () => {
    const r = http.get(`${BASE_URL}/v1/roadmap`, { headers: headers(token) });
    check(r, { 'roadmap 200 or 404': (res) => res.status === 200 || res.status === 404 });
  });

  // ── Step 7: Community post ───────────────────────────────────────────────────
  group('7_community_post', () => {
    const r = http.post(
      `${BASE_URL}/v1/community/posts`,
      JSON.stringify({
        post_type: 'milestone',
        content: 'Just started my emergency fund journey on WealthOS!',
        display_name: `User ${__VU}`,
      }),
      { headers: headers(token) }
    );
    check(r, { 'post created 201': (res) => res.status === 201 });
  });

  sleep(2);
}
