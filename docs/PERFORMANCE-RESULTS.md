# Performance results (QA-012)

Written by `npm run test:performance` on 2026-12-26. Explanation and conclusions: [PERFORMANCE.md](PERFORMANCE.md).

2 x Intel(R) Xeon(R) Processor @ 2.30GHz, 8 GB, linux 6.18.44-fc-v5705, Node.js v22.24.0

## Requirements

Limits: search p95 500 ms, booking p95 250 ms, failures below 1%, throughput at least 95%, no wrong data.

| Bookings | Run | Requests | Search p95 | Slowest type p95 | Booking p95 | Failed | Throughput | Wrong data | API busy | Generator delay p95 | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1000 | 1 | 9000 | 2.2 ms | 2.5 ms | 2.1 ms | 0% | 100% | 0 | 3% | 0.6 ms | met |
| 1000 | 2 | 9000 | 2.0 ms | 2.3 ms | 2.0 ms | 0% | 100% | 0 | 3% | 0.6 ms | met |
| 1000 | 3 | 9000 | 2.1 ms | 2.3 ms | 2.0 ms | 0% | 100% | 0 | 3% | 0.5 ms | met |
| 10000 | 1 | 9000 | 4.6 ms | 5.3 ms | 2.5 ms | 0% | 100% | 0 | 6% | 0.6 ms | met |
| 10000 | 2 | 9000 | 4.4 ms | 5.1 ms | 2.5 ms | 0% | 100% | 0 | 6% | 0.6 ms | met |
| 10000 | 3 | 9000 | 4.5 ms | 5.2 ms | 2.6 ms | 0% | 100% | 0 | 6% | 0.6 ms | met |

## Rising load, 1000 bookings, run 1

Degradation (p95 stays above twice the first step) starts at: 720 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 2.8 ms | 2.9 ms | 1.6 ms | 0% | 100% | 0 | 4% | 2% | met |
| 60 | 2.6 ms | 2.7 ms | 1.4 ms | 0% | 100% | 0 | 7% | 4% | met |
| 120 | 2.2 ms | 2.3 ms | 1.2 ms | 0% | 100% | 0 | 10% | 5% | met |
| 240 | 2.4 ms | 2.2 ms | 1.0 ms | 0% | 100% | 0 | 16% | 6% | met |
| 360 | 4.5 ms | 4.3 ms | 1.4 ms | 0% | 100% | 0 | 23% | 7% | met |
| 480 | 4.0 ms | 3.8 ms | 1.5 ms | 0% | 99.98% | 0 | 27% | 8% | met |
| 600 | 5.0 ms | 4.6 ms | 1.9 ms | 0% | 99.91% | 0 | 31% | 9% | met |
| 720 | 10.4 ms | 9.8 ms | 3.5 ms | 0% | 99.98% | 0 | 40% | 11% | met |
| 840 | 11.8 ms | 12.2 ms | 3.8 ms | 0% | 100% | 0 | 47% | 12% | met |
| 960 | 19.3 ms | 19.4 ms | 6.7 ms | 0% | 99.9% | 0 | 61% | 13% | met |
| 1080 | 22.9 ms | 22.6 ms | 8.2 ms | 0% | 99.94% | 0 | 69% | 14% | met |
| 1200 | 22.1 ms | 21.2 ms | 7.7 ms | 0% | 99.98% | 0 | 74% | 15% | met |
| 1440 | 34.2 ms | 34.3 ms | 11.2 ms | 0% | 99.98% | 0 | 87% | 16% | met |
| 1680 | 113.1 ms | 112.8 ms | 27.7 ms | 0% | 99.97% | 0 | 94% | 17% | met |
| 1920 | 174.6 ms | 174.9 ms | 54.0 ms | 0% | 98.39% | 0 | 99% | 21% | met |
| 2400 | 1256.1 ms | 1277.7 ms | 69.3 ms | 7.623%, 2545 x not sent, too many open requests, 1114 x timeout | 89.66% | 0 | 100% | 23% | **not met** |

## Rising load, 1000 bookings, run 2

