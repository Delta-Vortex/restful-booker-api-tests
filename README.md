# Restful Booker API Tests

Automated API tests for the [Restful Booker](https://restful-booker.herokuapp.com/) hotel booking API, built with [Playwright](https://playwright.dev/docs/api-testing) and TypeScript. The tests send HTTP requests directly. No browser is used or needed.

- [Test plan and coverage](docs/TEST-PLAN.md)
- [Test results](docs/TEST-RESULTS.md)
- [Bug reports](docs/BUG-REPORTS.md)

## Setup

Requires [Node.js](https://nodejs.org/) 22 or newer and Git.

```bash
git clone https://github.com/Delta-Vortex/restful-booker-api-tests.git
cd restful-booker-api-tests
npm ci
```

## Running the tests

| Command | What it does |
|---|---|
| `npm test` | Run everything. Fails while known defects are open |
| `npm run test:regression` | Everything except known defects. Must pass |
| `npm run test:known-defects` | Only the tests that fail because of a documented defect |
| `npm run test:unit` | Unit tests of the support code, no network needed |
| `npx playwright test -g "API-008"` | Tests of one requirement |
| `npm run report` | Open the HTML report of the last run |
| `npm run typecheck` | Check the TypeScript code |

On Windows, use `npm.cmd` and `npx.cmd` if PowerShell blocks scripts.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `API_BASE_URL` | `https://restful-booker.herokuapp.com` | API under test, without a path |
| `BOOKER_USERNAME` | `admin` | Login, public demo account from the API documentation |
| `BOOKER_PASSWORD` | `password123` | Password of that account |

PowerShell example: `$env:API_BASE_URL = "http://localhost:3001"; npm.cmd test`

## Project structure

```
api/          Request helper, one method per endpoint
support/      Fixtures (token, reset detection), booking cleanup, shared checks, redaction, failure classes
test-data/    Unique bookings, register of known defects
tests/        API tests by area, preflight check, unit tests
reporters/    Lists every failure with its class
docs/         Test plan, results, bug reports
```

## Results and evidence

- `playwright-report/`: HTML report. Every failed test has a log of its requests and responses.
- `test-results/summary.md`: every failure with its class (known defect, new failure, environment, automation) and the observed behaviour of the API.
- `test-results/junit.xml`: JUnit results.

Tokens, passwords and authorization headers are replaced by `***` in the log. Playwright traces are off because they would store them.

## Known defects

Tests of confirmed defects keep their normal assertions and fail until the defect is fixed. They are marked with `knownDefect()` from `test-data/known-defects.ts`, which registers the wrong behaviour (e.g. `HTTP 200, 1 record stored`) and the checks that fail because of it. If either changes, the failure is reported as new. When such a test passes, the summary asks for a re-test: confirm the fix, then remove the mark.

## Continuous integration

`.github/workflows/api-tests.yml` runs on every push and pull request to `main`, and on demand.

| Job | Expected result |
|---|---|
| `regression` | Green. A failure is a new problem |
| `known-defects` | Red while documented defects are open |

The jobs run one after the other because the API is shared. Both write the failure list to the job summary and upload the HTML report.
