import type { ApiResult, BookerClient } from '../api/booker-client';
import type { Auth, Booking } from '../api/types';
import { differences, messages, observe } from '../support/checks';
import { expect, restart, test } from '../support/private-server';
import { newBooking } from '../test-data/booking-factory';
import { knownDefect } from '../test-data/known-defects';

// An ID must always mean the same booking. These tests damage the data, so each has its own server.
const auth: Auth = { type: 'basic' };

async function create(api: BookerClient, data: Booking = newBooking()): Promise<{ id: number; data: Booking }> {
  const { status, body } = await api.createBooking(data);
  expect(status, 'setup: booking must be created').toBe(200);
  return { id: body.bookingid, data };
}

/** What a guest finds under the ID of the booking. */
async function found(api: BookerClient, { id, data }: { id: number; data: Booking }): Promise<string> {
  const { status, body } = await api.getBooking(id);
  if (status !== 200) return `HTTP ${status}`;
  if (differences(body, data).length === 0) return 'own booking';
  return body.lastname === data.lastname ? 'own booking, changed' : 'booking of another guest';
}

const staleRequests: [string, (api: BookerClient, id: number) => Promise<ApiResult>, string][] = [
  ['DELETE', (api, id) => api.deleteBooking(id, auth), 'HTTP 201, other guest finds HTTP 404'],
  ['PUT', (api, id) => api.replaceBooking(id, newBooking(), auth), 'HTTP 200, other guest finds booking of another guest'],
  ['PATCH', (api, id) => api.updateBooking(id, { totalprice: 1 }, auth), 'HTTP 200, other guest finds own booking, changed'],
];

for (const [method, send, behaviour] of staleRequests) {
  test(`BUG-014 a ${method} repeated after a restart does not affect the booking of another guest`, knownDefect('BUG-014', { behaviour, failsWith: [messages.unrelated] }), async ({ server, api }) => {
    const old = await create(api);
    await restart(server);
    const other = await create(api);
    const { status } = await send(api, old.id);
    const result = await found(api, other);
    observe(`HTTP ${status}, other guest finds ${result}`);
    expect(result, messages.unrelated).toBe('own booking');
  });
}

/** Both bookings must still be found under their own ID, whether the API ignores or refuses the change. */
async function expectSeparate(api: BookerClient, status: number, changed: { id: number; data: Booking }, other: { id: number; data: Booking }) {
  const result = { changed: await found(api, changed), other: await found(api, other) };
  observe(`HTTP ${status}, changed: ${result.changed}, other: ${result.other}`);
  expect(result, messages.identity).toEqual({ changed: 'own booking', other: 'own booking' });
}

for (const method of ['PUT', 'PATCH'] as const) {
  const defect = knownDefect('BUG-015', { behaviour: 'HTTP 405, changed: HTTP 404, other: booking of another guest', failsWith: [messages.identity] });
  test(`BUG-015 a ${method} cannot give a booking the ID of another guest`, defect, async ({ api }) => {
    const changed = await create(api);
    const other = await create(api);
    const { status } =
      method === 'PUT'
        ? await api.replaceBooking(changed.id, { ...changed.data, bookingid: other.id }, auth)
        : await api.updateBooking(changed.id, { bookingid: other.id }, auth);
    await expectSeparate(api, status, changed, other);
  });
}

test('BUG-015 an update after an ID change reaches the right guest', knownDefect('BUG-015', { behaviour: 'HTTP 200, changed the booking of another guest', failsWith: [messages.unrelated] }), async ({ api }) => {
  const first = await create(api);
  const second = await create(api);
  await api.updateBooking(first.id, { bookingid: second.id }, auth);
  const { status, body } = await api.updateBooking(second.id, { totalprice: 999 }, auth);
  const reached = body?.lastname === second.data.lastname ? 'the right booking' : 'the booking of another guest';
  observe(`HTTP ${status}, changed ${reached}`);
  expect(reached, messages.unrelated).toBe('the right booking');
});

test('BUG-015 an ID change cannot take the ID of a future booking', knownDefect('BUG-015', { behaviour: 'new guest finds booking of another guest', failsWith: [messages.unrelated] }), async ({ api }) => {
  const existing = await create(api);
  await api.updateBooking(existing.id, { bookingid: existing.id + 1 }, auth);
  const result = await found(api, await create(api));
  observe(`new guest finds ${result}`);
  expect(result, messages.unrelated).toBe('own booking');
});

test('BUG-015 an update cannot remove the ID of a booking', knownDefect('BUG-015', { behaviour: 'HTTP 405, booking HTTP 404', failsWith: [messages.identity] }), async ({ api }) => {
  const booking = await create(api);
  const { status } = await api.updateBooking(booking.id, { bookingid: null }, auth);
  const result = await found(api, booking);
  observe(`HTTP ${status}, booking ${result}`);
  expect(result, messages.identity).toBe('own booking');
});

test('BUG-015 an update cannot overwrite another booking through the internal ID of the database', knownDefect('BUG-015', { behaviour: 'HTTP 200, changed: own booking, other: HTTP 404', failsWith: [messages.identity] }), async ({ api }) => {
  // LokiJS numbers its records from 1 too, so on a new server both IDs are the same. Only older bookings can be overwritten.
  const other = await create(api);
  const changed = await create(api);
  const { status } = await api.updateBooking(changed.id, { $loki: other.id }, auth);
  await expectSeparate(api, status, changed, other);
});