Degradation (p95 stays above twice the first step) starts at: 480 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 3.0 ms | 2.4 ms | 1.5 ms | 0% | 100% | 0 | 4% | 2% | met |
| 60 | 2.3 ms | 2.3 ms | 1.2 ms | 0% | 100% | 0 | 6% | 3% | met |
| 120 | 1.9 ms | 2.0 ms | 0.9 ms | 0% | 100% | 0 | 8% | 4% | met |
| 240 | 2.4 ms | 2.3 ms | 1.0 ms | 0% | 100% | 0 | 16% | 6% | met |
| 360 | 4.1 ms | 4.2 ms | 1.3 ms | 0% | 100% | 0 | 20% | 7% | met |
| 480 | 6.7 ms | 5.9 ms | 1.8 ms | 0% | 100% | 0 | 27% | 8% | met |
| 600 | 5.0 ms | 4.9 ms | 1.7 ms | 0% | 99.99% | 0 | 30% | 9% | met |
| 720 | 8.4 ms | 8.3 ms | 2.4 ms | 0% | 99.98% | 0 | 37% | 10% | met |
| 840 | 11.0 ms | 11.2 ms | 3.4 ms | 0% | 99.98% | 0 | 45% | 12% | met |
| 960 | 13.9 ms | 13.7 ms | 5.1 ms | 0% | 100% | 0 | 56% | 13% | met |
| 1080 | 16.2 ms | 15.6 ms | 5.6 ms | 0% | 99.89% | 0 | 61% | 13% | met |
| 1200 | 21.8 ms | 22.0 ms | 8.1 ms | 0% | 99.95% | 0 | 78% | 15% | met |
| 1440 | 21.3 ms | 21.2 ms | 8.3 ms | 0% | 99.92% | 0 | 80% | 15% | met |
| 1680 | 45.6 ms | 45.4 ms | 14.3 ms | 0% | 99.81% | 0 | 93% | 17% | met |
| 1920 | 77.0 ms | 77.3 ms | 23.1 ms | 0% | 99.99% | 0 | 97% | 18% | met |
| 2400 | 4385.7 ms | 4423.3 ms | 69.9 ms | 9.854%, 3181 x not sent, too many open requests, 1549 x timeout | 86.25% | 0 | 100% | 23% | **not met** |

## Rising load, 1000 bookings, run 3

Degradation (p95 stays above twice the first step) starts at: 720 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 3.1 ms | 3.4 ms | 1.5 ms | 0% | 100% | 0 | 4% | 2% | met |
| 60 | 2.3 ms | 2.3 ms | 1.1 ms | 0% | 100% | 0 | 5% | 3% | met |
| 120 | 1.9 ms | 2.0 ms | 0.9 ms | 0% | 100% | 0 | 8% | 4% | met |
| 240 | 2.0 ms | 2.0 ms | 0.8 ms | 0% | 100% | 0 | 13% | 5% | met |
| 360 | 3.2 ms | 4.3 ms | 1.0 ms | 0% | 100% | 0 | 17% | 6% | met |
| 480 | 6.3 ms | 5.5 ms | 1.3 ms | 0% | 100% | 0 | 20% | 6% | met |
| 600 | 3.5 ms | 3.3 ms | 1.2 ms | 0% | 99.99% | 0 | 23% | 7% | met |
| 720 | 10.0 ms | 9.8 ms | 2.9 ms | 0% | 99.99% | 0 | 36% | 10% | met |
| 840 | 11.7 ms | 11.4 ms | 3.7 ms | 0% | 99.99% | 0 | 43% | 11% | met |
| 960 | 13.9 ms | 13.6 ms | 4.1 ms | 0% | 99.92% | 0 | 46% | 11% | met |
| 1080 | 14.5 ms | 14.7 ms | 4.7 ms | 0% | 100% | 0 | 48% | 11% | met |
| 1200 | 13.5 ms | 14.0 ms | 4.8 ms | 0% | 100% | 0 | 57% | 12% | met |
| 1440 | 17.7 ms | 18.1 ms | 6.8 ms | 0% | 99.88% | 0 | 62% | 12% | met |
| 1680 | 30.8 ms | 30.3 ms | 9.8 ms | 0% | 100% | 0 | 74% | 13% | met |
| 1920 | 65.1 ms | 64.8 ms | 19.1 ms | 0% | 100% | 0 | 85% | 16% | met |
| 2400 | 157.5 ms | 155.8 ms | 38.3 ms | 0% | 99.71% | 0 | 93% | 19% | met |

## Rising load, 10000 bookings, run 1

