# Investigation of intermittent failures in parallel execution (QA-009)

## Conclusion

- **Parallel execution alone does not cause the reported failures.** The unchanged QA-006 suite gave the same result in 10 of 10 parallel runs (4 and 8 workers) and in a run with every regression test repeated 20 times.
- **A server that loses its data during a run causes all three reported symptoms.** Restful Booker keeps bookings and tokens in memory and numbers bookings from 1 after every start. The public server is reset every ten minutes. A rerun meets a stable server and passes.
- **Two runs in the same folder deleted each other's result files.** This was a defect of the framework.
- **No race condition was found in the application.** It has a pattern that would become one after a small change, so new tests watch it.

Every run now has a private server and its own results folder. Ten of ten consecutive runs with four workers passed, without retries or fixed waits.

## Method

Application: `mwinteringham/restful-booker`, commit `619d031`. Suite: QA-006 on `main`, commit `efa5d59`, first without any change. 2026-12-22, Linux, 2 CPU cores, Node.js 22. The shared public API received no parallel or repeated tests.

| # | Experiment with the unchanged suite | Result |
|---|---|---|
| 1 | Sequential baseline, 5 runs | Same result 5 times: 56 passed, 17 known defects |
| 2 | 4 workers, 5 runs, and 8 workers, 5 runs | Same result 10 times |
| 3 | 8 workers, every regression test 20 times | 821 of 821 passed |
| 4 | Two runs at once, separate folders, one server, 3 pairs | Same result 6 times |
| 5 | Two runs at once, **same folder**, 6 pairs | **2 of 6 pairs damaged:** `ENOENT` for result files, 3 known defects reported as `automation` |
| 6 | Server killed and started during a run, 4 workers, 5 runs | **4 of 5 runs failed**, 1 to 4 tests each, all classified `environment` |
| 7 | Same with one worker, 3 runs | **2 of 3 runs failed**. Parallel execution is not needed for this failure |
| 8 | 2,000 bookings, 100 at a time: create, update, filter, read, delete | No wrong, lost or mixed data |

## The reported symptoms

| Report | Reproduced | Cause | Type |
|---|---|---|---|
| Missing bookings | Yes, 6 and 7 | A restart deletes all bookings: `GET` returns 404 | Environment |
| Unexpected response codes | Yes, 6 and 7 | After a restart, old tokens get 403 and lost bookings get 404 or 405. Connections fail during the restart | Environment |
| Inconsistent query results | Only together with a restart | Bookings created before the restart are missing from the list. No inconsistent result was seen on a stable server (3, 4, 8) | Environment |
| Failures disappear on a rerun | Yes, 6 and 7 | The restart is over | Environment |

The pilot reports are simulated and contain no logs, so this shows a cause that produces the symptoms, not that it was the cause in the pilot.

## Findings

### Automation

| ID | Finding | Status |
|---|---|---|
| AUTO-1 | All runs wrote to `test-results/` and `playwright-report/`. Playwright empties the output folder at the start, so a second run deleted files of the first (experiment 5) | Fixed: one folder for each run |
| AUTO-2 | Cleanup checked who owns a booking and then deleted it with basic authentication. If the server restarted between the two requests, the ID could already belong to another run, and that booking was deleted. Shown with an exactly timed restart, not seen in a normal run | Fixed: cleanup uses a token from before the booking was created. A restarted server refuses it |
| AUTO-3 | One test used a booking built once for each worker, so repeated tests shared the same names. It caused no failure | Fixed: built for every test |

### Environment

| ID | Finding | Status |
|---|---|---|
| ENV-1 | The public server is shared, is reset during runs and cannot be inspected | Fixed: private server for every run, with its log in the results |
| ENV-2 | The application formats dates in the time zone of its server, so results depend on the machine | Controlled: the server always runs in UTC. See BUG-009 |

### Application

| ID | Finding | Status |
|---|---|---|
| BUG-009 | On a server west of UTC every booking date is returned one day early | Open, see [BUG-REPORTS.md](BUG-REPORTS.md) |
| Risk | `routes/index.js` stores the request body in the undeclared variables `newBooking` and `updatedBooking`, which all requests share. Nothing asynchronous happens between storing and using them, so requests cannot mix today. In a copy of the application with one asynchronous step added, bookings did mix | No defect. Two of the three `Concurrency` tests fail as soon as this happens. Recommendation: declare both with `const` |

### Suspicion that was not confirmed

After a restart, a new booking can get the ID of the lost control booking, which could hide the reset. The QA-006 suite still classified this case correctly, because its cleanup removed the new booking first. With the safer cleanup (AUTO-2) that no longer happens, so the control booking is now recognised by its name and not only by its ID.

## The solution

