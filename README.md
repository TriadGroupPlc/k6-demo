# k6 minimal test demo

Five small k6 scripts, all targeting Grafana's public demo site
https://quickpizza.grafana.com — the official replacement for test.k6.io.

| File                | What it does                                        |
|---------------------|-----------------------------------------------------|
| `load-test.js`      | Normal expected traffic (10 VUs, ~5 min)            |
| `stress-test.js`    | Push past capacity to find the breaking point (25 VUs peak) |
| `soak-test.js`      | Sustained load for a long period (5 VUs, ~12 min)   |
| `spike-test.js`     | Sudden traffic surge (5 → 50 VUs in 10s)            |
| `weighted-test.js`  | Multiple endpoints with weighted traffic split      |

## Prerequisites

Install k6: https://k6.io/docs/get-started/installation/

- macOS:   `brew install k6`
- Windows: `choco install k6`
- Linux:   see the official docs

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
requests happen one after another — it waits for each response before starting the
next. So 10 VUs with `sleep(1)` means at most about 10 requests per second, because
every VU is resting between its own requests. To send several requests at once
from a single VU, use `http.batch()`. Scenarios in a script also run in parallel
unless you stagger them with `startTime`.

## About the VU numbers

Every script ships with **reduced stages** so it is safe to run against the shared
public demo site. The full-size stages are kept in comments inside each `options`
block, labelled `REAL stages for your own site`.

To run against your own target:

1. Uncomment the `REAL stages` block.
2. Delete the demo `stages` block.
3. Change the URL(s) in the default function
   (and the `ENDPOINTS` array in `weighted-test.js`).

| Test        | Demo (active)              | Real (commented)             |
|-------------|----------------------------|------------------------------|
| Load        | 10 VUs, ~5 min             | 50 VUs, ~9 min               |
| Stress      | 25 VUs peak, ~5 min        | 200 VUs peak, ~9 min         |
| Soak        | 5 VUs, ~12 min             | 30 VUs, ~40 min              |
| Spike       | 5 → 50 VUs, ~2.5 min       | 10 → 500 VUs, ~4.5 min       |
| Weighted    | 10 VUs, ~5 min             | 50 VUs, ~9 min               |

## Notes

- `sleep(1)` in every default function caps the request rate per VU. Do not
  remove it — without it, even 10 VUs becomes far more aggressive than expected.
- The weighted test splits traffic 70 / 20 / 8 / 2 across four endpoints
  (`/`, `/api/json`, `/api/quotes`, `/api/config`). Change the `weight` values
  in the `ENDPOINTS` array to adjust the mix; the total does not have to be 100.
- Thresholds are deliberately loose in the stress and spike tests — the point
  is to observe behavior under pressure, not to pass a strict SLA.
- `https://quickpizza.grafana.com` is a shared public service. Avoid high-load
  runs against it; use it for learning and small demos only.

## Sample results

Real output from running all five scripts against quickpizza.grafana.com
on a Windows laptop. Numbers vary per run and per machine, but the shape
is representative.

### Summary

| Test     | VUs (peak) | Requests | Failed | p95 latency | Threshold       | Result  |
|----------|-----------|----------|--------|-------------|-----------------|---------|
| Load     | 10        | 2,195    | 0.00%  | 128 ms      | < 500 ms        | ✅ pass |
| Stress   | 25        | 1,922    | 0.05%  | 124 ms      | < 2000 ms       | ✅ pass |
| Soak     | 5         | 2,979    | 0.00%  | 157 ms      | < 400 ms        | ✅ pass |
| Spike    | 50        | 2,188    | 0.00%  | 177 ms      | < 1000 ms       | ✅ pass |
| Weighted | 10        | 2,177    | 0.00%  | 149 ms      | per-endpoint    | ✅ pass |

### What the numbers mean

**Load test - normal traffic.** Ten virtual users made 2,195 requests over
5 minutes and every single one succeeded. p95 was 128 ms, meaning 95% of
requests finished in under 128 ms — well under the 500 ms limit. Average was
108 ms. This is a healthy result: the site handled expected traffic easily.