Degradation (p95 stays above twice the first step) starts at: 480 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 5.5 ms | 3.7 ms | 4.5 ms | 0% | 100% | 0 | 7% | 2% | met |
| 60 | 5.3 ms | 3.5 ms | 4.1 ms | 0% | 100% | 0 | 12% | 4% | met |
| 120 | 6.7 ms | 6.3 ms | 4.6 ms | 0% | 99.92% | 0 | 23% | 7% | met |
| 240 | 6.7 ms | 5.2 ms | 4.0 ms | 0% | 100% | 0 | 35% | 7% | met |
| 360 | 7.2 ms | 5.9 ms | 4.2 ms | 0% | 99.99% | 0 | 47% | 8% | met |
| 480 | 13.3 ms | 12.2 ms | 5.9 ms | 0% | 99.89% | 0 | 58% | 9% | met |
| 600 | 16.7 ms | 15.8 ms | 7.3 ms | 0% | 99.97% | 0 | 68% | 10% | met |
| 720 | 36.4 ms | 33.5 ms | 14.1 ms | 0% | 99.98% | 0 | 82% | 11% | met |
| 840 | 55.6 ms | 53.3 ms | 23.6 ms | 0% | 99.93% | 0 | 93% | 12% | met |
| 960 | 10001.8 ms | 10001.8 ms | 162.5 ms | 17.354%, 1013 x not sent, too many open requests, 2319 x timeout | 75.67% | 0 | 100% | 20% | **not met** |

## Rising load, 10000 bookings, run 2

Degradation (p95 stays above twice the first step) starts at: 240 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 6.5 ms | 3.5 ms | 5.1 ms | 0% | 100% | 0 | 8% | 3% | met |
| 60 | 5.4 ms | 3.5 ms | 4.3 ms | 0% | 100% | 0 | 12% | 4% | met |
| 120 | 6.2 ms | 4.6 ms | 4.0 ms | 0.042%, 1 x ECONNRESET | 99.92% | 0 | 20% | 6% | met |
| 240 | 7.5 ms | 7.5 ms | 4.6 ms | 0% | 99.98% | 0 | 35% | 7% | met |
| 360 | 15.1 ms | 13.5 ms | 6.8 ms | 0% | 100% | 0 | 48% | 8% | met |
| 480 | 12.9 ms | 11.7 ms | 6.3 ms | 0% | 100% | 0 | 58% | 9% | met |
| 600 | 18.0 ms | 17.8 ms | 7.9 ms | 0% | 99.93% | 0 | 67% | 10% | met |
| 720 | 26.8 ms | 24.9 ms | 11.1 ms | 0% | 99.97% | 0 | 75% | 10% | met |
| 840 | 36.6 ms | 35.2 ms | 15.3 ms | 0% | 99.73% | 0 | 87% | 11% | met |
| 960 | 105.0 ms | 106.0 ms | 40.1 ms | 0.005%, 1 x ECONNRESET | 99.58% | 0 | 96% | 14% | met |
| 1080 | 399.1 ms | 396.0 ms | 167.5 ms | 0.708%, 12 x ECONNRESET, 141 x timeout | 95.19% | 0 | 100% | 17% | **not met** |

## Rising load, 10000 bookings, run 3

Degradation (p95 stays above twice the first step) starts at: 600 requests/s

| Requests/s | Search p95 | Booking p95 | API time, search p95 | Failed | Throughput | Wrong data | API busy | Generator busy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 4.7 ms | 3.1 ms | 3.9 ms | 0% | 100% | 0 | 6% | 2% | met |
| 60 | 4.0 ms | 3.1 ms | 3.1 ms | 0% | 100% | 0 | 10% | 3% | met |
| 120 | 3.7 ms | 3.4 ms | 2.7 ms | 0% | 99.96% | 0 | 15% | 4% | met |
| 240 | 3.9 ms | 3.2 ms | 2.7 ms | 0% | 99.98% | 0 | 25% | 5% | met |
| 360 | 5.0 ms | 4.2 ms | 2.9 ms | 0% | 100% | 0 | 35% | 6% | met |
| 480 | 6.5 ms | 5.9 ms | 3.5 ms | 0% | 99.99% | 0 | 44% | 7% | met |
| 600 | 8.8 ms | 8.6 ms | 3.8 ms | 0% | 99.97% | 0 | 48% | 7% | met |
| 720 | 13.9 ms | 12.6 ms | 5.9 ms | 0% | 99.97% | 0 | 60% | 8% | met |
| 840 | 18.0 ms | 18.3 ms | 8.2 ms | 0% | 99.93% | 0 | 73% | 9% | met |
| 960 | 28.5 ms | 27.7 ms | 13.2 ms | 0% | 99.89% | 0 | 84% | 12% | met |
| 1080 | 43.6 ms | 41.8 ms | 17.6 ms | 0% | 99.99% | 0 | 93% | 11% | met |
| 1200 | 163.2 ms | 161.9 ms | 74.2 ms | 0% | 99.86% | 0 | 99% | 14% | met |
| 1440 | 10000.7 ms | 10000.6 ms | 112.6 ms | 13.948%, 1826 x not sent, too many open requests, 2191 x timeout | 82.05% | 0 | 100% | 15% | **not met** |

