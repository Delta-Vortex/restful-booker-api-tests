# Bug Reports - Restful Booker API (QA-006, QA-009, QA-010, QA-012)

| Bug ID | Title | Severity | Requirement |
|---|---|---|---|
| BUG-001 | Bookings with empty names are accepted | High | API-012 |
| BUG-002 | Missing required fields cause HTTP 500 instead of a client error | Medium | API-012 |
| BUG-003 | Bookings with a negative total price are accepted | High | API-012 |
| BUG-004 | Bookings with checkout before checkin are accepted | High | API-012 |
| BUG-005 | Partial update of one booking date destroys the other date | Critical | API-008 |
| BUG-006 | Checkin filter excludes bookings on the exact date | Medium | API-006 |
| BUG-007 | Checkout filter returns earlier instead of later checkouts | High | API-006 |
| BUG-008 | Decimals of the total price are cut off | High | API-005 |
| BUG-009 | Booking dates are one day early on servers west of UTC | Medium | API-005 |
| BUG-010 | Bookings are saved although the API answers with an error | High | QA-010 |
| BUG-011 | An interrupted creation cannot be repeated without a duplicate | High | QA-010 |
| BUG-012 | A repeated update overwrites a newer one, `If-Match` is ignored | Medium | QA-010 |
| BUG-013 | Changing a booking that no longer exists is answered with 405 | Low | QA-010 |
| BUG-014 | A request with an old ID changes the booking of another guest after a restart | High | QA-010 |
| BUG-015 | An update can change the ID of a booking and damage other bookings | High | QA-010 |
| BUG-016 | Every search reads all bookings, so the API reaches its limit earlier as the data grows | Medium | QA-012 |

**Environment (BUG-001 to BUG-008):** https://restful-booker.herokuapp.com, tested on 2026-12-21 with Playwright 1.66.1 on Windows 11 and on GitHub Actions (ubuntu-latest)

