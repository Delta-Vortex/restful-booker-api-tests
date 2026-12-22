import { once } from 'node:events';
import net from 'node:net';
import type { Auth } from '../api/types';
import { isLocal } from '../environment/target';
import { expectStored } from '../support/checks';
import { expect, test } from '../support/unreliable-connection';
import { newBooking } from '../test-data/booking-factory';

// What happens to a booking when the connection fails, and what a repeated request does then.
// These tests describe the application as it is. The retry rules in docs/RETRY-SAFETY.md depend on
// them: if one fails, review the rules.
test.skip(({ baseURL }) => !isLocal(baseURL!), 'failures are only caused on a local server');

const replacement = () => newBooking({ totalprice: 999, depositpaid: false, additionalneeds: 'Late checkout' });

test('Interrupted: a creation that did not arrive stores nothing, and a retry creates one booking', async ({ connection, bookings, stored, api }) => {
  const data = newBooking();
  await connection.interrupt('before', () => connection.api.createBooking(data));
  expect(await stored(data.lastname)).toEqual([]);

  const retry = await bookings.submit(data);
  expect(retry.status).toBe(200);
  expect(await stored(data.lastname)).toEqual([retry.body.bookingid]);
  await expectStored(api, retry.body.bookingid, data);
});

test('Interrupted: a creation without an answer is stored, and a retry creates a duplicate', async ({ connection, bookings, stored, api }) => {
  const data = newBooking();
  await connection.interrupt('after', () => connection.api.createBooking(data));
  const first = await stored(data.lastname);
  expect(first, 'the booking exists although the client got an error').toHaveLength(1);
  await expectStored(api, first[0], data);

  const retry = await bookings.submit(data);
  expect(await stored(data.lastname), 'original and duplicate').toEqual([first[0], retry.body.bookingid]);
  await expectStored(api, retry.body.bookingid, data);
});

test('Interrupted: a gateway timeout does not mean that the creation failed', async ({ connection, stored }) => {
  const data = newBooking();
  connection.failNext(async (_request, forward) => {
    await forward();
    return { status: 504, contentType: 'text/plain', body: 'Gateway Timeout' };
  });
  await expect(connection.api.createBooking(data)).rejects.toThrow('returned 504');
  expect(connection.processed).toEqual([200]);
  expect(await stored(data.lastname)).toHaveLength(1);
});

const updates = [
  ['full update', (data: object) => ({ ...data, ...replacement() }), 'replaceBooking'],
  ['partial update', () => ({ totalprice: 777 }), 'updateBooking'],
] as const;

for (const [name, change, method] of updates) {
  for (const point of ['before', 'after'] as const) {
    const [title, state] = point === 'before' ? ['that did not arrive', 'changes nothing'] : ['without an answer', 'is stored completely'];
    test(`Interrupted: a ${name} ${title} ${state}, and a retry is safe`, async ({ connection, bookings, api, token }) => {
      const { id, data } = await bookings.create();
      const auth: Auth = { type: 'token', token };
      const body = change(data);
      const changed = { ...data, ...body };

      await connection.interrupt(point, () => connection.api[method](id, body, auth));
      await expectStored(api, id, point === 'before' ? data : changed);

      expect((await api[method](id, body, auth)).status).toBe(200);
      await expectStored(api, id, changed);
    });
  }
}

test('Interrupted: a deletion that did not arrive changes nothing, and a retry deletes the booking', async ({ connection, bookings, api, token }) => {
  const { id, data } = await bookings.create();
  await connection.interrupt('before', () => connection.api.deleteBooking(id, { type: 'token', token }));
  await expectStored(api, id, data);
  expect((await api.deleteBooking(id, { type: 'token', token })).status).toBe(201);
  expect((await api.getBooking(id)).status).toBe(404);
});

test('Interrupted: a deletion without an answer is done, and a retry gets an error', async ({ connection, bookings, api, token }) => {
  const { id } = await bookings.create();
  const other = await bookings.create();
  await connection.interrupt('after', () => connection.api.deleteBooking(id, { type: 'token', token }));
  expect((await api.getBooking(id)).status).toBe(404);
  // The status itself is BUG-013. Important here: the client sees an error for a successful deletion.
  expect((await api.deleteBooking(id, { type: 'token', token })).status).toBeGreaterThanOrEqual(400);
  await expectStored(api, other.id, other.data);
});

// Without the proxy: the client itself disappears. This is how the application really behaves.
for (const complete of [true, false]) {
  test(`Interrupted: a client that leaves ${complete ? 'after sending the whole request still creates a booking' : 'in the middle of the request creates nothing'}`, async ({ baseURL, stored, api }) => {
    const data = newBooking();
    const body = JSON.stringify(data);
    const { hostname, port } = new URL(baseURL!);
    const socket = net.connect(Number(port), hostname);
    await once(socket, 'connect');
    const head = `POST /booking HTTP/1.1\r\nHost: ${hostname}\r\nAccept: application/json\r\nContent-Type: application/json\r\nContent-Length: ${body.length}\r\n\r\n`;
    await new Promise<void>((resolve) => socket.write(head + (complete ? body : body.slice(0, -1)), () => resolve()));
    socket.destroy(); // does not wait for an answer

    if (complete) await expect.poll(() => stored(data.lastname)).toHaveLength(1);
    const ids = await stored(data.lastname);
    expect(ids).toHaveLength(complete ? 1 : 0);
    if (complete) await expectStored(api, ids[0], data);
  });
}
