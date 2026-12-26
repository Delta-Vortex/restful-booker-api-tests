import path from 'node:path';
import { expect, test } from '@playwright/test';
import { EnvironmentError } from '../support/environment-error';
import { runDirectory } from '../playwright.performance.config';
import { BASELINE, generatorKeptUp, HIGH_VOLUME, LIMITS, MeasuredServer, QUICK, saveResult } from './harness';

// The workload of the ticket: 30 requests per second for five minutes, 70% searches, 30% single bookings.
// Three runs for each size, each with a new API. The sizes alternate, so that a slow phase of the
// machine does not hit only one of them. Every run is judged on its own, nothing is averaged.

const REPETITIONS = QUICK ? 1 : 3;
const load = QUICK ? { rate: 30, seconds: 15, warmupSeconds: 3 } : { rate: 30, seconds: 300, warmupSeconds: 30 };

for (let run = 1; run <= REPETITIONS; run++) {
  for (const size of [BASELINE, HIGH_VOLUME]) {
    test(`Requirements: ${size} bookings, run ${run}`, async () => {
      const name = `requirements-${size}-${run}`;
      const server = await MeasuredServer.start(size);
      try {
        const result = await server.measure(name, load, run);
        saveResult(name, result);
        if (!generatorKeptUp(result)) {
          throw new EnvironmentError(`The load generator did not keep up, so this run says nothing about the API: ${JSON.stringify(result.generator)}`);
        }

        expect(result.requests, 'offered requests').toBe(load.rate * load.seconds);
        expect.soft(result.search.p95, 'search p95 (ms)').toBeLessThanOrEqual(LIMITS.searchP95);
        // The fast searches must not hide a slow kind of search.
        for (const type of ['name', 'lastname', 'checkin', 'all'] as const) {
          expect.soft(result.byType[type]!.p95, `search p95 (ms), only "${type}"`).toBeLessThanOrEqual(LIMITS.searchP95);
        }
        expect.soft(result.booking.p95, 'booking p95 (ms)').toBeLessThanOrEqual(LIMITS.bookingP95);
        expect.soft(result.failurePercent, 'failed requests (%)').toBeLessThan(LIMITS.failurePercent);
        expect.soft(result.achievedPercent, 'achieved throughput (% of offered)').toBeGreaterThanOrEqual(LIMITS.achievedPercent);
        expect.soft(result.incorrect, 'answers with wrong data').toBe(0);
      } finally {
        await server.dispose(path.join(runDirectory, 'server-logs', `${name}.log`));
      }
    });
  }
}