## Simultaneous requests, 1000 bookings

| Kind | At once | p50 | p95 | max | Failed | Wrong data |
| --- | --- | --- | --- | --- | --- | --- |
| search | 10 | 5.6 ms | 10.2 ms | 11.5 ms | 0 | 0 |
| search | 50 | 13.5 ms | 22.0 ms | 25.6 ms | 0 | 0 |
| search | 100 | 20.8 ms | 48.1 ms | 59.1 ms | 0 | 0 |
| booking | 10 | 5.5 ms | 8.2 ms | 8.3 ms | 0 | 0 |
| booking | 50 | 10.3 ms | 30.7 ms | 47.4 ms | 0 | 0 |
| booking | 100 | 16.4 ms | 28.8 ms | 42.3 ms | 0 | 0 |

## Simultaneous requests, 10000 bookings

| Kind | At once | p50 | p95 | max | Failed | Wrong data |
| --- | --- | --- | --- | --- | --- | --- |
| search | 10 | 10.8 ms | 18.8 ms | 32.9 ms | 0 | 0 |
| search | 50 | 32.3 ms | 56.5 ms | 70.6 ms | 0 | 0 |
| search | 100 | 61.0 ms | 107.4 ms | 131.5 ms | 0 | 0 |
| booking | 10 | 6.7 ms | 13.3 ms | 20.0 ms | 0 | 0 |
| booking | 50 | 13.8 ms | 37.5 ms | 49.6 ms | 0 | 0 |
| booking | 100 | 21.5 ms | 38.1 ms | 56.4 ms | 0 | 0 |

## Known defects of the date filters, without and with load

| Load | Requests | BUG-006 | BUG-007 | Other failures | Other wrong data |
| --- | --- | --- | --- | --- | --- |
| 5 requests/s | 300 | 150 | 150 | 0 | 0 |
| 45 requests/s | 2700 | 450 | 450 | 0 | 0 |

## Load generator without the API

| Requests/s | Search p95 | Booking p95 | Throughput | Generator busy |
| --- | --- | --- | --- | --- |
| 30 | 2.0 ms | 1.6 ms | 100% | 2% |
| 240 | 1.6 ms | 1.3 ms | 100% | 7% |
| 480 | 1.7 ms | 1.5 ms | 100% | 9% |
| 960 | 1.7 ms | 1.6 ms | 100% | 13% |
| 1440 | 1.7 ms | 1.6 ms | 100% | 16% |
| 1920 | 2.0 ms | 1.9 ms | 99.99% | 21% |
| 2400 | 1.8 ms | 1.7 ms | 99.99% | 20% |

## Single requests

| Bookings | Type | p50 | p95 |
| --- | --- | --- | --- |
| 1000 | booking | 1.1 ms | 2.3 ms |
| 1000 | name | 1.1 ms | 2.2 ms |
| 1000 | lastname | 1.0 ms | 2.1 ms |
| 1000 | checkin | 1.3 ms | 2.4 ms |
| 1000 | all | 1.0 ms | 2.0 ms |
| 10000 | booking | 1.1 ms | 2.3 ms |
| 10000 | name | 1.3 ms | 2.4 ms |
| 10000 | lastname | 1.4 ms | 2.5 ms |
| 10000 | checkin | 2.9 ms | 4.4 ms |
| 10000 | all | 2.2 ms | 3.4 ms |
| 50000 | booking | 1.7 ms | 3.5 ms |
| 50000 | name | 3.4 ms | 5.1 ms |
| 50000 | lastname | 3.3 ms | 4.6 ms |
| 50000 | checkin | 12.3 ms | 20.8 ms |
| 50000 | all | 8.7 ms | 17.3 ms |

## CPU time of the API, 10,000 bookings

| Function | Share |
| --- | --- |
| `Resultset.find in lokijs/src/lokijs.js` | 11.8% |
| `writeUtf8String` | 11.5% |
| `dotSubScan in lokijs/src/lokijs.js` | 10.5% |
| `gtHelper in lokijs/src/lokijs.js` | 5.9% |
| `(garbage collector)` | 5.8% |
| `stringify in express/lib/response.js` | 4.8% |
| `Resultset.findAnd in lokijs/src/lokijs.js` | 4.1% |
| `(anonymous) in restful-booker/helpers/parser.js` | 3.9% |
| `Collection.find in lokijs/src/lokijs.js` | 3.5% |
| `writev` | 3% |
| `(program)` | 1.5% |
| `update` | 1.4% |
| `next in router/index.js` | 1.2% |
| `stat` | 1.2% |
| `post in node:inspector` | 1% |
