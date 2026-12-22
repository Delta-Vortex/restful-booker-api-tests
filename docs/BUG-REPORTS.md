# Bug Reports - Restful Booker API (QA-006, QA-009)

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

## Observations (not counted as defects)

- A rejected login is answered with HTTP 200 and `{"reason":"Bad credentials"}`. No token is returned, so API-003 is met, but 401 would be clearer for clients.
- `PUT` and `PATCH` accept a negative price and checkout before checkin. API-012 only covers creation. The fixes for BUG-003 and BUG-004 should include updates.
- `DELETE` answers 201 `Created`. This is documented, but unusual for a deletion.
