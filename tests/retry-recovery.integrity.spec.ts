import { randomUUID } from 'node:crypto';
import type { Auth } from '../api/types';
import { isLocal } from '../environment/target';
import { differences, expectStored, messages, observe } from '../support/checks';
import { breakConnection, expect, test, type UnreliableConnection } from '../support/unreliable-connection';
import { newBooking } from '../test-data/booking-factory';
import { knownDefect } from '../test-data/known-defects';

// Whether a client can find out what happened, and repeat a request without damage.
test.skip(({ baseURL }) => !isLocal(baseURL!), 'failures are only caused on a local server');

test('Concurrency: identical submissions at the same time each create their own booking', async ({ bookings, stored, api }) => {
  const data = newBooking();
  const results = await Promise.all(Array.from({ length: 10 }, () => bookings.submit(data)));
  const ids: number[] = results.map((r) => r.body.bookingid);
  expect(new Set(ids).size, 'IDs must be unique').toBe(10);
  expect(new Set(await stored(data.lastname))).toEqual(new Set(ids));
  await Promise.all(ids.map((id) => expectStored(api, id, data)));
});

test('Concurrency: interrupted creations do not damage the ones next to them', async ({ connection, stored, api }) => {
  const fates = ['answered', 'before', 'after'] as const;
  const fateOf = (price: number) => fates[price % 3];
  connection.fault = (request, forward) => {
    const fate = fateOf(request.body.totalprice);
    return fate === 'answered' ? forward() : breakConnection(fate)(request, forward);
  };
  const data = Array.from({ length: 24 }, (_, i) => newBooking({ totalprice: i }));
  const answers = await Promise.all(data.map((booking) => connection.api.createBooking(booking).then((r) => r.status, () => 'no answer')));

  expect(answers).toEqual(data.map((b) => (fateOf(b.totalprice) === 'answered' ? 200 : 'no answer')));
  for (const booking of data) {
    const fate = fateOf(booking.totalprice);
    const ids = await stored(booking.lastname);
    expect(ids, `booking ${booking.totalprice}, ${fate}`).toHaveLength(fate === 'before' ? 0 : 1);
    if (ids.length > 0) await expectStored(api, ids[0], booking);
  }
});

test('Recovery: a lookup by name finds a creation without an answer', async ({ connection, stored, api }) => {
  const data = newBooking();
  await connection.interrupt('after', () => connection.api.createBooking(data));
  const ids = await stored(data.lastname);
  expect(ids).toHaveLength(1);
  await expectStored(api, ids[0], data);
});

test('Recovery: an earlier identical booking hides that a creation did not arrive', async ({ connection, bookings, stored, api }) => {
  const earlier = await bookings.create();
  await connection.interrupt('before', () => connection.api.createBooking(earlier.data));
  // The lookup finds a booking with exactly the expected data, but it is the earlier one.
  expect(await stored(earlier.data.lastname)).toEqual([earlier.id]);
  await expectStored(api, earlier.id, earlier.data);
});

test('Recovery: a unique reference in the booking shows which submission was stored', async ({ connection, bookings, stored, api }) => {
  const earlier = await bookings.create({ additionalneeds: `ref ${randomUUID()}` });
  const second = { ...earlier.data, additionalneeds: `ref ${randomUUID()}` };
  const references = async () => {
    const found = await Promise.all((await stored(second.lastname)).map((id) => api.getBooking(id)));
    return found.map((r) => r.body.additionalneeds);
  };
  await connection.interrupt('before', () => connection.api.createBooking(second));
  expect(await references(), 'not stored: a retry is needed').toEqual([earlier.data.additionalneeds]);
  await connection.interrupt('after', () => connection.api.createBooking(second));
  expect(await references(), 'stored: no retry').toContain(second.additionalneeds);
});

/**
 * The client loses the connection to the next changing request, which is still on its way, for example
 * in the queue of a gateway. The returned function lets it arrive at the application.
 */
function delayNext(connection: UnreliableConnection): () => Promise<unknown> {
  let arrive: (() => Promise<unknown>) | undefined;
  connection.failNext(async (_request, forward) => {
    arrive = forward;
    return undefined;
  });
  return () => {
    if (!arrive) throw new Error('the delayed request was never sent');
    return arrive();
  };
}

test('Recovery: a lookup is not safe while the first request is still on its way', async ({ connection, bookings, stored }) => {
  const data = newBooking();
  const arrive = delayNext(connection);
  await expect(connection.api.createBooking(data)).rejects.toThrow('got no response');
  expect(await stored(data.lastname), 'the lookup finds nothing').toEqual([]);
  expect((await bookings.submit(data)).status, 'so the client repeats the request').toBe(200);
  await arrive();
  expect(await stored(data.lastname), 'original and duplicate').toHaveLength(2);
});

