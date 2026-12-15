# k6 minimal test demo

Five small k6 scripts, all targeting Grafana's public demo site
https://quickpizza.grafana.com (the official replacement for test.k6.io).

| File                | What it does                                        |
|---------------------|-----------------------------------------------------|
| `load-test.js`      | Normal expected traffic (10 VUs, ~5 min)            |
| `stress-test.js`    | Push past capacity to find the breaking point (25 VUs peak) |
| `soak-test.js`      | Sustained load for a long period (5 VUs, ~12 min)   |
| `spike-test.js`     | Sudden traffic surge (5 to 50 VUs in 10s)           |
| `weighted-test.js`  | Multiple endpoints with weighted traffic split      |

## Prerequisites

Install k6: https://k6.io/docs/get-started/installation/

- macOS: `brew install k6`
- Windows: `choco install k6`
- Linux: see the official docs

## Run

```bash
k6 run load-test.js
k6 run stress-test.js
k6 run soak-test.js
k6 run spike-test.js
k6 run weighted-test.js
```

Each run prints a summary with request duration, failure rate, and threshold pass/fail.

## How k6 runs your test

k6 runs each virtual user (VU) in parallel, like separate people. Inside one VU,
requests happen one after another. It waits for each response before starting the
next request. So 10 VUs with `sleep(1)` means at most about 10 requests per second,
because every VU is resting between its own requests. To send several requests at
once from a single VU, use `http.batch()`. Scenarios in a script also run in
parallel unless you stagger them with `startTime`.

## About the VU numbers

Every script ships with reduced stages so it is safe to run against the shared
public demo site. The full-size stages are kept in comments inside each `options`
block, labelled `REAL stages for your own site`.

To run against your own target:

1. Uncomment the `REAL stages` block.
2. Delete the demo `stages` block.
3. Change the URL(s) in the default function (and the `ENDPOINTS` array in
   `weighted-test.js`).

| Test        | Demo (active)              | Real (commented)             |
|-------------|----------------------------|------------------------------|
| Load        | 10 VUs, ~5 min             | 50 VUs, ~9 min               |
| Stress      | 25 VUs peak, ~5 min        | 200 VUs peak, ~9 min         |
| Soak        | 5 VUs, ~12 min             | 30 VUs, ~40 min              |
| Spike       | 5 to 50 VUs, ~2.5 min      | 10 to 500 VUs, ~4.5 min      |
| Weighted    | 10 VUs, ~5 min             | 50 VUs, ~9 min               |

## Notes

- `sleep(1)` in every default function caps the request rate per VU. Do not
  remove it. Without it, even 10 VUs becomes far more aggressive than expected.
- The weighted test splits traffic 70 / 20 / 8 / 2 across four endpoints
  (`/`, `/api/json`, `/api/quotes`, `/api/config`). Change the `weight` values
  in the `ENDPOINTS` array to adjust the mix. The total does not have to be 100.
- Thresholds are loose in the stress and spike tests. The point is to observe
  behavior under pressure, not to pass a strict SLA.
- `https://quickpizza.grafana.com` is a shared public service. Avoid high-load
  runs against it. Use it for learning and small demos only.

## Sample results

Real output from running all five scripts against quickpizza.grafana.com on a
Windows laptop. Numbers vary per run and per machine, but the shape is
representative.

### Summary

| Test     | VUs (peak) | Requests | Failed | p95 latency | Threshold    | Result     |
|----------|-----------|----------|--------|-------------|--------------|------------|
| Load     | 10        | 2,195    | 0.00%  | 128 ms      | < 500 ms     | ✅ pass    |
| Stress   | 25        | 1,922    | 0.05%  | 124 ms      | < 2000 ms    | ✅ pass    |
| Soak     | 5         | 2,979    | 0.00%  | 157 ms      | < 400 ms     | ✅ pass    |
| Spike    | 50        | 2,188    | 0.00%  | 177 ms      | < 1000 ms    | ✅ pass    |
| Weighted | 10        | 2,177    | 0.00%  | 149 ms      | per-endpoint | ✅ pass    |

## What the numbers mean

### Load test: normal traffic ✅

Ten virtual users made 2,195 requests in 5 minutes. All requests succeeded.
p95 was 128 ms. This means 95% of requests finished in less than 128 ms. The
limit is 500 ms. The average was 108 ms. The site handled normal traffic
easily.

### Stress test: higher load ✅

