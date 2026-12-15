// Weighted multi-endpoint test against QuickPizza.
// Each endpoint is hit in proportion to its `weight`.
// 70 home + 20 api/json + 8 api/quotes + 2 api/config = 100 total,
// so the weights are effectively percentages.
//
// DEMO VALUES: 10 VUs, ~5 min total.
// For your own target, use the REAL stages commented below.

import http from 'k6/http';
import { check, sleep } from 'k6';

const ENDPOINTS = [
  { name: 'home',      url: 'https://quickpizza.grafana.com/',           weight: 70 },
  { name: 'api_json',  url: 'https://quickpizza.grafana.com/api/json',   weight: 20 },
  { name: 'api_quotes', url: 'https://quickpizza.grafana.com/api/quotes', weight: 8  },
  { name: 'api_config', url: 'https://quickpizza.grafana.com/api/config', weight: 2  },
];

// Build a list where each endpoint appears `weight` times.
// 70 home + 20 api_json + 8 api_quotes + 2 api_config = 100 entries.
const POOL = [];
for (const endpoint of ENDPOINTS) {
  for (let i = 0; i < endpoint.weight; i++) {
    POOL.push(endpoint);
  }
}

function pickRandomEndpoint() {
  const randomIndex = Math.floor(Math.random() * POOL.length);
  return POOL[randomIndex];
}

export const options = {
  stages: [
    { duration: '1m', target: 10 }, // ramp up
    { duration: '3m', target: 10 }, // steady load
    { duration: '1m', target: 0  }, // ramp down
  ],
  // REAL stages for your own site:
  // stages: [
  //   { duration: '2m', target: 50 }, // ramp up
  //   { duration: '5m', target: 50 }, // steady load
  //   { duration: '2m', target: 0  }, // ramp down
  // ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:home}':       ['p(95)<500'],
    'http_req_duration{endpoint:api_json}':   ['p(95)<600'],
    'http_req_duration{endpoint:api_quotes}': ['p(95)<500'],
    'http_req_duration{endpoint:api_config}': ['p(95)<300'],
  },
};

export default function () {
  const endpoint = pickRandomEndpoint();

  const res = http.get(endpoint.url, {
    tags: { endpoint: endpoint.name },
  });

  check(res, {
    [`${endpoint.name}: status 200`]: (r) => r.status === 200,
  });

  sleep(1);
}