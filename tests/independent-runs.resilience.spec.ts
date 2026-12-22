import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { BookerClient } from '../api/booker-client';
import { startServer } from '../environment/booker-server';
import { runApiTests } from '../support/nested-run';

test.setTimeout(120_000);

// Normally every run has its own server. Sharing one is the harder case.
test('two runs at the same time on one server do not affect each other or existing bookings', async ({ playwright }) => {
  const server = await startServer();
  const context = await playwright.request.newContext({ baseURL: server.url });
  const api = new BookerClient(context);
  const allBookings = async () => {
    const ids: number[] = (await api.listBookings()).body.map((b: { bookingid: number }) => b.bookingid);
    return Promise.all(ids.map(async (id) => ({ id, ...(await api.getBooking(id)).body })));
  };

  try {
    const before = await allBookings();
    expect(before.length, 'the server starts with seed bookings').toBeGreaterThan(0);

    const runs = await Promise.all([runApiTests(server.url), runApiTests(server.url)]);
    for (const run of runs) {
      // All tests, so that the known defects are checked under the same load.
      expect(run.failures.filter((f) => f.class !== 'known defect')).toEqual([]);
      expect(run).toMatchObject({ failed: 17, notRun: 0, resetsNoticed: 0, globalErrors: [] });
      for (const file of ['junit.xml', 'summary.md', 'report/index.html']) {
        expect(existsSync(path.join(run.directory, file)), `${file} of this run exists`).toBe(true);
      }
    }
    expect(await allBookings(), 'other bookings are untouched, and the runs left none behind').toEqual(before);
  } finally {
    await context.dispose();
    await server.dispose();
  }
});
