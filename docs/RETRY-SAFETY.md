# Booking integrity when the network fails (QA-010)

## Conclusion

- **Do not enable automatic retries of `POST /booking`.** A repeated creation makes a duplicate, and the API gives the client no way to prevent it.
- **All three reported incidents were reproduced** in the local environment. The original logs are missing, so this shows causes that produce the symptoms, not that they were the cause in production.
- **A duplicate does not need a second click.** Chrome repeats an interrupted `POST` by itself. One submission created two or three bookings.
- **A booking can be saved with an error even without a network failure.** The API checks the `Accept` header only after saving (BUG-010).
- **A repeated request can hit the booking of another guest,** because IDs are used again after a restart (BUG-014).
- **An interrupted request is processed completely or not at all.** No booking was half saved.

**Release recommendation:** do not release a retry function for creations, updates or deletions until BUG-010, BUG-011, BUG-012 and BUG-014 are fixed. BUG-015 should be fixed at the same time, because it also changes bookings of other guests. The [recommendation of QA-006](TEST-RESULTS.md) not to release the API stays valid, because its defects are still open.

## The reported incidents

| Report | Reproduced | Possible causes |
|---|---|---|
| Duplicate bookings after resubmission | Yes | The answer is lost after the booking was saved, and the customer or the browser sends it again (BUG-011) |
| Booking created although the customer got an error | Yes | 1. The answer is lost, or a gateway answers 504. 2. The API saves the booking and answers 418 (BUG-010) |
| Uncertain state after an interrupted update | Yes | The client gets the same error whether the update was saved or not. An update can also be saved with an error (BUG-010), or arrive late and overwrite a newer one (BUG-012) |

**Why it may not have been reproduced before:** without a network failure, the duplicates do not occur. BUG-010 is not visible with curl or Postman, because they send `Accept: */*`, which the API supports.

BUG-010 happens every time, not from time to time. It fits the reports only if some clients or some pages send a different `Accept` header. Please check what the production frontend sends.

## Behaviour when a request fails

The connection was closed at an exact point, before or after the application processed the request. The client sees the same error in both cases.

| Request | Failure before processing | Failure after processing | Repeating the same request |
|---|---|---|---|
| `POST /booking` | Nothing saved | **Booking saved** | **Not safe:** creates a duplicate |
| `PUT /booking/{id}` | Unchanged | Change saved | Same result, but can overwrite a newer update |
| `PATCH /booking/{id}` | Unchanged | Change saved | Same result, but can overwrite a newer update |
| `DELETE /booking/{id}` | Booking still exists | Booking deleted | Booking stays deleted, but the client gets 405 (BUG-013) |

| Other situation | Result |
|---|---|
| Client disconnects after sending the whole request | Booking saved |
| Client disconnects in the middle of the request | Nothing saved |
| Gateway answers 504 after the booking was saved | Booking saved |
| Server crashes after saving, before answering | Booking lost, because data is only in memory. Here a retry is necessary |
| 10 identical bookings at the same time | 10 bookings with different IDs. This is the required behaviour (API-004) |
| 24 bookings at the same time, two of three interrupted | Every booking is correct or absent. None is mixed or damaged |

## Automatic repetition by the browser

Chrome keeps connections open and uses them again. If such a connection closes without an answer, Chrome sends the request again on another one, also a `POST`. JavaScript is not informed.

| Situation | The page sees | Bookings |
|---|---|---|
| First answer is lost, connection was used before | Success | 2 |
| All answers are lost, connections were used before | Error | 2 or 3 |
| Answer is lost on a new connection | Error | 1 |

Disabling the button after the first click does not prevent this. Only the server can. Tested with Chromium 159 and HTTP/1.1.

The repetition is possible, not guaranteed. In more than 3,000 attempts on a used connection, Chrome repeated the request every time. On a new connection it usually did not, but it did in 6 attempts. Which connection Chrome uses depends on its other requests at that moment.

## Risks of retry and recovery

