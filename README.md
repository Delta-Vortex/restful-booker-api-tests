# Restful Booker API Tests

Automated API tests for the [Restful Booker](https://restful-booker.herokuapp.com/) hotel booking API, built with [Playwright](https://playwright.dev/docs/api-testing) and TypeScript. The tests send HTTP requests directly. Only the three browser tests need an installed Google Chrome.

- [Test plan and coverage](docs/TEST-PLAN.md)
- [Test results](docs/TEST-RESULTS.md)
- [Bug reports](docs/BUG-REPORTS.md)
- [Investigation of parallel execution](docs/INVESTIGATION.md)
- [Booking integrity when the network fails](docs/RETRY-SAFETY.md)
- [Performance of booking searches](docs/PERFORMANCE.md)

## Setup

Requires [Node.js](https://nodejs.org/) 22 or newer, Git, and [Docker](https://docs.docker.com/get-started/get-docker/) with Compose.

```bash
git clone https://github.com/Delta-Vortex/restful-booker-api-tests.git
cd restful-booker-api-tests
npm ci
```

Every run starts its own Restful Booker in Docker and removes it at the end. The first run builds the image, which takes a few minutes.

**Without Docker:** set `BOOKER_RUNTIME` to `process`. The same version of the API then runs as a Node.js process. PowerShell: `$env:BOOKER_RUNTIME = "process"`

## Running the tests

| Command | What it does |
|---|---|
| `npm test` | Run everything. Fails while known defects are open |
| `npm run test:regression` | Everything except known defects. Must pass |
| `npm run test:known-defects` | Only the tests that fail because of a documented defect |
| `npm run test:integrity` | Interrupted requests, retries and recovery, with the browser tests. Fails while known defects are open |
| `npm run test:resilience` | Outages, restarts, simultaneous runs, controlled failures and the browser tests. Must pass |
| `npm run test:stability` | The regression ten times in a row. Must pass |
| `npm run test:simultaneous` | Three pairs of independent regression runs. Must pass |
| `npm run test:performance` | Load tests, about 90 minutes. Not part of `npm test`. Must pass |
| `npm run test:unit` | Unit tests of the support code |
| `npx playwright test -g "API-008"` | Tests of one requirement |
| `npm run report` | Open the HTML report of the last run |
| `npm run typecheck` | Check the TypeScript code |

On Windows, use `npm.cmd` and `npx.cmd` if PowerShell blocks scripts.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `BOOKER_RUNTIME` | `docker` | How the private API runs: `docker` or `process` |
| `API_BASE_URL` | not set | Use this API instead of a private one, without a path |
| `RUN_ID` | generated | Name of the results folder. Must be different for runs at the same time |
| `BOOKER_USERNAME` | `admin` | Login, public demo account from the API documentation |
| `BOOKER_PASSWORD` | `password123` | Password of that account |

The version of the API is the commit in `package.json` (`restful-booker`). To update it, change the commit, run `npm install`, and run all tests again.

**Shared public API:** set `API_BASE_URL` to `https://restful-booker.herokuapp.com` and run `npm test -- --project=api`. A server that is not local always gets one worker. More workers or repeated tests are refused.

## Project structure

```
api/          Request helper, one method per endpoint
environment/  Starts and stops the private API
support/      Fixtures, reset detection, booking cleanup, checks, failure classes, fault proxy, unreliable connection
test-data/    Unique bookings, register of known defects
tests/        API tests by area, integrity, browser and resilience tests, preflight check, unit tests
performance/  Load tests with their own load generator, and measurement inside the API
scripts/      Repeated runs, opening the latest report
reporters/    Lists every failure with its class
docs/         Test plan, results, bug reports, investigations
```

## Results and evidence

Every run writes to its own folder, `test-results/<run ID>/`. Old folders can be deleted at any time.

- `report/`: HTML report. Every failed test has a log of its requests and responses.
- `summary.md`, `summary.json`: every failure with its class (known defect, new failure, environment, automation) and the observed behaviour of the API.
- `server.log`: log of the private API.
- `junit.xml`: JUnit results.

Tokens, passwords and authorization headers are replaced by `***` in the log. Playwright traces are off because they would store them.

## Known defects

Tests of confirmed defects keep their normal assertions and fail until the defect is fixed. They are marked with `knownDefect()` from `test-data/known-defects.ts`, which registers the wrong behaviour (e.g. `HTTP 200, 1 record stored`) and the checks that fail because of it. If either changes, the failure is reported as new. When such a test passes, the summary asks for a re-test: confirm the fix, then remove the mark.

## Continuous integration

`.github/workflows/api-tests.yml` runs on every push and pull request to `main`, and on demand.

| Job | Expected result |
|---|---|
| `regression` | Green. A failure needs investigation: application defect, test defect or environment problem |
| `resilience` | Green. A failure means that outages or restarts are not handled correctly, or that the browser behaves differently |
| `stability` | Green. Ten consecutive runs, three pairs of simultaneous runs, and sequential runs to compare the time |
| `known-defects` | Red while documented defects are open |

`.github/workflows/performance.yml` runs the load tests, only when they or `package.json` change, and on demand. It must be green.

The jobs of `api-tests.yml` run at the same time, each with its own API in Docker. All write to the job summary and upload their results.