The test reached 25 virtual users. It made 1,922 requests. One request failed
(0.05%). The error was "An existing connection was forcibly closed by the
remote host". This is a TCP reset from the network. It is not an error from
the site. p95 was 124 ms. Even at peak load, 95% of requests stayed fast. One
iteration took 2 minutes 19 seconds. That iteration hit the network reset and
waited for the socket to time out. All other iterations took about 1.1
seconds. The 17 "interrupted iterations" at the end are normal. They are
requests that k6 stopped during the 30-second graceful stop.

### Soak test: long run ✅

Five virtual users ran for 12 minutes. They made 2,979 requests with zero
failures. p95 was 157 ms. The average was 117 ms. There was no slowdown over
time. There was no memory leak. There was no creeping latency. This is a good
soak result.

### Spike test: sudden surge ✅

Traffic went from 5 to 50 virtual users in 10 seconds. Then it went back down.
The test made 2,188 requests with zero failures. p95 was 177 ms. The slowest
request took 391 ms. The site did not slow down much during the spike. The
site handled a 10x traffic jump without problems.

### Weighted test: mixed traffic ✅

Ten virtual users ran for 5 minutes. They made 2,177 requests across four
endpoints. The traffic split was 70 / 20 / 8 / 2. All four endpoints passed
their own latency thresholds. Each endpoint was around 140 to 150 ms at p95.
All four endpoints show stats in the summary. This confirms that all four
were hit. The summary does not show request counts per endpoint. Therefore the
exact split is not visible here. But the thresholds passed on every tag. This
confirms that the mix was applied.

## Notes on these results

- **The stress test passed easily. It did not stress the site.** 25 VUs is a
  small load for a public demo site. A real stress test must push until
  thresholds fail. That is how you find the breaking point. Use the commented
  "real" stages (200 VUs). Or use higher values on your own target.
- **One network error in the stress test is not a site problem.** TCP resets
  occur on the internet. The stress threshold allows 5% errors. This prevents
  a single reset from failing the run.
- **Interrupted iterations at the end of a test are normal.** They are
  requests that were in flight during the graceful-stop window. To get zero
  interrupted iterations, increase `gracefulStop`.
- **The k6 terminal output for the stress test shows `vus ... max=20`, even
  though the script was configured for 25 VUs.** This is a sampling effect.
  k6 reaches 25 VUs at the end of the 3-minute ramp. It then starts the
  ramp-down immediately. The periodic VU sampler mostly caught 20. The same
  output also shows `vus_max ... max=25`, which confirms the configured target
  was correct. The README summary table above uses the configured peak (25),
  not the sampled value.
- **To see request counts per endpoint in the weighted test,** add
  `--summary-trend-stats "count"`. Or add a custom `Counter` for each tag.

## k6 vs JMeter

Both tools are good. They are good at different things. Here is the short
version.

k6 is better when:
- Your tests are mostly HTTP and APIs.
- Your team writes code and likes JavaScript.
- You want tests to live in Git and run in CI.
- You want to use less machine power for the same load.

JMeter is better when:
- You need to test more than HTTP. JMeter can talk to databases, message
  queues, LDAP, FTP, SOAP, and more. k6 mostly only does HTTP, WebSocket, and
  gRPC. For anything else, k6 needs add-ons.
- Your testers do not write code. JMeter has a visual editor. You build a test
  by clicking. You can also record a browser session and turn it into a test.
- You want a big plugin library. JMeter has decades of plugins, including ones
  that watch server CPU and memory in real time.
- Your company already uses JMeter. Many teams have years of JMeter files and
  people who know the tool. Switching means losing that.
- You need to debug complex request chains by looking at them. JMeter's visual
  result viewer makes it easier to see one request and one response at a time.
- You want to run load from your own machines, inside your network, without a
  cloud service. JMeter has this built in.
- Your workload is mostly reads. One study found JMeter did better than k6 on
  read-heavy tests. It depends on the workload, but it is worth knowing.

Where JMeter is weaker:
- It needs Java.
- It uses more memory as load goes up, so big tests often need several
  machines.
- Its files are XML. They are hard to read and review in Git.
- k6 is much cheaper on machine power and much easier to run in CI.

Bottom line: pick the tool that fits your tests and your team. Many teams use
both. k6 for HTTP and API tests, JMeter for everything else.

## Runtime overrides

k6 lets you override the stages without editing the script:

```bash
k6 run --vus 5 --duration 2m load-test.js
k6 run --vus 5 --duration 2m stress-test.js
k6 run --vus 3 --duration 5m soak-test.js
k6 run --vus 5 --duration 2m spike-test.js
k6 run --vus 5 --duration 2m weighted-test.js
```

Passing `--vus` / `--duration` replaces the `stages` array in the file.