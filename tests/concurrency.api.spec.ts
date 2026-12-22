import { isLocal } from '../environment/target';
import { expectStored } from '../support/checks';
import { expect, test } from '../support/fixtures';
import { newBooking } from '../test-data/booking-factory';

// The application keeps the body of the current request in variables shared by all requests
// (newBooking and updatedBooking in routes/index.js). These tests fail if requests start to mix.
test.skip(({ baseURL }) => !isLocal(baseURL!), 'simultaneous requests are only sent to a local server');

const REQUESTS = 25;
const different = () => Array.from({ length: REQUESTS }, (_, i) => newBooking({ totalprice: i, additionalneeds: 'x'.repeat((i % 5) * 4_000) }));

test('Concurrency: simultaneous creations get their own ID and data', async ({ api, bookings }) => {
  const data = different();
  const results = await Promise.all(data.map((booking) => bookings.submit(booking)));
  expect(results.map((r) => r.status)).toEqual(data.map(() => 200));
  expect(results.map((r) => r.body.booking), 'every response must repeat its own booking').toStrictEqual(data);
  expect(new Set(results.map((r) => r.body.bookingid)).size, 'IDs must be unique').toBe(REQUESTS);
  await Promise.all(results.map((r, i) => expectStored(api, r.body.bookingid, data[i])));
});

test('Concurrency: simultaneous full updates do not mix their data', async ({ api, bookings, token }) => {
  const created = await Promise.all(different().map(() => bookings.create()));
  const data = different();
  const results = await Promise.all(created.map(({ id }, i) => api.replaceBooking(id, data[i], { type: 'token', token })));
  expect(results.map((r) => r.body), 'every response must show its own update').toStrictEqual(data);
  await Promise.all(created.map(({ id }, i) => expectStored(api, id, data[i])));
});

test('Concurrency: simultaneous partial updates of one booking are all kept', async ({ api, bookings, token }) => {
  const { id, data } = await bookings.create();
  const changes = [{ totalprice: 555 }, { depositpaid: false }, { additionalneeds: 'Dinner' }];
  const results = await Promise.all(changes.map((change) => api.updateBooking(id, change, { type: 'token', token })));
  expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
  await expectStored(api, id, Object.assign({}, data, ...changes));
});
