# Test Plan - Restful Booker API (QA-006, QA-009, QA-010, QA-012)

## Scope

All eight endpoints of the [Restful Booker API](https://restful-booker.herokuapp.com/apidoc/index.html), tested with HTTP requests only. JSON is the only format tested. XML, form data and security testing are out of scope. QA-009 added parallel execution, outages and restarts. QA-010 added interrupted requests, retries and recovery. QA-012 added performance tests.

## Coverage

| Requirement | What is checked | Tests |
|---|---|---|
| API-001 | `GET /ping` returns the documented 201, content type and body | 1 |
| API-002 | Valid credentials return a token, and the token authorizes a real update | 1 |
| API-003 | Wrong password, unknown user, empty and missing credentials return no token | 4 |
| API-004 | A created booking has a positive ID and is stored; identical bookings get different IDs | 2 |
| API-005 | Values and data types: deposit true / false, price zero, decimal price, same-day stay, leap day, special characters, no additional needs | 8 |
| API-006 | Filters by first name, last name, both, checkin, checkout, exact date, no match | 7 |
| API-007 | Full update with a token and with basic authentication; other bookings unchanged | 3 |
| API-008 | Partial update of price, deposit, needs, both dates, names, and one date only | 7 |
| API-009 | Deleted booking returns 404 and is no longer listed; other bookings unchanged | 1 |
| API-010 | PUT, PATCH and DELETE without credentials and with an invalid token; data unchanged | 6 |
| API-011 | A nonexistent booking returns 404 | 1 |
| API-012 | Empty names (3), missing required fields (7), negative price, checkout before checkin; no record created | 12 |
| Observations | Invalid updates: the stored data must match what the response claims | 5 |
| Concurrency | Simultaneous creations, full updates and partial updates do not mix or lose data | 3 |
| Interrupted | Creation, updates and deletion that fail before or after processing, gateway timeout, disconnected client, and the retry after each | 11 |
| Recovery, Retry, Concurrency (QA-010) | Lookup after a failure, identical bookings, delayed requests, simultaneous and partly interrupted creations, different keys, current version | 9 |
| BUG-010 to BUG-013 | Saved despite an error, repeated creation, change of an old version, missing booking | 12 |
| BUG-014, BUG-015 | Old ID after a restart, changed IDs, overwritten bookings | 9 |
| Browser | Chrome repeats an interrupted creation by itself | 3 |
| Resilience | Outage, restart, reset detection, safe cleanup, simultaneous runs, controlled failures, crash after a creation, repeated deletion after a restart | 16 |

61 API tests, 41 integrity tests, 3 browser tests, 16 resilience tests, 1 preflight check and 24 unit tests of the support code: 146 in total.

The performance tests are a separate suite with 22 tests (`npm run test:performance`):

| Tests | What is checked | Number |
|---|---|---|
| Generator | The load generator is fast enough, and it notices slow, failed and wrong answers | 5 |
| Requirements | The limits of QA-012 with 1,000 and 10,000 bookings, three runs each | 6 |
| Capacity | Rising load until a limit is missed, three times for each size, and simultaneous requests | 8 |
| Known defects | Load does not change the answers of BUG-006 and BUG-007 and causes no other wrong ones | 1 |
| Diagnosis | Time of single requests with up to 50,000 bookings, CPU profile | 2 |

## Approach

- **Independent verification:** every create, update, delete and refused request is checked with a separate GET. A success status alone never passes a test.
- **Expected results** come from the ticket and the API documentation, not from observed behaviour.
- **Independence:** every test creates its own bookings with unique names. Tests can run alone and in any order.
- **Shared data:** no predefined IDs or record counts are used. Date filters are combined with a unique name so bookings of other users cannot interfere.
- **Cleanup:** runs after every test, also after a failure. A booking is deleted only if its name shows that this run created it, because the API may reuse IDs after a reset. It is deleted with a token from before the booking was created, which a restarted server refuses. If the ownership cannot be verified, for example because the request returns HTTP 500, the booking is not deleted and the test fails with a cleanup error.
- **Environment:** every run starts its own Restful Booker (fixed commit, UTC) and writes to its own results folder.
- **Parallel execution:** four workers, no retries, no fixed waits. A server that is not local gets one worker.
- **Interrupted requests:** a proxy closes the connection at an exact request, so nothing depends on timing. Every test proves whether the application processed the request. Failures are only caused on local servers, the proxy refuses any other.
- **Risk tests:** `Interrupted`, `Recovery` and `Browser` tests describe what the application does today, also where that is a risk, e.g. a duplicate after a retry. If one fails, the behaviour has changed: review the retry rules in [RETRY-SAFETY.md](RETRY-SAFETY.md).
- **Performance:** workload, limits and method are in [PERFORMANCE.md](PERFORMANCE.md). Load tests always use an API on this machine and can not be sent to another one.
- **Restarts:** resilience tests stop and restart servers of their own, never the server of the run.

## Interpretations

| Topic | Decision |
|---|---|
| API-003 | The API answers a rejected login with HTTP 200 and a reason. The requirement only forbids granting access, so this is recorded as an observation |
| API-006 | The documentation defines both date filters as "greater than or equal to" |
| API-010 | The status is not documented. 401 and 403 are both accepted |
| API-012 | Covers creation. Invalid updates are recorded as observations |
| QA-010, repeated creation | Two submissions with the same data are two bookings (API-004). Only a repetition marked by the client is the same submission |
| QA-010, `Idempotency-Key` | Not agreed yet. The tests check the contract proposed in [RETRY-SAFETY.md](RETRY-SAFETY.md) |
| QA-010, error status | An error (4xx or 5xx) means that nothing was changed |
| QA-012, limits | They apply to the constant load of 30 requests per second. Bursts are only reported |
| QA-012, wrong answers | An answer with wrong data is a failed request, also if a known defect causes it |
| Required fields | All fields except `additionalneeds`. A name of only spaces counts as empty |

## Failure classes (AUT-010)

| Class | Meaning | Action |
|---|---|---|
| known defect | The API showed exactly the registered behaviour of a documented defect, and exactly the registered checks failed | None, see `BUG-REPORTS.md` |
| new failure | Any other failed check: no registered defect, a defect that behaves differently (e.g. HTTP 500 instead of 200), an additional failed check, or a failed cleanup | Investigate as a possible defect |
| environment | API unreachable, platform error (429, 502, 503, 504), or data reset during the test | Run again |
| automation | The test code broke, the test ran out of time, or its setup did not create the intended situation | Fix the test |

A data reset is detected with a separate booking that no test touches. If a test fails and that booking is proven to be gone too, the server was reset. A failed request does not count as a reset. The class is a first diagnosis and never changes a test result.

## Risks

- The local version can differ from the public one. The public API can be slow, asleep or changed without notice.
- A reset can make a test fail (reported as environment). It cannot make a failing test pass.