| Mechanism | Risk | Test |
|---|---|---|
| Repeat after an error | Duplicate if the first request was processed | Interrupted: a creation without an answer ... |
| Look for the booking first, then repeat | **Not safe.** The first request can still be on its way and be saved after the lookup | Recovery: a lookup is not safe ... |
| Look for the booking by its data | An earlier identical booking looks like the new one, so a lost booking is not noticed | Recovery: an earlier identical booking ... |
| Look for the booking by its dates | The filter does not find a booking on its exact checkin date (BUG-006) and returns the wrong checkouts (BUG-007) | API-006 |
| Refuse bookings with identical data | Blocks real bookings, against API-004. It was tried in a copy of the application: 4 tests failed | API-004 |
| Repeat an update later | Overwrites a newer update. `If-Match` is ignored | Recovery: a delayed update ..., BUG-012 |
| Repeat a deletion or update after a restart | IDs start again at 1, so the request can hit the booking of another guest. An old token is refused, basic authentication is not | BUG-014 |
| Repeat after an error status | 418 and 500 do not mean that nothing was saved (BUG-010) | BUG-010 |

## Recommended actions

| Priority | Action | Fixes |
|---|---|---|
| 1 | Check the `Accept` header before saving, and support lists such as `application/json, text/plain, */*` | BUG-010 |
| 1 | Support an `Idempotency-Key` for `POST /booking`: the client creates one key for each submission, and the server returns the first result for a repeated key. Save the key together with the booking, and handle two requests with the same key at the same time | BUG-011 |
| 1 | Never use an ID again, also after a restart | BUG-014 |
| 1 | Accept only the documented fields in `PUT` and `PATCH`. Never take `bookingid` or `$loki` from a request | BUG-015 |
| 2 | Support `If-Match` for `PUT`, `PATCH` and `DELETE`, and answer 412 if the booking has changed. This needs strong ETags. The API sends weak ones now | BUG-012 |
| 2 | Log a request ID, method, status and duration, also at the gateway, so that the next incident can be investigated | Missing logs |
| 3 | Answer 404 for bookings that do not exist | BUG-013 |

### Proposed contract for repeated creations

There is no requirement for this yet. The BUG-011 tests check this proposal. If the team decides differently, adapt them.

| Request with `Idempotency-Key` | Answer | Bookings |
|---|---|---|
| New key | 200 with the new booking | 1 new |
| Same key, same data | 200 with the ID and the data of the original booking | None new |
| Same key, first request still in progress | 409, or wait and return the original booking | None new |
| Same key, other data | 422 | None new |
| Other key, same data | 200 with a new booking (API-004) | 1 new |

Still to decide: how long a key is valid.

### Proposed retry policy

No policy is approved. This is a proposal for the decision:

| Request | Now | After the fixes |
|---|---|---|
| `GET` | Automatic retry is safe | Same |
| `POST /booking` | **No automatic retry.** Tell the customer that the status is unknown, and let support check | Automatic retry with the same key |
| `PUT`, `PATCH` | No automatic retry. Read the booking first, then decide | Automatic retry with `If-Match` |
| `DELETE` | No automatic retry. Read the booking: 404 means that it is deleted | Automatic retry with `If-Match`. 404 counts as success |

**Until the fix:** put a unique reference into `additionalneeds` for every submission. Support can then see which submission was saved. This helps to find duplicates, but does not prevent them, and guests can see the text.

## Method

Application: `mwinteringham/restful-booker`, commit `619d031`, not changed. Only local servers were used, no request went to the public API. The fault proxy now refuses every server that is not local.

A proxy between client and server causes each failure at an exact request. No test depends on a random failure or a fixed wait.

The tests were checked too:

| Check | Result |
|---|---|
| New green tests repeated 15 times | All passed |
| Known-defect tests repeated 10 times | The same failures every time |
| Copy of the application with BUG-010 to BUG-015 repaired | All integrity tests passed, so the defect tests recognise a fix |
| Incomplete fix: repeated creation returns no ID or a wrong ID | 2 tests failed as they should |
| Incomplete fix: a key is accepted for other data | 1 test failed as it should |
| Incomplete fix: an old version is ignored, but answered with success instead of 412 | 3 tests failed as they should |
| Incomplete fix: every `If-Match` is refused | 1 test failed as it should |
| Copy that refuses identical bookings | 4 tests failed as they should |

## Limitations

- Production frontend, gateway, logs and retry settings are unavailable. The share of each cause in production is unknown.
- The page in the browser tests is a minimal replacement for the frontend. Firefox, Safari, mobile apps and HTTP/2 were not tested.
- The application keeps its data in memory and processes one request at a time. A version with a database can have more failure points, for example a saved booking with a failed commit message.
- Proxies and load balancers can repeat requests as well. This was not tested.
- Payments and confirmation emails are not part of this API. A duplicate booking could also mean a duplicate payment.
