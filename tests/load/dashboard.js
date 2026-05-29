/**
 * k6 load test — Authenticated dashboard endpoints
 * Requires: ACCESS_TOKEN env var (a valid JWT from a seeded test user)
 *
 * Run:
 *   k6 run --env BASE_URL=http://localhost:8000 \
 *          --env ACCESS_TOKEN=<token> \
 *          tests/load/dashboard.js
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend } from 'k6/metrics';
import { BASE_URL, THRESHOLDS, STAGES_RAMP, headers } from './k6.config.js';

export const options = {
  stages: STAGES_RAMP,
  thresholds: {
    ...THRESHOLDS,
    'http_req_duration{endpoint:networth}': ['p(99)<300'],
    'http_req_duration{endpoint:goals}': ['p(99)<300'],
    'http_req_duration{endpoint:recommendations}': ['p(99)<400'],
  },
};

const TOKEN = __ENV.ACCESS_TOKEN;

export default function () {
  const h = headers(TOKEN);

  group('dashboard_load', () => {
    // Net worth summary
    const nw = http.get(`${BASE_URL}/v1/networth`, { headers: h, tags: { endpoint: 'networth' } });
    check(nw, {
      'networth 200': (r) => r.status === 200,
      'networth < 300ms p99': (r) => r.timings.duration < 300,
    });

    // Goals list
    const goals = http.get(`${BASE_URL}/v1/goals`, { headers: h, tags: { endpoint: 'goals' } });
    check(goals, {
      'goals 200': (r) => r.status === 200,
    });

    // Recommendations
    const recs = http.get(`${BASE_URL}/v1/recommendations`, { headers: h, tags: { endpoint: 'recommendations' } });
    check(recs, {
      'recommendations 200': (r) => r.status === 200,
    });

    // Investments
    const inv = http.get(`${BASE_URL}/v1/investments`, { headers: h, tags: { endpoint: 'investments' } });
    check(inv, {
      'investments 200': (r) => r.status === 200,
    });

    // Community feed
    const feed = http.get(`${BASE_URL}/v1/community/feed?page=1&per_page=20`, { headers: h, tags: { endpoint: 'community' } });
    check(feed, {
      'community feed 200': (r) => r.status === 200,
    });
  });

  sleep(Math.random() * 2 + 1);
}
