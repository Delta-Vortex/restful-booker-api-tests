import { expect, test } from '@playwright/test';
import { BASELINE, generatorKeptUp, HIGH_VOLUME, MeasuredServer, meetsLimits, QUICK, saveResult, type Measurement } from './harness';

// Beyond the ticket's workload: where are the limits? These results describe this machine.

const RATES = QUICK ? [30, 240] : [30, 60, 120, 240, 360, 480, 600, 720, 840, 960, 1080, 1200, 1440, 1680, 1920, 2400];

// Each ramp starts with a new API. The limit is a range between two steps, so the ramp is repeated to see how stable it is.
for (const [size, run] of QUICK ? [[HIGH_VOLUME, 1]] : [[BASELINE, 1], [HIGH_VOLUME, 1], [BASELINE, 2], [HIGH_VOLUME, 2], [BASELINE, 3], [HIGH_VOLUME, 3]]) {
  test(`Capacity: rising load with ${size} bookings, run ${run}`, async () => {
    const server = await MeasuredServer.start(size);
    const steps: Measurement[] = [];
    try {
      for (const rate of RATES) {
        const step = await server.measure(`capacity-${size}-${run}-${rate}`, { rate, seconds: QUICK ? 5 : 20, warmupSeconds: 4 }, rate + run);
        steps.push(step);
        if (!meetsLimits(step) || !generatorKeptUp(step)) break;
      }
    } finally {
      saveResult(`capacity-${size}-${run}`, steps);
      await server.dispose();
    }
    expect(meetsLimits(steps[0]), 'limits met at 30 requests per second').toBe(true);
    // Overload may make answers late, but never wrong.
    expect(steps.map((step) => step.incorrect), 'answers with wrong data in each step').toEqual(steps.map(() => 0));
  });
}

for (const size of [BASELINE, HIGH_VOLUME]) {
  test(`Capacity: simultaneous requests with ${size} bookings`, async () => {
    const server = await MeasuredServer.start(size);
    const results: (Measurement & { only: string; simultaneous: number })[] = [];
    try {
      for (const only of ['search', 'booking'] as const) {
        for (const simultaneous of [10, 50, 100]) {
          const load = { rate: simultaneous, seconds: QUICK ? 3 : 20, warmupSeconds: 3, burst: true, only };
          const result = await server.measure(`burst-${size}-${only}-${simultaneous}`, load, simultaneous);
          results.push({ only, simultaneous, ...result });
        }
      }
    } finally {
      saveResult(`burst-${size}`, results);
      await server.dispose();
    }
    for (const result of results) {
      const name = `${result.simultaneous} at once, ${result.only}`;
      expect.soft(result.maxInFlight, `${name}: really open at the same time`).toBeGreaterThanOrEqual(result.simultaneous);
      expect.soft(result.failures, `${name}: failed requests`).toBe(0);
      expect.soft(result.incorrect, `${name}: answers with wrong data`).toBe(0);
    }
  });
}
