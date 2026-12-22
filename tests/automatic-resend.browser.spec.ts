import { expect, test as base, type Page } from '@playwright/test';
import { BookerClient } from '../api/booker-client';
import { startServer, type BookerServer } from '../environment/booker-server';
import { startFaultProxy } from '../support/fault-proxy';
import { newBooking } from '../test-data/booking-factory';

// Chrome repeats a request by itself, also a POST, if a connection that it used before closes without
// an answer. The page and the user do not notice. The production frontend is not available, so a page
// with one fetch() call takes its place.
const PAGE = '/page';

const test = base.extend<{ server: BookerServer; api: BookerClient }>({
  server: async ({}, use) => {
    const server = await startServer();
    await use(server);
    await server.dispose();
  },
  api: async ({ playwright, server }, use) => {
    const context = await playwright.request.newContext({ baseURL: server.url });
    await use(new BookerClient(context));
    await context.dispose();
  },
});

/** Submits a booking once, and loses the first answers. Returns what the page saw and how many requests arrived. */
async function submitOnce(page: Page, server: BookerServer, { lostAnswers, keepAlive }: { lostAnswers: number; keepAlive: boolean }) {
  let creations = 0;
  const proxy = await startFaultProxy(
    server.url,
    async ({ method, path }, forward) => {
      if (path === PAGE) return { status: 200, contentType: 'text/html', body: '<title>Booking</title>' };
      if (method !== 'POST') return forward();
      creations++;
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