**Status:** all open. **Reproducibility:** always, in two local runs and in [CI run #1](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/50894725936). See [TEST-RESULTS.md](TEST-RESULTS.md). BUG-001 to BUG-008 also occur in the local application, commit `619d031` (2026-12-22).

The steps use this valid booking:

```json
{"firstname":"Ann","lastname":"Lee","totalprice":250,"depositpaid":true,"bookingdates":{"checkin":"2031-03-10","checkout":"2031-03-15"}}
```

All requests use `Content-Type: application/json` and `Accept: application/json`.

## BUG-001 - Bookings with empty names are accepted

**Severity:** High | **Requirement:** API-012

**Steps to reproduce**

1. Send `POST /booking` with a valid booking, but with `"firstname": ""`.
2. Send `GET /booking/{id}` with the returned ID.
3. Repeat with `"lastname": ""` and with `"firstname": "   "`.

**Expected:** A 4xx status, and no record is created.

**Actual:** HTTP 200 and a booking ID. The booking is stored with an empty name. A name of only spaces is stored as an empty name.

**Impact:** Bookings exist that cannot be linked to a guest.

**Tests:** API-012 with empty first name, empty last name, first name of only spaces

## BUG-002 - Missing required fields cause HTTP 500 instead of a client error

**Severity:** Medium | **Requirement:** API-012

**Steps to reproduce**

1. Send `POST /booking` with a valid booking, but leave out `lastname`.
2. Repeat for `firstname`, `totalprice`, `depositpaid`, `bookingdates`, `bookingdates.checkin` and `bookingdates.checkout`.

**Expected:** A 4xx status, and no record is created.

**Actual:** HTTP 500 `Internal Server Error` for all seven fields. No record is created. `PUT` answers the same mistake correctly with 400.

**Impact:** Clients cannot tell their own mistake from a server failure, and monitoring reports false server errors.

**Tests:** API-012 with missing `<field>` (7 tests)

## BUG-003 - Bookings with a negative total price are accepted

**Severity:** High | **Requirement:** API-012

**Steps to reproduce**

1. Send `POST /booking` with a valid booking, but with `"totalprice": -1`.
2. Send `GET /booking/{id}` with the returned ID.

**Expected:** A 4xx status, and no record is created.

**Actual:** HTTP 200. The booking is stored with `"totalprice": -1`.

**Impact:** Wrong amounts in payments and reports.

**Tests:** API-012 with negative price

## BUG-004 - Bookings with checkout before checkin are accepted

**Severity:** High | **Requirement:** API-012

**Steps to reproduce**

1. Send `POST /booking` with a valid booking, but with checkin `2031-03-15` and checkout `2031-03-10`.
2. Send `GET /booking/{id}` with the returned ID.

**Expected:** A 4xx status, and no record is created.

**Actual:** HTTP 200. The booking is stored with the reversed dates.

**Impact:** Impossible stays in the system.

**Tests:** API-012 with checkout before checkin

## BUG-005 - Partial update of one booking date destroys the other date

**Severity:** Critical | **Requirement:** API-008

**Steps to reproduce**

1. Create a booking with checkin `2031-03-10` and checkout `2031-03-15`.
2. Send an authenticated `PATCH /booking/{id}` with `{"bookingdates":{"checkin":"2031-03-12"}}`.
3. Send `GET /booking/{id}`.

**Expected:** Checkin is `2031-03-12` and checkout is still `2031-03-15`.

**Actual:** HTTP 200, but checkout is now `0NaN-aN-aN`. The original date is lost. Changing only checkout destroys checkin in the same way.

**Impact:** A successful response hides the loss of stored data. Workaround: always send both dates.

**Tests:** API-008 partial update of only checkin, only checkout

## BUG-006 - Checkin filter excludes bookings on the exact date

**Severity:** Medium | **Requirement:** API-006

**Steps to reproduce**

1. Create a booking with checkin `2031-03-20` and a unique last name.
2. Send `GET /booking?lastname={name}&checkin=2031-03-20`.

**Expected:** The booking is returned. The documentation says "greater than or equal to".

**Actual:** HTTP 200 with an empty list. The booking is returned only when an earlier date is used.

**Impact:** A search for arrivals on a date misses the arrivals of that date.

**Tests:** API-006 checkin filter includes the exact date

## BUG-007 - Checkout filter returns earlier instead of later checkouts

**Severity:** High | **Requirement:** API-006

**Steps to reproduce**

1. Create two bookings with the same unique last name, one with checkout `2031-03-15` and one with `2031-03-25`.
2. Send `GET /booking?lastname={name}&checkout=2031-03-20`.

**Expected:** Only the booking with checkout `2031-03-25`. The documentation says "greater than or equal to".

**Actual:** Only the booking with checkout `2031-03-15`.

**Impact:** The filter returns the wrong bookings and hides the right ones. If the behaviour is intended, the documentation is wrong.

**Note (QA-012):** bookings with checkout on exactly the searched date are returned too. They are the only correct ones in the answer.

**Tests:** API-006 checkout filter returns later checkouts and excludes earlier ones

## BUG-008 - Decimals of the total price are cut off

**Severity:** High | **Requirement:** API-005

**Steps to reproduce**

1. Send `POST /booking` with a valid booking, but with `"totalprice": 99.95`.
2. Send `GET /booking/{id}` with the returned ID.

**Expected:** `"totalprice": 99.95`, or a 4xx status if only whole amounts are allowed. The documentation says `Number`, without a restriction.

**Actual:** HTTP 200 and `"totalprice": 99`.

**Impact:** Prices change without an error.

**Tests:** API-005 a decimal price is retrieved unchanged

## BUG-009 - Booking dates are one day early on servers west of UTC

**Severity:** Medium | **Requirement:** API-005 | **Environment:** local application, commit `619d031`, Node.js 22, 2026-12-22

**Steps to reproduce**

1. Start the application with the environment variable `TZ=America/New_York`.
2. Send `POST /booking` with the valid booking (checkin `2031-03-10`, checkout `2031-03-15`).

**Expected:** The response contains the submitted dates.

**Actual:** Checkin `2031-03-09` and checkout `2031-03-14`.

**Cause:** `helpers/parser.js` reads the date as midnight UTC and formats it in the time zone of the server.

**Impact:** Guests get the wrong arrival and departure dates. Does not occur on a server that runs in UTC, so severity depends on where the application is hosted.

**Tests:** none. The test environment always runs in UTC to keep the other results stable.

## BUG-010 - Bookings are saved although the API answers with an error

**Severity:** High | **Requirement:** QA-010 | **Environment:** local application, commit `619d031`, Node.js 22, 2026-12-22 | **Reproducibility:** always, without a network failure

**Steps to reproduce**

1. Send `POST /booking` with the valid booking and the header `Accept: application/json, text/plain, */*`. This is the default of the HTTP library axios.
2. Send `GET /booking?lastname=Lee` with `Accept: application/json`.
3. Repeat with an authenticated `PUT` and `PATCH` that change the price.

**Expected:** Success, because the header accepts JSON. If the API refuses the header, nothing is saved.

**Actual:** `POST` and `PUT` answer 418 `I'm a Teapot`, `PATCH` answers 500. The booking is created or changed in all three cases.

The same happens to `POST` with the `Accept` header of a browser form, with `application/json;charset=utf-8`, and without the header. Only four exact values work: `application/json`, `application/xml`, `application/x-www-form-urlencoded` and `*/*`.

**Cause:** `routes/index.js` saves first. `helpers/parser.js` then compares the header with four fixed values and returns nothing for any other.

**Impact:** The customer sees an error for a booking that exists. If the customer tries again, there are two. `GET /booking/{id}` also answers 418 for these headers, so such a client cannot read the booking either.

**Tests:** BUG-010 (3 tests)

## BUG-011 - An interrupted creation cannot be repeated without a duplicate

**Severity:** High | **Requirement:** QA-010 | **Type:** missing function | **Environment:** as BUG-010 | **Reproducibility:** always

**Steps to reproduce**

1. Send `POST /booking` with the valid booking and the header `Idempotency-Key: 1`. Close the connection after the application has processed the request, before the answer arrives.
2. Send exactly the same request again.
3. Send `GET /booking?lastname=Lee`.

**Expected:** One booking, and the second answer contains the ID and the data of the original booking. The client has no way to know whether the first request was processed, so the API must recognise the repetition. The complete proposed contract is in [RETRY-SAFETY.md](RETRY-SAFETY.md).

**Actual:** Two bookings, and the second answer contains the ID of the duplicate. The key is ignored, and there is no other way to mark a repetition. Two requests with the same key at the same time also create two bookings, and a key can be used again for other data.

**Impact:** Every lost answer can become a duplicate booking. Chrome repeats such requests without any action by the user. See [RETRY-SAFETY.md](RETRY-SAFETY.md).

**Note:** Two separate submissions with the same data must still create two bookings (API-004). Comparing the data is therefore not a solution. The header name is a proposal.

**Tests:** BUG-011 (3 tests), Browser (3 tests)

## BUG-012 - A repeated update overwrites a newer one, If-Match is ignored

**Severity:** Medium | **Requirement:** QA-010 | **Environment:** as BUG-010 | **Reproducibility:** always

**Steps to reproduce**

1. Create a booking, send `GET /booking/{id}` and note the `ETag` header.
2. Send an authenticated `PUT` that changes the price to 400.
3. Send an authenticated `PUT` with the price 300 and the header `If-Match` with the noted value.

**Expected:** 412, and the price is still 400. The API sends an `ETag`, and `If-Match` is the standard way to protect a newer version.

**Actual:** HTTP 200, and the price is 300. `PATCH` is the same. `DELETE` answers 201 and removes the changed booking.

**Impact:** An update that arrives late or is repeated silently destroys a newer change.

**Tests:** BUG-012 (3 tests), Recovery: a delayed update overwrites a newer one

## BUG-013 - Changing a booking that no longer exists is answered with 405

**Severity:** Low | **Requirement:** QA-010 | **Environment:** as BUG-010 | **Reproducibility:** always

**Steps to reproduce**

1. Create a booking and delete it.
2. Send an authenticated `DELETE`, `PUT` or `PATCH` for the same ID.

**Expected:** 404 or 410. `GET` answers 404 for the same booking.

**Actual:** 405 `Method Not Allowed`, without the `Allow` header that belongs to this status.

**Impact:** A client that repeats an interrupted deletion cannot see that the booking is already gone.

**Tests:** BUG-013 (3 tests)

## BUG-014 - A request with an old ID changes the booking of another guest after a restart

**Severity:** High | **Requirement:** QA-010 | **Environment:** as BUG-010 | **Reproducibility:** always

**Steps to reproduce**

1. Create a booking for guest A and note the ID.
2. Restart the application.
3. Create a booking for guest B. It gets the same ID.
4. Send `DELETE /booking/{id}` for guest A with basic authentication, as a retry or an old browser tab would do.
5. Repeat with `PUT` and `PATCH`.

**Expected:** The booking of guest B is not affected. An ID is never used again for another booking.

**Actual:** `DELETE` answers 201 and removes the booking of guest B. `PUT` answers 200 and replaces it, `PATCH` answers 200 and changes it.

**Cause:** `models/booking.js` counts the IDs in memory, starting at 1 after every start.

**Impact:** A guest loses a booking, and the client gets a success message. Requests with a token from before the restart are refused with 403, because tokens are lost too. That is a side effect and not a protection: a client that logs in again has the same problem.

**Tests:** BUG-014 (3 tests)

## BUG-015 - An update can change the ID of a booking and damage other bookings

**Severity:** High | **Requirement:** QA-010 | **Environment:** as BUG-010 | **Reproducibility:** always

**Steps to reproduce**

1. Create booking A, then booking B.
2. Send an authenticated `PATCH` for booking A with `{"bookingid": <ID of B>}`, or a `PUT` with the complete data and this field.
3. Send `GET` for both IDs.

**Expected:** The field is ignored, or the request is refused with 400. Both bookings keep their IDs.

**Actual:** HTTP 405, but the ID is changed. Now two bookings have the ID of B.

| Update of a booking | Result |
|---|---|
| `bookingid` of a newer booking | The other guest finds the wrong booking. `GET`, `PUT`, `PATCH` and `DELETE` for that ID reach the changed booking |
| `bookingid` of an older booking | The changed booking can no longer be reached. It appears when the older one is deleted |
| `bookingid` that does not exist yet | The next new guest gets this ID, and finds the wrong booking |
| `bookingid: null` or a text | The booking stays in the list, but cannot be read, changed or deleted |
| `$loki` (internal ID of the database) of an older booking | **HTTP 200, and the older booking is overwritten permanently** |

**Cause:** `models/booking.js` copies every field of the request into the stored record, including `bookingid` and `$loki`. `POST` is not affected by `bookingid`, because it sets the ID itself.

**Impact:** Bookings of other guests are lost, hidden or changed. The error 405 suggests that nothing happened.

**Why not Critical:** the request needs a valid login and a field that is not part of the documented data. An update that sends back the unchanged ID is harmless.

**Tests:** BUG-015 (6 tests)

## BUG-016 - Every search reads all bookings, so the API reaches its limit earlier as the data grows

**Severity:** Medium | **Requirement:** QA-012 | **Type:** performance | **Environment:** local application, commit `619d031`, Node.js 22, Linux with 2 CPU cores, 2026-12-26 | **Reproducibility:** always

**Steps to reproduce**

1. Run `npm run test:performance -- --project=capacity --project=diagnosis`.
2. Compare the results with 1,000 and 10,000 bookings in `performance.md`.

**Expected:** The time of a search depends on the number of bookings found, not on the number stored. The highest load stays about the same when the data grows.

**Actual:** The required load of 30 requests per second is met with 10,000 bookings. But in ramp tests with steps of 20 seconds, the highest step that met the limits fell from 1,920 or more requests per second with 1,000 bookings to 840 to 1,200 with 10,000. In CI it fell from at least 2,400 to 1,200. A check-in search takes 1.3 ms with 1,000 bookings, 2.9 ms with 10,000 and 12.3 ms with 50,000.

**Cause:** `models/booking.js` creates the collection without an index, so LokiJS reads through the list for every search and every single booking. `GET /booking` also returns all bookings without pages, 189 KB with 10,000. Everything runs on one CPU core, so slow searches delay all other requests.

**Impact:** No user notices this at the required load. With more bookings or more traffic the API reaches its limit earlier, and then it fails suddenly: requests wait up to ten seconds and time out.

**Suggestion:** indexes on `bookingid`, `lastname` and `bookingdates.checkin`, and pages for the complete list. In a copy with these indexes the limit was at least 20 to 33% higher. Details: [PERFORMANCE.md](PERFORMANCE.md).

**Tests:** Capacity, Diagnosis (`npm run test:performance`). They measure and do not fail because of this defect, because the ticket sets no limit for it.

## Observations (not counted as defects)

- A rejected login is answered with HTTP 200 and `{"reason":"Bad credentials"}`. No token is returned, so API-003 is met, but 401 would be clearer for clients.
- `PUT` and `PATCH` accept a negative price and checkout before checkin. API-012 only covers creation. The fixes for BUG-003 and BUG-004 should include updates.
- `DELETE` answers 201 `Created`. This is documented, but unusual for a deletion.
- `PATCH` with `"bookingdates": null` answers HTTP 200 with an internal error message as the body (QA-010).
- An overloaded API accepts every request and lets it wait until it times out. Refusing early, e.g. with 503, would keep it usable (QA-012).
