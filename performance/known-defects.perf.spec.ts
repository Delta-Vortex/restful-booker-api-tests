import { expect, test } from '@playwright/test';
import { HIGH_VOLUME, MeasuredServer, QUICK, saveResult } from './harness';

// BUG-006 and BUG-007 were registered before this work: two date filters always return wrong bookings.
// Their searches are not part of the required workload. Here they run with and without load, to show
// that load does not change these answers and does not cause other wrong ones.

test('Known defects: load does not cause new wrong answers', async () => {
  const server = await MeasuredServer.start(HIGH_VOLUME);
  const seconds = QUICK ? 5 : 60;
  try {
    const idle = await server.measure('defects-idle', { rate: 5, seconds, warmupSeconds: 2, only: 'defects' }, 1);
    // 30 requests per second of the normal mix, and 15 with a known defect.
    const loaded = await server.measure('defects-loaded', { rate: 45, seconds, warmupSeconds: 5, withDefects: true }, 1);
    saveResult('known-defects', { idle, loaded });
    for (const [name, result] of Object.entries({ idle, loaded })) {
      expect.soft(result.incorrect, `${name}: wrong data that no registered defect explains`).toBe(0);
      expect.soft(result.knownDefects['BUG-007'], `${name}: every checkout search shows BUG-007`).toBe(result.byType.checkout!.count);
      const { 'BUG-006': exact = 0, 'BUG-007': checkout = 0 } = result.knownDefects;
      expect.soft(result.failures, `${name}: failures without a registered defect`).toBe(exact + checkout);
    }
  } finally {
    await server.dispose();
  }
});
