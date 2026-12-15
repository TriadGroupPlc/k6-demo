// Stress test: push beyond normal capacity to find the breaking point.
//
// DEMO VALUES: 25 VUs peak, ~5 min total.
// For your own target, use the REAL stages commented below.

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 10 }, // normal load
    { duration: '3m', target: 25 }, // push beyond capacity
    { duration: '1m', target: 0  }, // ramp down
  ],
  // REAL stages for your own site:
  // stages: [
  //   { duration: '2m', target: 100 }, // normal load
  //   { duration: '5m', target: 200 }, // push beyond capacity
  //   { duration: '2m', target: 0   }, // ramp down
  // ],
  thresholds: {
    http_req_duration: ['p(95)<2000'], // relaxed during stress
    http_req_failed:   ['rate<0.05'],  // allow up to 5% errors
  },
};

export default function () {
  const res = http.get('https://quickpizza.grafana.com/');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}