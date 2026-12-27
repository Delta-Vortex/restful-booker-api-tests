import { expect, test } from '@playwright/test';
import type { RequestType } from './dataset.ts';
import { BASELINE, HIGH_VOLUME, MeasuredServer, QUICK, saveResult, type CpuProfile } from './harness';
import { round } from './statistics.ts';

// Why does the time depend on the number of bookings? No requirement is judged here.

const SIZES = [BASELINE, HIGH_VOLUME, 50_000];
const TYPES: RequestType[] = ['booking', 'name', 'lastname', 'checkin', 'all'];

test('Diagnosis: time of a single request for each number of bookings', async () => {
  const rows: { size: number; type: RequestType; p50: number; p95: number }[] = [];
  for (const size of QUICK ? SIZES.slice(0, 2) : SIZES) {
    const server = await MeasuredServer.start(size);
    try {
      for (const only of TYPES) {
        // So few requests that they hardly ever wait for each other.
        const result = await server.measure(`single-${size}-${only}`, { rate: 10, seconds: QUICK ? 3 : 20, warmupSeconds: 5, only }, 1);
        const { p50, p95 } = result.byType[only]!;
        rows.push({ size, type: only, p50, p95 });
      }
    } finally {
      await server.dispose();
    }
  }
  saveResult('single-requests', rows);
  expect(rows.every((row) => row.p50 > 0)).toBe(true);
});

test('Diagnosis: where the API spends its CPU time', async () => {
  const server = await MeasuredServer.start(HIGH_VOLUME);
  try {
    await server.startProfile();
    await server.measure('profile', { rate: 150, seconds: QUICK ? 5 : 30, warmupSeconds: 5 }, 1);
    const functions = selfTimes(await server.stopProfile());
    saveResult('cpu-profile', functions.slice(0, 15));
    expect(functions.length).toBeGreaterThan(0);
  } finally {
    await server.dispose();
  }
});

/** Time in each function itself, without the functions it calls, as a share of the busy time. */
function selfTimes({ nodes, samples, timeDeltas }: CpuProfile) {
  const names = new Map(nodes.map(({ id, callFrame: { functionName, url } }) => {
    const file = url.replace(/^.*node_modules\//, '').replace(/^file:.*\//, '');
    return [id, `${functionName || '(anonymous)'}${file ? ` in ${file}` : ''}`];
  }));
  const times = new Map<string, number>();
  samples.forEach((id, i) => {
    const name = names.get(id)!;
    if (name !== '(idle)') times.set(name, (times.get(name) ?? 0) + timeDeltas[i]);
  });
  const total = [...times.values()].reduce((sum, time) => sum + time, 0);
  return [...times].sort((a, b) => b[1] - a[1]).map(([name, time]) => ({ name, percent: round((100 * time) / total, 1) }));
}
