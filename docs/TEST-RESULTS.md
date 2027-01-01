# Test Results - Restful Booker API

## Intermittent failure of two browser tests

On 2026-12-30 the job `resilience` failed in [API Tests #17](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/52839135522), with 17 of 19 tests passed. The commit changed only text. Two tests expect Chrome to repeat an interrupted request, and Chrome sent it once. The second attempt of the same run passed without a change.

| Setup, Linux, Chromium 159, small test server | Request sent only once |
|---|---|
| Page as in the tests, Chrome requests `/favicon.ico` by itself | 11 of 1,050 attempts |
| Page with an empty icon, no such request | 0 of 950 attempts |

**Cause in the local runs:** the icon request can take the open connection at the moment of the submission. Chrome then opens a new connection and usually does not repeat the request. This is a defect of the test setup, not of the API.

**Change:** the test page no longer causes the icon request. If the submission still goes out once on a new connection, the test fails as `automation`. If Chrome does not repeat a request on a used connection, it fails as `new failure`. The assertions are unchanged and there are no retries.

| Check after the change | Where | Result |
|---|---|---|
| Browser tests, each repeated 40 times | Linux, Node.js process | 120 of 120 passed |
| Resilience and browser tests | Linux, Node.js process | 19 of 19 passed |
| Regression | Linux, Node.js process | 89 of 89 passed |
| Another request takes the connection on purpose, 40 attempts | Linux, Node.js process | 32 failed as `automation`, 8 passed |
| Chrome does not repeat on a used connection, forced | Linux, Node.js process | 2 of 2 failed as `new failure` |

**Limitation:** the cause is not proven for the CI run, because its report does not show which connection was used. Both tests failed in the same run, which is unlikely at the local rate of 1%. Something on that machine probably made it more frequent.

## QA-012: performance

Findings and release recommendation: [PERFORMANCE.md](PERFORMANCE.md). Complete tables: [PERFORMANCE-RESULTS.md](PERFORMANCE-RESULTS.md).

| Check | Where | Result |
|---|---|---|
| Performance suite, 85 minutes | Linux, Node.js process | 22 of 22 passed |
| Requirements: 30 requests per second for 5 minutes, 1,000 bookings | Linux, Node.js process | 3 of 3 runs met all limits |
| Requirements: 30 requests per second for 5 minutes, 10,000 bookings | Linux, Node.js process | 3 of 3 runs met all limits |
| Regression | Linux, Node.js process | 89 of 89 passed (before QA-012: 81 of 81) |
| Known defects | Linux, Node.js process | 38 of 38 detected, 0 new failures |
| Resilience tests | Linux, Node.js process | 16 of 16 passed |
| Browser tests | Linux, Node.js process, installed Chrome | 3 of 3 passed |
| Performance suite, 87 minutes | CI | 22 of 22 passed, all 6 requirement runs met all limits |
| Jobs `regression`, `resilience`, `stability` | CI, Docker | Passed |
| Job `known-defects` | CI, Docker | Red as planned |

Linux: 2026-12-26, 2 CPU cores, Node.js 22.24.0. New defect: BUG-016. CI: 2026-12-27, commit `0d68a45`, [performance run](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/52023251607).

## QA-010: interrupted requests and retries

Findings and release recommendation: [RETRY-SAFETY.md](RETRY-SAFETY.md). Tests: 138 with 4 workers, no retries.

### After the review changes

The review added BUG-014 and BUG-015 and stricter checks for BUG-011 and BUG-012.

| Check | Where | Result |
|---|---|---|
| Regression | CI | 81 of 81 passed |
| Regression, ten consecutive runs | CI | 10 of 10 passed, median 6.5 s |
| Regression, three pairs of simultaneous runs | CI | 6 of 6 passed |
| Regression, five sequential runs with one worker | CI | 5 of 5 passed, median 6.1 s |
| Resilience and browser tests | CI | 19 of 19 passed |
| Known defects | CI | 38 of 38 detected, 0 new failures |
| Regression | Windows 11, Node.js process | 81 of 81 passed |
| Resilience and browser tests | Windows 11, Node.js process, installed Chrome | 19 of 19 passed |
| Regression | Linux, Node.js process | 81 of 81 passed |
| Known defects | Linux, Node.js process | 38 of 38 detected, 0 new failures |
| Resilience and browser tests | Linux, Node.js process, Chromium 159 | 19 of 19 passed |
| Green integrity tests, each repeated 10 times | Linux, Node.js process | All passed |
| Known-defect integrity tests, each repeated 8 times | Linux, Node.js process | The same 21 failures every time |

CI: [API Tests #10](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/51076949584) on pull request #3, commit `b4beb4e`, 2026-12-22. `known-defects` is red as planned, the other jobs are green.

### First version

124 tests, commit `bdce90c`.

| Check | Where | Result |
|---|---|---|
| Regression | CI | 79 of 79 passed |
| Regression, ten consecutive runs | CI | 10 of 10 passed, median 5.2 s |
| Regression, three pairs of simultaneous runs | CI | 6 of 6 passed |
| Regression, five sequential runs with one worker | CI | 5 of 5 passed, median 4.5 s |
| Resilience and browser tests | CI | 19 of 19 passed |
| Known defects | CI | 26 of 26 detected, 0 new failures |
| Regression | Windows 11, Node.js process | 79 of 79 passed |
| Resilience and browser tests | Windows 11, Node.js process, installed Chrome | 19 of 19 passed |
| Regression | Linux, Node.js process | 79 of 79 passed (before QA-010: 60 of 60) |
| Known defects | Linux, Node.js process | 26 of 26 detected, 0 new failures (before QA-010: 17 of 17) |
| Resilience and browser tests | Linux, Node.js process, Chromium 159 | 19 of 19 passed |
| Regression, ten consecutive runs | Linux, Node.js process | 10 of 10 passed, median 7.4 s |
| Regression, three pairs of simultaneous runs | Linux, Node.js process | 6 of 6 passed |

CI: [API Tests #8](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/51071178945) on pull request #3, commit `bdce90c`, 2026-12-22, ubuntu-latest, Node.js 22, API in Docker. The jobs `regression`, `resilience` and `stability` are green. `known-defects` is red as planned.

Linux: 2026-12-22, 2 CPU cores, Node.js 22, Playwright 1.66.1, without Docker.

## QA-009: parallel execution

Findings and execution times: [INVESTIGATION.md](INVESTIGATION.md). Tests: 91 with 4 workers, no retries.

| Check | Where | Result |
|---|---|---|
| Regression | CI | 60 of 60 passed |
| Regression, ten consecutive runs | CI | 10 of 10 passed, 60 tests each, median 5.5 s |
| Regression, three pairs of simultaneous runs | CI | 6 of 6 passed |
| Regression, five sequential runs with one worker | CI | 5 of 5 passed, median 5.1 s |
| Resilience tests | CI | 14 of 14 passed |
| Known defects | CI | 17 of 17 detected, 0 new failures |
| Regression, ten consecutive runs | Windows 11, Node.js process | 10 of 10 passed, 60 tests each, median 1.9 s |
| Resilience tests | Windows 11, Node.js process | 14 of 14 passed |
| Regression, ten consecutive runs | Linux, Node.js process | 10 of 10 passed, 60 tests each, median 4.3 s |
| Regression, ten consecutive runs | Linux, Docker | 10 of 10 passed, 60 tests each, median 5.4 s |
| Regression, three pairs of simultaneous runs | Linux, Docker | 6 of 6 passed |
| Resilience tests | Linux, Docker | 14 of 14 passed |
| Known defects | Linux, Docker | 17 of 17 detected, 0 new failures |

CI: [API Tests #5](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/51059126265) on pull request #2, commit `3ce5cd3`, 2026-12-22, ubuntu-latest, Node.js 22, API in Docker with the real `node:24` image. The jobs `regression`, `resilience` and `stability` are green. `known-defects` is red as planned.

Linux: 2026-12-22, 2 CPU cores, Node.js 22, Playwright 1.66.1. Docker Hub was not reachable from this machine, so its Docker results use a replacement for `node:24` that contains Node.js 22.

# QA-006: API tests

## Release recommendation

**Do not release.** Eight defects are open. One is critical: a normal partial update destroys stored data while reporting success (BUG-005). Five are high: invalid bookings are stored (BUG-001, BUG-003, BUG-004), a filter returns the wrong bookings (BUG-007) and prices change without an error (BUG-008).

Before a release, fix at least BUG-001, BUG-003, BUG-004, BUG-005, BUG-007 and BUG-008, and run the full suite again. Details: [BUG-REPORTS.md](BUG-REPORTS.md).

## Runs

| Run | Where | Tests | Passed | Failed | New failures | Environment problems | Duration |
|---|---|---|---|---|---|---|---|
| 1 | Local, live API | 63 | 46 | 17 | 0 | 0 | 1 min 42 s |
| 2 | Local, live API | 63 | 46 | 17 | 0 | 0 | 1 min 40 s |
| 3 | GitHub Actions, live API, job `regression` | 46 | 46 | 0 | 0 | 0 | 46 s (job) |
| 3 | GitHub Actions, live API, job `known-defects` | 18 | 1 | 17 | 0 | 0 | 44 s (job) |
| 4 | Local, live API, after the review changes | 73 | 56 | 17 | 0 | 0 | 1 min 42 s |

Runs 1, 2 and 4: 2026-12-21, Windows 11, Playwright 1.66.1, one worker, no retries, command `npm test`, branch `test/api-automation`.

Run 3: [API Tests #1](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/50894725936) on pull request #1, commit `7b1f6e4`, 2026-12-21, ubuntu-latest, Node.js 22. The `known-defects` job is red as planned. The preflight check runs in both jobs, so the two jobs together count 64 instead of 63.

Run 4 has 10 more unit tests. The API tests are the same. From this run on, a failure counts as a known defect only if the API shows the registered behaviour and exactly the registered checks fail.

The same 17 tests failed in all four runs, each because of its registered defect.

## Requirements

| Requirement | Result | Failed / total | Defects |
|---|---|---|---|
| API-001 Health check | Passed | 0 / 1 | |
| API-002 Valid login | Passed | 0 / 1 | |
| API-003 Invalid login | Passed | 0 / 4 | |
| API-004 Create booking | Passed | 0 / 2 | |
| API-005 Correct data and types | **Failed** | 1 / 8 | BUG-008 |
| API-006 Filters | **Failed** | 2 / 7 | BUG-006, BUG-007 |
| API-007 Full update | Passed | 0 / 3 | |
| API-008 Partial update | **Failed** | 2 / 7 | BUG-005 |
| API-009 Delete booking | Passed | 0 / 1 | |
| API-010 Unauthorized requests | Passed | 0 / 6 | |
| API-011 Nonexistent booking | Passed | 0 / 1 | |
| API-012 Invalid data | **Failed** | 12 / 12 | BUG-001, BUG-002, BUG-003, BUG-004 |

The other 20 tests of run 4 passed: 5 observations, 1 preflight check and 14 unit tests.

## Checks of the test suite itself

Done with local copies of the [open source application](https://github.com/mwinteringham/restful-booker), not with the public server.

| Situation | Result |
|---|---|
| All eight defects repaired | All 73 tests passed |
| Empty names answered with HTTP 500 instead of 200, with and without a stored record | The 3 BUG-001 tests reported as new failures |
| Partial date update also changes the price | The 2 BUG-005 tests reported as new failures |
| Some GET requests answered with HTTP 500 | Reported as new failures. Bookings with unverified ownership were not deleted |
| Server answers 403 but makes the change anyway | All 6 API-010 tests failed as new failures |
| Server reports success but saves no update or deletion (checked before the review changes) | Failed as new failures |
| Data reset during the run | Affected tests classified as environment |
| Server not reachable | Preflight failed as environment, API tests not run |
| Tokens issued by the server searched in the HTML report | None found |

## Limitations

- The API is public and shared, and its data is reset every ten minutes. Results describe the state on the test date.
- Only JSON was tested. XML, form data, load and security were out of scope.
- API-012 was tested for creation only. Invalid updates are recorded as observations.
- The failure class is a first diagnosis. A new failure needs a manual review.