| Problem | Solution |
|---|---|
| Shared server | `environment/` starts one Restful Booker for each run, on a free port, from a fixed commit. `API_BASE_URL` selects another server |
| Shared results | `test-results/<run ID>/` for each run |
| Shared data | Already unique in QA-006. Tests still create their own bookings |
| Parallel load on the public API | A server that is not local gets one worker. More workers or repeated tests are refused |
| Difficult investigation | `server.log`, API address, number of workers, and a note if the server lost its data during the run |

## Controlled failures

`npm run test:resilience` runs the real regression through a proxy that causes one failure at an exact request. The run must fail with the right class.

| Situation | Expected and actual class |
|---|---|
| No fault (control) | No failure |
| Server down for ten requests, then started again | environment. Later tests pass |
| Server restarted during the run | environment |
| Restart, and a new booking gets the ID of the control booking | environment |
| Booking disappears after creation | new failure |
| Update answered with the data of another booking | new failure |
| Additional booking in a query result | new failure |
| HTTP 500 for a valid request | new failure |
| HTTP 503 | environment |

Other tests in the same command stop and restart a real server and check the client, the reset detection and the cleanup. One starts two complete runs on **one** server at the same time: both find exactly the 17 known defects, and all other bookings are unchanged afterwards.

The new tests were checked by undoing the fixes. Reset detection by ID only: 2 tests failed. Cleanup with basic authentication: 1 test failed. Application copy with a real race: 2 tests failed.

## Execution times

### CI jobs, before and after

| | Before (QA-006, public API, 1 worker) | After (private API in Docker, 4 workers) |
|---|---|---|
| CI runs | [#1](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/50894725936), [#2](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/50895682309), [#3](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/50897934837), [#4](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/50899047070) | [#5](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/51059126265) |
| Job `regression` | 46 s, 17 s, 26 s, 47 s | 37 s |
| Job `known-defects` | 44 s, 33 s, 15 s, 20 s | 39 s |
| Whole pipeline | 2 min 1 s, 1 min 19 s, 55 s, 1 min 30 s | 2 min 36 s |

**CI is not faster.** The `regression` job is within the range of the old runs. The whole pipeline takes longer because of the new jobs `resilience` (1 min 23 s) and `stability` (2 min 26 s).

In the `regression` job the test run took 27.4 s including the build of the Docker image. The same tests take 5.5 s when the image exists. The build therefore costs about 20 s in every job, which uses up the time saved by the private API.

### Regression without the image build

| Where | Suite | Workers | Time |
|---|---|---|---|
| CI, Docker | After | 1 | 5.1 s |
| CI, Docker | After | 4 | 5.5 s |
| Linux, 2 CPU cores, Node.js process | Before | 1 | 2.8 s |
| Linux, 2 CPU cores, Node.js process | After | 1 | 3.7 s |
| Linux, 2 CPU cores, Node.js process | After | 4 | 4.3 s |
| Windows 11, Node.js process | After | 4 | 1.9 s |
| Linux, 100 ms added to every request | After | 1 | 50 s |
| Linux, 100 ms added to every request | After | 4 | 14.5 s |

Medians. The suite has 60 tests, before 56. The rows with 100 ms are two runs each and contain only the `api` project (45 tests).

**Four workers do not make this suite faster.** A local request takes about a millisecond, so a worker costs more to start than it saves. This did not change with 881 tests (38 s with one worker, 42 s with four). Four workers are 3.5 times faster when every request takes 100 ms, as on a remote server.

### Recommendation

Keep four workers. The suite is proven to be safe with them, the cost is below one second, and they help if the API gets slower. The result of this ticket is reliability, not speed.

To shorten CI, avoid the image build: run the `regression` and `known-defects` jobs with `BOOKER_RUNTIME=process`, or store the finished image in a registry. This is not part of this change.

## Local and public application

| Topic | Local | Public |
|---|---|---|
| Version | Fixed commit `619d031` | Unknown, can change without notice |
| Known defects | The same 17 tests fail with the same behaviour | 17 tests on 2026-12-21 (QA-006) |
| Data | Ten seed bookings and the bookings of the run | Bookings of all users |
| Reset | Only when the server starts | Every ten minutes |
| Time for a request | About 1 ms | Network and hosting platform |
| 429, 502, 503, 504 | Do not occur | Possible, from the hosting platform |

The public API was not tested again for QA-009. The comparison uses the QA-006 results.

## Limitations

- A restart between two tests makes no test fail. The summary mentions it.
- If a test fails during an outage, a defect in the same test cannot be seen. The run is red and must be repeated.
- If a run is stopped by force (not with Ctrl+C), its server keeps running. For Docker, `docker compose ls` shows it as `booker-...`.
- The Docker image uses `node:24` from the application's Dockerfile. That tag gets updates, so only the application is fixed, not the base image.
