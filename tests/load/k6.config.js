// Shared k6 configuration for WealthOS load tests
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';

export const THRESHOLDS = {
  http_req_duration: ['p(99)<500', 'p(95)<200'],
  http_req_failed: ['rate<0.01'],
};

export const STAGES_RAMP = [
  { duration: '30s', target: 100 },
  { duration: '2m', target: 500 },
  { duration: '3m', target: 1000 },
  { duration: '1m', target: 0 },
];

export const STAGES_SMOKE = [
  { duration: '30s', target: 10 },
  { duration: '30s', target: 0 },
];

export function headers(token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

export function randomPhone() {
  return `9${Math.floor(Math.random() * 900000000 + 100000000)}`;
}