**Stress test - pushing harder.** Peak of 25 virtual users, 1,922 requests.
One request failed (0.05%) with the error "An existing connection was forcibly
closed by the remote host" — that's a TCP reset from the network, not the site
returning an error. p95 was 124 ms, so even under peak load, 95% of requests
were still fast. One iteration took 2 minutes 19 seconds because it was the
one that hit the network reset and had to wait for the socket to time out;
everything else stayed around 1.1 s. The 17 "interrupted iterations" at the
end are normal — they're requests caught by k6's 30-second graceful stop when
the ramp-down finished.

**Soak test - long run.** Five virtual users for 12 minutes, 2,979 requests,
zero failures. p95 was 157 ms and average 117 ms. No sign of slowdown over
time, no memory leak, no creeping latency. This is exactly what a good soak
run looks like.

**Spike test - sudden surge.** Traffic jumped from 5 to 50 virtual users in
10 seconds, then back down. 2,188 requests, zero failures. p95 was 177 ms and
the slowest request was 391 ms — no dramatic slowdown during the spike. The
site absorbed a 10× traffic jump without breaking a sweat.

**Weighted test - mixed traffic.** Ten virtual users for 5 minutes, 2,177
requests spread across four endpoints at 70 / 20 / 8 / 2. All four endpoints
passed their own latency thresholds, each around 140–150 ms at p95. Because
all four show stats in the summary, all four were definitely hit. The summary
does not print per-endpoint request counts, so the exact split isn't visible
here — but the thresholds passing on every tag confirms the mix was applied.

### Things worth knowing about these results

- **The stress test passed easily - that means it didn't really stress
  anything.** 25 VUs is nothing for a public demo site. A real stress test
  should keep pushing until thresholds *fail*, so you find the actual breaking
  point. Use the commented "real" stages (200 VUs) or go higher on your own
  target.
- **One network error in stress is not a site problem.** TCP resets happen
  on the internet. The 5% error allowance in the stress thresholds exists
  precisely so a stray reset doesn't fail the run.
- **Interrupted iterations at the end of a test are normal.** They're
  in-flight iterations that hit the graceful-stop window. If you want zero
  interrupted iterations, give the test a longer `gracefulStop`.
- **`vus max=20` in the stress output, despite a target of 25,** is a
  sampling artifact. The 25-VU peak is reached at the very end of the 3-minute
  ramp and immediately starts ramping down, so k6's periodic VU sampler
  mostly caught 20. `vus_max=25` in the same output confirms the target was
  configured correctly.
- **To see per-endpoint request counts** in the weighted test, add
  `--summary-trend-stats "count"` or wire up a custom `Counter` per tag.

## k6 vs JMeter

Both tools are good. They are good at different things. Here is the short version.

**k6 is better when:**
- Your tests are mostly HTTP and APIs.
- Your team writes code and likes JavaScript.
- You want tests to live in Git and run in CI.
- You want to use less machine power for the same load.

**JMeter is better when:**
- You need to test more than HTTP. JMeter can talk to databases, message
  queues, LDAP, FTP, SOAP, and more. k6 mostly only does HTTP, WebSocket,
  and gRPC. For anything else, k6 needs add-ons.
- Your testers do not write code. JMeter has a visual editor. You build a test
  by clicking. You can also record a browser session and turn it into a test.
- You want a big plugin library. JMeter has decades of plugins, including ones
  that watch server CPU and memory in real time.
- Your company already uses JMeter. Many teams have years of JMeter files and
  people who know the tool. Switching means losing that.
- You need to debug complex request chains by looking at them. JMeter's visual
  result viewer makes it easier to see one request and one response at a time.
- You want to run load from your own machines, inside your network, without
  a cloud service. JMeter has this built in.
- Your workload is mostly reads. One study found JMeter did better than k6 on
  read-heavy tests. It depends on the workload, but it is worth knowing.

**Where JMeter is weaker:**
- It needs Java.
- It uses more memory as load goes up, so big tests often need several machines.
- Its files are XML. They are hard to read and review in Git.
- k6 is much cheaper on machine power and much easier to run in CI.

**Bottom line:** pick the tool that fits your tests and your team. Many teams
use both - k6 for HTTP and API tests, JMeter for everything else.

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