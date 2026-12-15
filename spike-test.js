// Spike test: sudden traffic surge, then back to baseline.
//
// DEMO VALUES: 5 → 50 VUs, ~2.5 min total.
// For your own target, use the REAL stages commented below.

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 5  }, // normal baseline
    { duration: '10s', target: 50 }, // sudden spike
    { duration: '30s', target: 50 }, // hold the spike
    { duration: '10s', target: 5  }, // drop back to baseline
    { duration: '1m',  target: 5  }, // observe recovery
  ],
  // REAL stages for your own site:
  // stages: [
  //   { duration: '1m',  target: 10  }, // normal baseline
  //   { duration: '10s', target: 500 }, // sudden spike
  //   { duration: '1m',  target: 500 }, // hold the spike
  //   { duration: '10s', target: 10  }, // drop back to baseline
  //   { duration: '2m',  target: 10  }, // observe recovery
  // ],
  thresholds: {
    http_req_duration: ['p(95)<1000'], // allow latency increase
    http_req_failed:   ['rate<0.02'],  // allow minor errors during spike
  },
};

export default function () {
  const res = http.get('https://quickpizza.grafana.com/');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}