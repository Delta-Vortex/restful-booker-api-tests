# Performance results in CI (QA-012)

Written by `npm run test:performance` in [this GitHub Actions run](https://github.com/Delta-Vortex/restful-booker-api-tests/actions/runs/52023251607) on 2026-12-27, commit `0d68a45`. Explanation and conclusions: [PERFORMANCE.md](PERFORMANCE.md).

4 x Intel(R) Xeon(R) 6975P-C, 15 GB, linux 7.0.0-1021-aws, Node.js v22.24.0

## Requirements

Limits: search p95 500 ms, booking p95 250 ms, failures below 1%, throughput at least 95%, no wrong data.

| Bookings | Run | Requests | Search p95 | Slowest type p95 | Booking p95 | Failed | Throughput | Wrong data | API busy | Generator delay p95 | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1000 | 1 | 9000 | 1.6 ms | 1.7 ms | 1.6 ms | 0% | 100% | 0 | 1% | 0.8 ms | met |
| 1000 | 2 | 9000 | 1.7 ms | 1.8 ms | 1.6 ms | 0% | 100% | 0 | 2% | 0.8 ms | met |
| 1000 | 3 | 9000 | 1.7 ms | 1.9 ms | 1.7 ms | 0% | 100% | 0 | 2% | 0.8 ms | met |
| 10000 | 1 | 9000 | 2.7 ms | 3.1 ms | 1.7 ms | 0% | 100% | 0 | 3% | 0.9 ms | met |
| 10000 | 2 | 9000 | 2.8 ms | 3.3 ms | 1.7 ms | 0% | 100% | 0 | 3% | 0.9 ms | met |
| 10000 | 3 | 9000 | 2.8 ms | 3.3 ms | 1.7 ms | 0% | 100% | 0 | 3% | 0.9 ms | met |

## Rising load, 1000 bookings, run 1

Degradation (p95 stays above twice the first step) starts at: 1200 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 1.9 ms | 1.9 ms | 0.8 ms | 0% | 100% | 0 | 2% | 1% | met |
| 60 | 1.6 ms | 1.5 ms | 0.7 ms | 0% | 100% | 0 | 3% | 2% | met |
| 120 | 1.7 ms | 1.6 ms | 0.7 ms | 0% | 100% | 0 | 5% | 3% | met |
| 240 | 1.7 ms | 1.7 ms | 0.6 ms | 0% | 100% | 0 | 9% | 4% | met |
| 360 | 1.7 ms | 1.7 ms | 0.6 ms | 0% | 99.99% | 0 | 13% | 5% | met |
| 480 | 1.9 ms | 1.7 ms | 0.7 ms | 0% | 99.98% | 0 | 17% | 6% | met |
| 600 | 1.8 ms | 1.8 ms | 0.7 ms | 0% | 100% | 0 | 20% | 6% | met |
| 720 | 2.0 ms | 1.9 ms | 0.7 ms | 0% | 99.99% | 0 | 23% | 7% | met |
| 840 | 2.3 ms | 2.1 ms | 0.9 ms | 0% | 100% | 0 | 27% | 8% | met |
| 960 | 2.7 ms | 2.7 ms | 1.0 ms | 0% | 100% | 0 | 31% | 9% | met |
| 1080 | 3.7 ms | 3.3 ms | 1.1 ms | 0% | 99.99% | 0 | 33% | 10% | met |
| 1200 | 4.8 ms | 4.8 ms | 1.4 ms | 0% | 100% | 0 | 38% | 11% | met |
| 1440 | 4.9 ms | 4.6 ms | 1.5 ms | 0% | 100% | 0 | 43% | 13% | met |
| 1680 | 5.4 ms | 5.4 ms | 1.8 ms | 0% | 99.98% | 0 | 49% | 13% | met |
| 1920 | 5.8 ms | 5.8 ms | 1.9 ms | 0% | 100% | 0 | 55% | 15% | met |
| 2400 | 6.9 ms | 6.8 ms | 2.4 ms | 0% | 99.99% | 0 | 65% | 18% | met |

## Rising load, 1000 bookings, run 2

Degradation (p95 stays above twice the first step) starts at: 1200 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 1.8 ms | 2.0 ms | 0.8 ms | 0% | 100% | 0 | 2% | 1% | met |
| 60 | 1.6 ms | 1.6 ms | 0.7 ms | 0% | 100% | 0 | 3% | 2% | met |
| 120 | 1.7 ms | 1.6 ms | 0.7 ms | 0% | 100% | 0 | 5% | 3% | met |
| 240 | 1.8 ms | 1.7 ms | 0.6 ms | 0% | 99.98% | 0 | 9% | 4% | met |
| 360 | 1.7 ms | 1.6 ms | 0.6 ms | 0% | 100% | 0 | 13% | 5% | met |
| 480 | 1.7 ms | 1.7 ms | 0.6 ms | 0% | 100% | 0 | 16% | 6% | met |
| 600 | 1.8 ms | 1.7 ms | 0.6 ms | 0% | 99.91% | 0 | 19% | 6% | met |
| 720 | 2.0 ms | 2.0 ms | 0.7 ms | 0% | 100% | 0 | 23% | 7% | met |
| 840 | 2.2 ms | 2.1 ms | 0.8 ms | 0% | 99.98% | 0 | 27% | 8% | met |
| 960 | 2.8 ms | 2.8 ms | 0.9 ms | 0% | 100% | 0 | 30% | 9% | met |
| 1080 | 3.4 ms | 3.4 ms | 1.1 ms | 0% | 99.99% | 0 | 34% | 10% | met |
| 1200 | 4.6 ms | 4.5 ms | 1.4 ms | 0% | 100% | 0 | 39% | 10% | met |
| 1440 | 5.0 ms | 5.0 ms | 1.6 ms | 0% | 100% | 0 | 44% | 12% | met |
| 1680 | 5.6 ms | 5.4 ms | 1.8 ms | 0% | 100% | 0 | 50% | 13% | met |
| 1920 | 5.8 ms | 5.9 ms | 1.9 ms | 0% | 99.98% | 0 | 55% | 14% | met |
| 2400 | 7.3 ms | 7.4 ms | 2.5 ms | 0% | 99.97% | 0 | 64% | 18% | met |

## Rising load, 1000 bookings, run 3

Degradation (p95 stays above twice the first step) starts at: 1200 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 2.0 ms | 2.0 ms | 0.9 ms | 0% | 100% | 0 | 2% | 1% | met |
| 60 | 1.7 ms | 1.7 ms | 0.8 ms | 0% | 100% | 0 | 3% | 2% | met |
| 120 | 1.6 ms | 1.5 ms | 0.7 ms | 0% | 100% | 0 | 5% | 3% | met |
| 240 | 1.7 ms | 1.7 ms | 0.6 ms | 0% | 100% | 0 | 10% | 4% | met |
| 360 | 1.7 ms | 1.7 ms | 0.6 ms | 0% | 100% | 0 | 13% | 5% | met |
| 480 | 1.7 ms | 1.6 ms | 0.6 ms | 0% | 100% | 0 | 16% | 6% | met |
| 600 | 1.9 ms | 1.8 ms | 0.6 ms | 0% | 100% | 0 | 19% | 7% | met |
| 720 | 2.1 ms | 2.0 ms | 0.8 ms | 0% | 100% | 0 | 23% | 8% | met |
| 840 | 2.4 ms | 2.3 ms | 0.9 ms | 0% | 100% | 0 | 28% | 8% | met |
| 960 | 3.1 ms | 3.1 ms | 1.1 ms | 0% | 99.98% | 0 | 31% | 9% | met |
| 1080 | 3.6 ms | 3.4 ms | 1.2 ms | 0% | 100% | 0 | 35% | 10% | met |
| 1200 | 4.6 ms | 4.4 ms | 1.4 ms | 0% | 100% | 0 | 37% | 11% | met |
| 1440 | 5.1 ms | 5.0 ms | 1.6 ms | 0% | 99.99% | 0 | 45% | 12% | met |
| 1680 | 5.5 ms | 5.4 ms | 1.8 ms | 0% | 100% | 0 | 50% | 14% | met |
| 1920 | 6.2 ms | 6.0 ms | 2.0 ms | 0% | 100% | 0 | 54% | 15% | met |
| 2400 | 7.6 ms | 7.6 ms | 2.6 ms | 0% | 99.98% | 0 | 66% | 18% | met |

## Rising load, 10000 bookings, run 1

Degradation (p95 stays above twice the first step) starts at: 600 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 3.0 ms | 1.8 ms | 2.1 ms | 0% | 100% | 0 | 3% | 1% | met |
| 60 | 2.8 ms | 1.8 ms | 2.1 ms | 0% | 100% | 0 | 6% | 2% | met |
| 120 | 2.7 ms | 1.9 ms | 2.0 ms | 0% | 100% | 0 | 10% | 3% | met |
| 240 | 3.1 ms | 2.1 ms | 2.0 ms | 0% | 100% | 0 | 19% | 5% | met |
| 360 | 3.7 ms | 2.8 ms | 2.3 ms | 0% | 99.99% | 0 | 29% | 7% | met |
| 480 | 3.9 ms | 2.8 ms | 2.4 ms | 0% | 99.98% | 0 | 38% | 7% | met |
| 600 | 5.1 ms | 4.4 ms | 3.1 ms | 0% | 100% | 0 | 49% | 7% | met |
| 720 | 6.8 ms | 6.1 ms | 3.7 ms | 0% | 99.98% | 0 | 56% | 9% | met |
| 840 | 8.1 ms | 7.3 ms | 4.2 ms | 0% | 100% | 0 | 63% | 11% | met |
| 960 | 9.9 ms | 9.0 ms | 4.9 ms | 0% | 99.98% | 0 | 72% | 13% | met |
| 1080 | 15.9 ms | 15.9 ms | 7.6 ms | 0% | 99.97% | 0 | 80% | 14% | met |
| 1200 | 22.1 ms | 21.5 ms | 10.3 ms | 0% | 100% | 0 | 88% | 15% | met |
| 1440 | 7263.3 ms | 6907.4 ms | 101.1 ms | 4.316%, 1243 x timeout | 93.38% | 0 | 100% | 22% | **not met** |

## Rising load, 10000 bookings, run 2

Degradation (p95 stays above twice the first step) starts at: 600 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 2.9 ms | 1.9 ms | 2.2 ms | 0% | 100% | 0 | 3% | 1% | met |
| 60 | 2.7 ms | 1.8 ms | 2.1 ms | 0% | 100% | 0 | 6% | 2% | met |
| 120 | 2.7 ms | 1.8 ms | 2.0 ms | 0% | 100% | 0 | 10% | 3% | met |
| 240 | 3.0 ms | 2.4 ms | 2.0 ms | 0% | 99.98% | 0 | 19% | 5% | met |
| 360 | 3.3 ms | 2.5 ms | 2.2 ms | 0% | 100% | 0 | 29% | 7% | met |
| 480 | 4.0 ms | 3.2 ms | 2.5 ms | 0% | 100% | 0 | 38% | 6% | met |
| 600 | 5.0 ms | 4.1 ms | 2.9 ms | 0% | 99.95% | 0 | 47% | 8% | met |
| 720 | 6.0 ms | 5.4 ms | 3.3 ms | 0% | 99.97% | 0 | 54% | 9% | met |
| 840 | 7.5 ms | 6.6 ms | 3.9 ms | 0% | 99.92% | 0 | 62% | 11% | met |
| 960 | 10.8 ms | 9.8 ms | 5.2 ms | 0% | 99.99% | 0 | 70% | 13% | met |
| 1080 | 14.1 ms | 13.0 ms | 6.8 ms | 0% | 99.99% | 0 | 79% | 14% | met |
| 1200 | 20.2 ms | 19.6 ms | 9.9 ms | 0% | 99.9% | 0 | 88% | 15% | met |
| 1440 | 3981.8 ms | 4154.4 ms | 94.3 ms | 3.358%, 967 x timeout | 93.69% | 0 | 100% | 21% | **not met** |

## Rising load, 10000 bookings, run 3

Degradation (p95 stays above twice the first step) starts at: 600 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 3.4 ms | 1.9 ms | 2.5 ms | 0% | 100% | 0 | 3% | 1% | met |
| 60 | 3.0 ms | 2.0 ms | 2.4 ms | 0% | 100% | 0 | 6% | 2% | met |
| 120 | 3.0 ms | 1.9 ms | 2.3 ms | 0% | 100% | 0 | 11% | 3% | met |
| 240 | 3.5 ms | 2.6 ms | 2.3 ms | 0% | 99.98% | 0 | 21% | 5% | met |
| 360 | 3.8 ms | 3.0 ms | 2.4 ms | 0% | 100% | 0 | 30% | 7% | met |
| 480 | 4.0 ms | 3.1 ms | 2.5 ms | 0% | 100% | 0 | 39% | 7% | met |
| 600 | 5.4 ms | 4.5 ms | 3.1 ms | 0% | 99.99% | 0 | 48% | 8% | met |
| 720 | 6.8 ms | 6.2 ms | 3.7 ms | 0% | 99.98% | 0 | 58% | 9% | met |
| 840 | 8.3 ms | 7.8 ms | 4.3 ms | 0.018%, 3 x ECONNRESET | 99.98% | 0 | 65% | 11% | met |
| 960 | 11.8 ms | 10.7 ms | 5.7 ms | 0% | 99.97% | 0 | 73% | 13% | met |
| 1080 | 16.8 ms | 16.1 ms | 8.1 ms | 0% | 99.99% | 0 | 83% | 14% | met |
| 1200 | 23.3 ms | 22.8 ms | 11.3 ms | 0% | 99.95% | 0 | 90% | 15% | met |
| 1440 | 10000.2 ms | 10000.1 ms | 89.6 ms | 6.552%, 1887 x timeout | 88.59% | 0 | 100% | 23% | **not met** |

## Simultaneous requests, 1000 bookings

| Kind | At once | p50 | p95 | max | Failed | Wrong data |
| --- | --- | --- | --- | --- | --- | --- |
| search | 10 | 5.0 ms | 7.8 ms | 8.7 ms | 0 | 0 |
| search | 50 | 12.6 ms | 21.1 ms | 28.8 ms | 0 | 0 |
| search | 100 | 19.9 ms | 38.8 ms | 47.1 ms | 0 | 0 |
| booking | 10 | 4.2 ms | 6.1 ms | 7.4 ms | 0 | 0 |
| booking | 50 | 10.7 ms | 19.0 ms | 25.4 ms | 0 | 0 |
| booking | 100 | 17.3 ms | 25.7 ms | 33.1 ms | 0 | 0 |

## Simultaneous requests, 10000 bookings

| Kind | At once | p50 | p95 | max | Failed | Wrong data |
| --- | --- | --- | --- | --- | --- | --- |
| search | 10 | 9.1 ms | 16.2 ms | 20.4 ms | 0 | 0 |
| search | 50 | 31.0 ms | 53.6 ms | 63.8 ms | 0 | 0 |
| search | 100 | 53.5 ms | 95.0 ms | 111.3 ms | 0 | 0 |
| booking | 10 | 4.5 ms | 8.4 ms | 11.8 ms | 0 | 0 |
| booking | 50 | 13.1 ms | 23.2 ms | 27.8 ms | 0 | 0 |
| booking | 100 | 20.8 ms | 35.1 ms | 41.9 ms | 0 | 0 |

## Known defects of the date filters, without and with load

| Load | Requests | BUG-006 | BUG-007 | Other failures | Other wrong data |
| --- | --- | --- | --- | --- | --- |
| 5 requests/s | 300 | 150 | 150 | 0 | 0 |
| 45 requests/s | 2700 | 450 | 450 | 0 | 0 |

## Load generator without the API

| Requests/s | Search p95 | Booking p95 | Throughput | Generator busy |
| --- | --- | --- | --- | --- |
| 30 | 1.4 ms | 1.2 ms | 100% | 1% |
| 240 | 1.3 ms | 1.2 ms | 99.97% | 5% |
| 480 | 1.4 ms | 1.4 ms | 100% | 6% |
| 960 | 1.4 ms | 1.4 ms | 100% | 7% |
| 1440 | 1.4 ms | 1.3 ms | 100% | 7% |
| 1920 | 1.4 ms | 1.4 ms | 99.99% | 9% |
| 2400 | 1.5 ms | 1.4 ms | 99.99% | 10% |

## Single requests

| Bookings | Type | p50 | p95 |
| --- | --- | --- | --- |
| 1000 | booking | 0.9 ms | 2.0 ms |
| 1000 | name | 0.7 ms | 1.8 ms |
| 1000 | lastname | 1.3 ms | 2.1 ms |
| 1000 | checkin | 1.2 ms | 2.2 ms |
| 1000 | all | 0.9 ms | 1.9 ms |
| 10000 | booking | 1.3 ms | 2.4 ms |
| 10000 | name | 1.1 ms | 2.3 ms |
| 10000 | lastname | 0.9 ms | 2.1 ms |
| 10000 | checkin | 2.7 ms | 4.0 ms |
| 10000 | all | 1.9 ms | 3.4 ms |
| 50000 | booking | 1.6 ms | 2.8 ms |
| 50000 | name | 2.1 ms | 3.5 ms |
| 50000 | lastname | 1.9 ms | 3.0 ms |
| 50000 | checkin | 9.6 ms | 13.9 ms |
| 50000 | all | 5.9 ms | 9.5 ms |

## CPU time of the API, 10,000 bookings

| Function | Share |
| --- | --- |
| `gtHelper in lokijs/src/lokijs.js` | 11.5% |
| `dotSubScan in lokijs/src/lokijs.js` | 9.8% |
| `Resultset.find in lokijs/src/lokijs.js` | 8.4% |
| `stringify in express/lib/response.js` | 6.5% |
| `(program)` | 5.3% |
| `Collection.find in lokijs/src/lokijs.js` | 4.5% |
| `Resultset.findAnd in lokijs/src/lokijs.js` | 4.5% |
| `(garbage collector)` | 4.1% |
| `writev` | 2.9% |
| `(anonymous) in restful-booker/helpers/parser.js` | 2.5% |
| `update` | 1.1% |
| `handle in router/index.js` | 1.1% |
| `$eq in lokijs/src/lokijs.js` | 1% |
| `logger in morgan/index.js` | 1% |
| `next in router/index.js` | 0.9% |
