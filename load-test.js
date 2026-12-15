// Load test: expected normal traffic.
//
// DEMO VALUES (safe for public test sites): 10 VUs, ~5 min total.
// For your own target, use the REAL stages commented below.

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 10 }, // ramp up
    { duration: '3m', target: 10 }, // hold
    { duration: '1m', target: 0  }, // ramp down
  ],
  // REAL stages for your own site:
  // stages: [
  //   { duration: '2m', target: 50 }, // ramp up to 50 VUs
  //   { duration: '5m', target: 50 }, // stay at 50 VUs
  //   { duration: '2m', target: 0  }, // ramp down
  // ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests under 500ms
    http_req_failed:   ['rate<0.01'], // error rate below 1%
  },
};

export default function () {
  const res = http.get('https://quickpizza.grafana.com/');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1); // keeps request rate per VU down — don't remove
}