// Soak test: sustained load for a long period.
//
// DEMO VALUES: 5 VUs for ~12 min total.
// For your own target, use the REAL stages commented below.

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m',  target: 5 }, // ramp up
    { duration: '10m', target: 5 }, // sustained load
    { duration: '1m',  target: 0 }, // ramp down
  ],
  // REAL stages for your own site:
  // stages: [
  //   { duration: '5m',  target: 30 }, // ramp up
  //   { duration: '30m', target: 30 }, // sustained load
  //   { duration: '5m',  target: 0  }, // ramp down
  // ],
  thresholds: {
    http_req_duration: ['p(95)<400'], // tighter threshold for soak
    http_req_failed:   ['rate<0.01'],
  },
};

export default function () {
  const res = http.get('https://quickpizza.grafana.com/');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}