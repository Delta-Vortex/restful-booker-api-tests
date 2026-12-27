# Performance of booking searches (QA-012)

## Conclusion

- **All performance requirements are met**, with 1,000 and with 10,000 bookings, in three of three runs each, on two different machines. The slowest search p95 was 4.6 ms (limit 500 ms), the slowest booking p95 2.6 ms (limit 250 ms). No request failed and no answer was wrong.
- **The reported slowdown could not be reproduced.** Searches do get slower with more bookings, but only a little here: p95 about 2.1 ms with 1,000 and 4.5 ms with 10,000. The cause in production is unknown. These tests do not show that it lies outside the application.
- **Sustained load is only proven for the required 30 requests per second** (five minutes). Higher loads were tested in short steps of 20 seconds. With 10,000 bookings every ramp met the limits in its step at 720 requests per second. In the final run the limits were missed between 960 and 1,440, in CI always at 1,440.
- **More bookings lower the highest successful step:** ten times more bookings cut it roughly in half.
- **In these tests the bottleneck is the application**, not the machine or the load generator: it reads through all bookings and creates large answers, on a single CPU core (BUG-016).
- **Overload is not handled.** Beyond its limit the API answers after ten seconds or not at all. It never returned wrong data.

**Release recommendation:** the performance requirements are no reason to stop the release. This covers performance only: the [recommendation of QA-006](TEST-RESULTS.md) not to release stays valid, because its functional defects are still open. Conditions and risks are [below](#risks-and-recommendations).

## Confirmation in CI

The complete suite also ran on GitHub on 2026-12-27, with a faster processor and 4 CPU cores: 22 of 22 tests passed. All tables: [PERFORMANCE-RESULTS-CI.md](PERFORMANCE-RESULTS-CI.md).

| | Local machine | GitHub |
|---|---|---|
| Search p95 with 1,000 / 10,000 bookings, slowest run | 2.2 / 4.6 ms | 1.7 / 2.8 ms |
| Booking p95 with 1,000 / 10,000 bookings, slowest run | 2.1 / 2.6 ms | 1.7 / 1.7 ms |
| Failed or wrong answers at 30 requests per second | 0 of 54,000 | 0 of 54,000 |
| Degradation starts, 10,000 bookings | 240 to 600/s | 600/s in all runs |
| Last step that met all limits, 10,000 bookings | 840 to 1,200/s | 1,200/s in all runs |
| Last step that met all limits, 1,000 bookings | 1,920 to 2,400/s | 2,400/s in all runs, highest step |
| API / generator busy when the limits were missed, 10,000 bookings | 100% / 15 to 20% | 100% / 21 to 23% |
| Wrong answers under load that no known defect explains | 0 | 0 |

- **The conclusions are the same on both machines:** all requirements are met, more bookings lower the highest successful step, and the API is the bottleneck.
- **More CPU cores do not remove the limit.** With 4 cores the API still fails when its single core is full.
- **The large variation belongs to the local machine.** In CI the three runs reached the same steps.
- **The sudden end is confirmed.** In CI the search p95 was 20 to 23 ms at 1,200 requests per second and 4 to 10 seconds at 1,440.

The other sections describe the run on the local machine.

## Requirements

30 requests per second for five minutes, 9,000 requests in each run, after a warm-up of 30 seconds. A new API for each run. No values are averaged between runs.

| Bookings | Run | Search p95 (max. 500 ms) | Slowest search type p95 | Booking p95 (max. 250 ms) | Failed (below 1%) | Throughput (min. 95%) | Wrong data | API busy |
|---|---|---|---|---|---|---|---|---|
| 1,000 | 1 | 2.2 ms | 2.5 ms | 2.1 ms | 0 | 100% | 0 | 3% |
| 1,000 | 2 | 2.0 ms | 2.3 ms | 2.0 ms | 0 | 100% | 0 | 3% |
| 1,000 | 3 | 2.1 ms | 2.3 ms | 2.0 ms | 0 | 100% | 0 | 3% |
| 10,000 | 1 | 4.6 ms | 5.3 ms | 2.5 ms | 0 | 100% | 0 | 6% |
| 10,000 | 2 | 4.4 ms | 5.1 ms | 2.5 ms | 0 | 100% | 0 | 6% |
| 10,000 | 3 | 4.5 ms | 5.2 ms | 2.6 ms | 0 | 100% | 0 | 6% |

The longest single answer took 25 ms. The times did not rise during the five minutes.

Complete tables of this run: [PERFORMANCE-RESULTS.md](PERFORMANCE-RESULTS.md). It was measured on 2026-12-26 on Linux with 2 CPU cores (Intel Xeon, 2.3 GHz), 8 GB and Node.js 22.24.0. The API was a Node.js process without Docker, commit `619d031`.

### Workload

- **70% searches:** first and last name 40%, last name 25%, check-in date 25%, complete list 10% (confirmed by the Engineering Lead). **30% single bookings.** The numbers are exact, the order and the moments are random but the same every time.
- **Requests are sent when they are due,** also when earlier ones are not answered yet. The time counts from the planned moment, so a slow API cannot slow down the test and hide its own waiting times.
- **Every answer is compared** with the correct result, calculated from the stored data without the API. A wrong answer is a failed request, also with HTTP 200 and also if a known defect causes it. It does not count as throughput.

## Highest load in ramp tests

The load rises step by step until a limit of the ticket is missed. Each step is measured for 20 seconds, after 4 seconds of warm-up.

| Load | How long it was tested | What it shows |
|---|---|---|
| 30 requests per second | 5 minutes, 6 runs on each machine | **Sustained load:** all requirements are met |
| 60 to 2,400 requests per second | 20 seconds for each step | **Short load only.** Not a sustained capacity |

A step that met the limits can still fail when the same load lasts longer, for example through waiting requests or memory. The sustained capacity above 30 requests per second is therefore unknown.

| Bookings | Run | Degradation starts | Last step that met all limits | First step that did not |
|---|---|---|---|---|
| 1,000 | 1 | 720/s | 1,920/s | 2,400/s |
| 1,000 | 2 | 480/s | 1,920/s | 2,400/s |
| 1,000 | 3 | 720/s | 2,400/s (highest step) | not reached |
| 10,000 | 1 | 480/s | 840/s | 960/s |
| 10,000 | 2 | 240/s | 960/s | 1,080/s |
| 10,000 | 3 | 600/s | 1,200/s | 1,440/s |

- **Degradation** means that the p95 stays above twice its value at 30 requests per second. Users do not notice it yet: with 10,000 bookings and 600 requests per second the p95 was at most 18 ms.
- **The end is sudden.** In run 1 the p95 was 56 ms at 840 requests per second and 10 seconds at 960. Plan with a clear distance to the limit.
- **The runs differ by up to 50%** although the test is identical. The API also needed less CPU for the same load in the fast run (42% instead of 55% at 480 requests per second), so the machine itself was faster. It is a shared virtual machine.
- Two more ramps for the [comparison with an index](#proof-with-an-index) failed at 1,080 and 1,200.
- In a trial before the final run, a ramp with 10,000 bookings already failed at 840. **720 requests per second is the highest step that met the limits in every ramp.** It was held for 20 seconds each time, so do not use it as the capacity of the API.

### Sudden bursts (exploratory, no requirement)

Up to 100 requests at exactly the same moment, every second. Nothing failed and nothing was wrong.

| Bookings | 100 searches at once, p95 | 100 single bookings at once, p95 |
|---|---|---|
| 1,000 | 48 ms | 29 ms |
| 10,000 | 107 ms | 38 ms |

The requests are processed one after the other, so the last one waits for all others.

## Bottleneck

### It is the application

| Question | Evidence |
|---|---|
| Is the load generator too slow? | No. Against prepared answers it reaches 2,400 requests per second with a p95 of 1.8 ms. When the API failed at 100%, the generator was 15 to 23% busy |
| How much of the times belongs to the generator? | About 2 ms at 30 requests per second. That is most of what was measured with 1,000 bookings |
| Is the machine full? | No. The API uses one of two CPU cores. Node.js runs JavaScript on a single core, so a larger machine alone does not help |
| Does the test change the API? | The application is unchanged. A small probe in its process measures times and CPU. Its cost is included, so the results are slightly too high, never too low |
| Are the checks reliable? | Before every run, slow, failed and wrong answers are created on purpose, and all must be noticed |

### Cause

`models/booking.js` creates the LokiJS collection without an index. Every search and every single booking reads through the list of all bookings.

| One request at a time, p50 | 1,000 bookings | 10,000 bookings | 50,000 bookings |
|---|---|---|---|
| Single booking | 1.1 ms | 1.1 ms | 1.7 ms |
| First and last name | 1.1 ms | 1.3 ms | 3.4 ms |
| Last name | 1.0 ms | 1.4 ms | 3.3 ms |
| Check-in date | 1.3 ms | 2.9 ms | 12.3 ms |
| Complete list | 1.0 ms | 2.2 ms | 8.7 ms |

The CPU profile confirms it. About a third of the busy time is LokiJS comparing bookings (`find`, `dotSubScan`, `gtHelper`, `findAnd`). Another large part creates and sends the answers: the complete list has no pages and is 189 KB with 10,000 bookings.

Slow searches also slow down the fast requests. A single booking is cheap, but under load it waits behind the searches, so both kinds reach their limits together.

### Proof with an index

To test the cause, a copy of the application got indexes on `bookingid`, `lastname` and `bookingdates.checkin`. It is one changed line and not part of this repository. Original and copy ran alternately, twice each, with 10,000 bookings. All answers were still correct.

| | Original, run 1 | Original, run 2 | With indexes, run 1 | With indexes, run 2 |
|---|---|---|---|---|
| API busy at 480 requests per second | 45% | 43% | 25% | 28% |
| API busy at 840 requests per second | 86% | 71% | 48% | 67% |
| Highest step that met all limits | 960/s | 1,080/s | 1,440/s or more | 1,200/s or more |
| Next step | limits not met | limits not met | generator at its limit | generator at its limit |

The check-in search with 50,000 bookings took 4.5 ms instead of 13 to 14 ms (one measurement with indexes).

**Reading all bookings is a cause, but not the only one.** Indexes raise the limit by at least 20 to 33%. The cost of large answers stays: the complete list takes the same time with and without indexes. The exact limit with indexes is unknown, because the generator needs more time to check answers in a different order. Its validity check stopped these ramps, and the API was already 96 to 97% busy.

### What happens beyond the limit

The API accepts more requests than it can process and never refuses one. Waiting requests pile up until they time out after ten seconds. Some connections were also closed (`ECONNRESET`). Single cases of this happened below the limit too, at most three in a step. The probable reason is that the API closes unused connections after five seconds, sometimes in the moment when the generator uses them again. No such case occurred in the 54,000 requests of the requirement runs.

## Known defects under load

BUG-006 and BUG-007 return wrong bookings for some date searches. They existed before, so they must not look like a result of the load.

- The required workload uses only check-in dates on which nobody arrives. Its answers are the same with and without BUG-006.
- The affected searches run in a test of their own, once almost without load and once together with the normal workload. A wrong answer counts as known only if it is exactly what the defect returns.

| Load | Searches with a defect | BUG-006 | BUG-007 | Other wrong or failed answers |
|---|---|---|---|---|
| 5 requests per second | 300 | 150 | 150 | 0 of 300 |
| 45 requests per second | 900 | 450 | 450 | 0 of 2,700 |

**Load causes no new wrong answers.** The filters are wrong every time, with and without load.

## Risks and recommendations

1. **Find the cause of the reported slowdown.** It could not be reproduced, so its cause is unknown. It can be inside the application, for example with other data, other requests, simultaneous changes, more bookings or a different version, or outside, for example in the network or the server. Measure in production: response time at the API and at the user, number of bookings, requests per second, CPU of the API.
2. **Agree on the expected traffic and number of bookings,** then test that load for a longer time. Only this shows whether the sustained capacity is enough.
3. **Add indexes (BUG-016)** before the number of bookings or the traffic grows much. Return the complete list in pages.
4. **Refuse requests early when overloaded** (e.g. 503) instead of letting all of them wait.
5. **Repeat the test on the production infrastructure.** The times and limits here apply to two test machines.

### Limitations

- The production infrastructure and its history are not available. Generator and API share one machine, so there is no real network.
- The API stores its data in memory. If production uses a database, its results can be completely different.
- Only reading was tested. Creating and changing bookings at the same time could add waiting time.
- Only 30 requests per second were tested for five minutes, higher loads for 20 seconds. Slow effects such as memory leaks over days are not visible.
- The first 30 seconds after a start are warm-up and not judged.
- The names, dates and the size of the results are generated. Real data can be distributed differently.
- Docker was not used, because its virtual network would be part of the times. The CI regression still uses Docker.

## Running the tests

```bash
npm ci
npm run test:performance
```

- Takes about 90 minutes. Docker is not needed. Requires Node.js 22.6 or newer.
- Close other programs and keep the computer on power and awake. Other load changes the results.
- Results: `test-results/<run ID>/performance.md`, with every single request in `samples/`.
- The API always runs on this machine. The tests ignore `API_BASE_URL`, so they cannot reach the shared public API.

| Command | What it does | Time |
|---|---|---|
| `npm run test:performance -- --project=requirements` | Only the requirements, with the check of the generator | 40 min |
| `npm run test:performance -- --project=capacity` | Only capacity and bursts, with the check of the generator | 45 min |

**Trying out the suite:** set `PERF_QUICK` to `1` for short loads (about 6 minutes, PowerShell: `$env:PERF_QUICK = "1"`). The results are marked and are no evidence.

**When a test fails:** `new failure` means that a requirement was not met or an answer was wrong. `environment` means that the generator did not keep up and the run says nothing about the API: run it again on a quieter machine.

**CI:** `.github/workflows/performance.yml` runs on pull requests that change the performance tests, the start of the API or `package.json`, and on demand. It is separate from the regression, and `npm test` never starts a load test.
