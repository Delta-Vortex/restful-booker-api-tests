import { expect, test as base } from '@playwright/test';
import { BookerClient, credentials } from '../api/booker-client';
import type { Auth } from '../api/types';
import { startServer, type BookerServer } from '../environment/booker-server';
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
