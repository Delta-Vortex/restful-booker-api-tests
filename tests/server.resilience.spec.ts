import { expect, test as base } from '@playwright/test';
import { BookerClient, credentials } from '../api/booker-client';
import type { Auth } from '../api/types';
import { startServer, type BookerServer } from '../environment/booker-server';
import { startFaultProxy } from '../support/fault-proxy';
import { BookingTracker } from '../support/booking-tracker';
import { ResetSentinel } from '../support/reset-sentinel';
import { newBooking } from '../test-data/booking-factory';

// Every test stops or restarts a server of its own, so the other tests of the run are not affected.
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

const restart = async (server: BookerServer) => {
  await server.kill();
  await server.start();
};

const login = async (api: BookerClient): Promise<Auth> => ({ type: 'token', token: (await api.createToken(credentials)).body.token });
const foreignBooking = () => newBooking({ firstname: 'Other', lastname: 'Run' });

test('an unavailable API is an environment failure, and the same client works again afterwards', async ({ server, api }) => {
  expect((await api.ping()).status).toBe(201);
  await server.kill();
  await expect(api.ping()).rejects.toThrow(/^ENVIRONMENT: GET \/ping got no response/);
  await server.start();
  expect((await api.ping()).status).toBe(201);
});

test('a restart loses all bookings and tokens and reuses the IDs', async ({ server, api }) => {
  const token = await login(api);
  const { bookingid } = (await api.createBooking(newBooking())).body;
  await restart(server);

  expect((await api.getBooking(bookingid)).status, 'booking is lost').toBe(404);
  const reused = (await api.createBooking(foreignBooking())).body.bookingid;
  expect(reused, 'the ID belongs to another booking now').toBe(bookingid);
  expect((await api.updateBooking(reused, { totalprice: 1 }, token)).status, 'the old token is refused').toBe(403);
});

test('a reset is detected even if the ID was reused by the same run', async ({ server, api }) => {
  const sentinel = new ResetSentinel(api);
  expect(await sentinel.ensure(), 'first call').toBe(false);
  expect(await sentinel.wasReset()).toBe(false);
  await restart(server);
  await api.createBooking(newBooking()); // own marker, same ID as the lost booking
  expect(await sentinel.wasReset()).toBe(true);
  expect(await sentinel.ensure(), 'the loss is reported once').toBe(true);
  expect(await sentinel.ensure()).toBe(false);
  await sentinel.dispose();
});

test('cleanup cannot delete the booking of another run after a restart during the cleanup', async ({ server, api }) => {
  const token = await login(api);
  let restarted = false;
  const tracker = new BookingTracker(
    {
      createBooking: api.createBooking,
      deleteBooking: api.deleteBooking,
      // The worst moment: after the ownership check and before the deletion.
      getBooking: async (id) => {
        const found = await api.getBooking(id);
        if (!restarted) {
          restarted = true;
          await restart(server);
          expect((await api.createBooking(foreignBooking())).body.bookingid).toBe(id);
        }
        return found;
      },
    },
    () => token,
  );

  const { id } = await tracker.create();
  await tracker.cleanUp();
  const survivor = await api.getBooking(id);
  expect(survivor.status, 'the other booking still exists').toBe(200);
  expect(survivor.body.firstname).toBe('Other');
});

test('a crash after a creation loses the booking, so the same client error can mean stored or not stored', async ({ server, api, playwright }) => {
  let crashed = false;
  const proxy = await startFaultProxy(server.url, async ({ method }, forward) => {
    const reply = await forward();
    if (method !== 'POST' || crashed) return reply;
    crashed = true;
    expect(reply.status, 'the booking was stored').toBe(200);
    await server.kill();
    return undefined;
  });
  const context = await playwright.request.newContext({ baseURL: proxy.url });
  const client = new BookerClient(context);
  const data = newBooking();
  await expect(client.createBooking(data)).rejects.toThrow('got no response');
  await server.start();
  expect((await api.listBookings({ lastname: data.lastname })).body, 'lost in the crash').toEqual([]);
  expect((await client.createBooking(data)).status).toBe(200);
  expect((await api.listBookings({ lastname: data.lastname })).body, 'here the retry is necessary').toHaveLength(1);
  await context.dispose();
  await proxy.close();
});

test('a deletion repeated after a restart removes the booking of another guest, unless it uses a token', async ({ server, api }) => {
  const token = await login(api);
  const { bookingid } = (await api.createBooking(newBooking())).body;
  await restart(server);
  expect((await api.createBooking(foreignBooking())).body.bookingid, 'the ID is used again').toBe(bookingid);

  expect((await api.deleteBooking(bookingid, token)).status, 'the old token protects the other guest').toBe(403);
  expect((await api.getBooking(bookingid)).body.firstname).toBe('Other');
  expect((await api.deleteBooking(bookingid, { type: 'basic' })).status, 'basic authentication does not').toBe(201);
  expect((await api.getBooking(bookingid)).status).toBe(404);
});
