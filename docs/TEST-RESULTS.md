# Test Results - Restful Booker API (QA-006)

## Release recommendation

**Do not release.** Eight defects are open. One is critical: a normal partial update destroys stored data while reporting success (BUG-005). Five are high: invalid bookings are stored (BUG-001, BUG-003, BUG-004), a filter returns the wrong bookings (BUG-007) and prices change without an error (BUG-008).

Before a release, fix at least BUG-001, BUG-003, BUG-004, BUG-005, BUG-007 and BUG-008, and run the full suite again. Details: [BUG-REPORTS.md](BUG-REPORTS.md).

## Runs

| Run | Where | Tests | Passed | Failed | New failures | Environment problems | Duration |
|---|---|---|---|---|---|---|---|
| 1 | Local, live API | 63 | 46 | 17 | 0 | 0 | 1 min 42 s |
| 2 | Local, live API | 63 | 46 | 17 | 0 | 0 | 1 min 40 s |

Both runs: 2026-12-21, Windows 11, Playwright 1.66.1, one worker, no retries, command `npm test`, branch `test/api-automation`. The same 17 tests failed in both runs, each on the check registered for its defect.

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

The other 10 tests passed: 5 observations, 1 preflight check and 4 unit tests.

## Checks of the test suite itself

Done with local copies of the [open source application](https://github.com/mwinteringham/restful-booker), not with the public server.

| Situation | Result |
|---|---|
| All eight defects repaired | All 63 tests passed |
| Server answers 403 but makes the change anyway | All 6 API-010 tests failed as new failures |
| Server reports success but saves no update or deletion | Failed as new failures |
| Data reset during the run | Affected tests classified as environment |
| Server not reachable | Preflight failed as environment, API tests not run |
| Tokens issued by the server searched in the HTML report | None found |

## Limitations

- The API is public and shared, and its data is reset every ten minutes. Results describe the state on the test date.
- Only JSON was tested. XML, form data, load and security were out of scope.
- API-012 was tested for creation only. Invalid updates are recorded as observations.
- The failure class is a first diagnosis. A new failure needs a manual review.
