import type { Page } from '@playwright/test';
import type { BookerClient } from '../api/booker-client';
import type { BookerServer } from '../environment/booker-server';
import { startFaultProxy } from '../support/fault-proxy';
import { expect, test } from '../support/private-server';
import { newBooking } from '../test-data/booking-factory';

// Chrome repeats a request by itself, also a POST, if a connection that it used before closes without
// an answer. The page and the user do not notice. The production frontend is not available, so a page
// with one fetch() call takes its place.
const PAGE = '/page';
// The empty icon stops Chrome from requesting /favicon.ico. That request can occupy the open connection
// at the moment of the submission. Chrome then uses a new connection and usually does not repeat the request.
const PAGE_HTML = '<title>Booking</title><link rel="icon" href="data:,">';

/** Submits a booking once, and loses the first answers. Returns what the page saw and how many requests arrived. */
async function submitOnce(page: Page, server: BookerServer, { lostAnswers, keepAlive }: { lostAnswers: number; keepAlive: boolean }) {
  let creations = 0;
  let connectionReused = false; // for the first attempt
  const proxy = await startFaultProxy(
    server.url,
    async ({ method, path, connectionReused: reused }, forward) => {
      if (path === PAGE) return { status: 200, contentType: 'text/html', body: PAGE_HTML };
      if (method !== 'POST') return forward();
      if (creations++ === 0) connectionReused = reused;
      const reply = await forward();
      return creations <= lostAnswers ? undefined : reply;
    },
    { keepAlive },
  );
  try {
    await page.goto(proxy.url + PAGE);
    const data = newBooking();
    const seen = await page.evaluate(async (body) => {
      await (await fetch('/ping')).text(); // leaves a used connection behind, like any earlier request
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      return fetch('/booking', { method: 'POST', headers, body }).then((r) => `HTTP ${r.status}`, () => 'error');
    }, JSON.stringify(data));
    // A single attempt on a new connection: another request took the open one, so the scenario did not happen.
    // A single attempt on a used connection is a finding and reaches the assertions.
    if (keepAlive && !connectionReused && creations === 1) {
      throw new Error(`Setup: the submission used a new connection. The page saw "${seen}", requests: ${creations}`);
    }
    return { seen, creations, data };
  } finally {
    await proxy.close();
  }
}

const count = async (api: BookerClient, lastname: string) => (await api.listBookings({ lastname })).body.length;

test('Browser: one submission creates two bookings when the first answer is lost', async ({ page, server, api }) => {
  const { seen, creations, data } = await submitOnce(page, server, { lostAnswers: 1, keepAlive: true });
  expect({ seen, creations, stored: await count(api, data.lastname) }).toEqual({ seen: 'HTTP 200', creations: 2, stored: 2 });
});

test('Browser: the user sees an error although several bookings were created', async ({ page, server, api }) => {
  const { seen, creations, data } = await submitOnce(page, server, { lostAnswers: Infinity, keepAlive: true });
  expect(seen).toBe('error');
  // One attempt for every connection that Chrome used before, usually two or three.
  expect(creations, 'Chrome must have repeated the request').toBeGreaterThan(1);
  expect(await count(api, data.lastname), 'every attempt is stored').toBe(creations);
});

test('Browser: on a new connection the request is not repeated, but the booking is stored despite the error', async ({ page, server, api }) => {
  const { seen, creations, data } = await submitOnce(page, server, { lostAnswers: Infinity, keepAlive: false });
  expect({ seen, creations, stored: await count(api, data.lastname) }).toEqual({ seen: 'error', creations: 1, stored: 1 });
});