test('Recovery: a delayed update overwrites a newer one', async ({ connection, bookings, api, token }) => {
  const { id, data } = await bookings.create();
  const auth: Auth = { type: 'token', token };
  const arrive = delayNext(connection);
  await expect(connection.api.updateBooking(id, { totalprice: 300 }, auth)).rejects.toThrow('got no response');
  expect((await api.updateBooking(id, { totalprice: 400 }, auth)).status).toBe(200);
  await expectStored(api, id, { ...data, totalprice: 400 });
  await arrive();
  await expectStored(api, id, { ...data, totalprice: 300 });
});

// --- Defects. The assertions describe the correct behaviour, so these tests fail until the fix. ---

// What axios sends by default. Browsers and jQuery send similar lists.
const LIST = { Accept: 'application/json, text/plain, */*' };
const isError = (status: number) => status >= 400;

test('BUG-010 an error for a creation means that nothing was stored', knownDefect('BUG-010', { behaviour: 'HTTP 418, 1 stored', failsWith: [messages.errorChangesNothing] }), async ({ api, stored }) => {
  const data = newBooking();
  const { status } = await api.createBooking(data, LIST);
  const ids = await stored(data.lastname);
  observe(`HTTP ${status}, ${ids.length} stored`);
  expect(ids.length, messages.errorChangesNothing).toBe(isError(status) ? 0 : 1);
});

for (const [name, method, status] of [['full', 'replaceBooking', 418], ['partial', 'updateBooking', 500]] as const) {
  const defect = knownDefect('BUG-010', { behaviour: `HTTP ${status}, booking changed`, failsWith: [messages.errorChangesNothing] });
  test(`BUG-010 an error for a ${name} update means that nothing was changed`, defect, async ({ api, bookings, token }) => {
    const { id, data } = await bookings.create();
    const changed = { ...data, totalprice: 999 };
    const result = await api[method](id, changed, { type: 'token', token }, LIST);
    const now = (await api.getBooking(id)).body;
    const outcome = differences(now, data).length === 0 ? 'unchanged' : differences(now, changed).length === 0 ? 'changed' : 'damaged';
    observe(`HTTP ${result.status}, booking ${outcome}`);
    expect(outcome, messages.errorChangesNothing).toBe(isError(result.status) ? 'unchanged' : 'changed');
  });
}

const duplicate = () => knownDefect('BUG-011', { behaviour: '2 stored', failsWith: [messages.oneBooking] });

test('BUG-011 a creation repeated with the same Idempotency-Key creates one booking', duplicate(), async ({ connection, stored }) => {
  const data = newBooking();
  const key = { 'Idempotency-Key': randomUUID() };
  await connection.interrupt('after', () => connection.api.createBooking(data, key));
  await connection.api.createBooking(data, key);
  const ids = await stored(data.lastname);
  observe(`${ids.length} stored`);
  expect(ids.length, messages.oneBooking).toBe(1);
});

test('BUG-011 simultaneous creations with the same Idempotency-Key create one booking', duplicate(), async ({ api, stored }) => {
  const data = newBooking();
  const key = { 'Idempotency-Key': randomUUID() };
  await Promise.all([api.createBooking(data, key), api.createBooking(data, key)]);
  const ids = await stored(data.lastname);
  observe(`${ids.length} stored`);
  expect(ids.length, messages.oneBooking).toBe(1);
});

test('BUG-012 an update for an old version of the booking is refused', knownDefect('BUG-012', { behaviour: 'HTTP 200, newer update lost', failsWith: [messages.newerKept] }), async ({ api, bookings, token }) => {
  const { id, data } = await bookings.create();
  const auth: Auth = { type: 'token', token };
  const { etag } = (await api.getBooking(id)).headers;
  expect(etag, 'setup: the API must send a version').toBeTruthy();
  const newer = { ...data, totalprice: 400 };
  expect((await api.replaceBooking(id, newer, auth)).status).toBe(200);

  const { status } = await api.replaceBooking(id, { ...data, totalprice: 300 }, auth, { 'If-Match': etag });
  const kept = differences((await api.getBooking(id)).body, newer).length === 0;
  observe(`HTTP ${status}, newer update ${kept ? 'kept' : 'lost'}`);
  expect(kept, messages.newerKept).toBe(true);
});

for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
  test(`BUG-013 ${method} for a deleted booking is answered with "not found"`, knownDefect('BUG-013', { behaviour: 'HTTP 405', failsWith: [messages.missing] }), async ({ api, bookings, token }) => {
    const { id, data } = await bookings.create();
    const auth: Auth = { type: 'token', token };
    expect((await api.deleteBooking(id, auth)).status).toBe(201);
    const { status } =
      method === 'PUT' ? await api.replaceBooking(id, data, auth)
      : method === 'PATCH' ? await api.updateBooking(id, { totalprice: 1 }, auth)
      : await api.deleteBooking(id, auth);
    observe(`HTTP ${status}`);
    expect([404, 410], messages.missing).toContain(status);
  });
}
