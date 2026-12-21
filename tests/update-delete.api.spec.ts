import type { Auth, Booking } from '../api/types';
import { expectJson, expectStored, findIds, messages } from '../support/checks';
import { expect, test } from '../support/fixtures';
import { newBooking } from '../test-data/booking-factory';
import { knownDefect } from '../test-data/known-defects';

const replacement = () =>
  newBooking({ totalprice: 999, depositpaid: false, bookingdates: { checkin: '2032-06-01', checkout: '2032-06-09' }, additionalneeds: 'Late checkout' });

test('API-007 a full update with a token replaces every field', async ({ api, bookings, token }) => {
  const { id } = await bookings.create();
  const data = replacement();
  const result = await api.replaceBooking(id, data, { type: 'token', token });
  expect(result.status).toBe(200);
  expectJson(result);
  expect(result.body, 'response must show the new data').toStrictEqual(data);
  await expectStored(api, id, data);
});

test('API-007 a full update with basic authentication is stored', async ({ api, bookings }) => {
  const { id } = await bookings.create();
  const data = replacement();
  expect((await api.replaceBooking(id, data, { type: 'basic' })).status).toBe(200);
  await expectStored(api, id, data);
});

test('API-007 a full update does not change another booking', async ({ api, bookings, token }) => {
  const target = await bookings.create();
  const other = await bookings.create();
  const data = replacement();
  expect((await api.replaceBooking(target.id, data, { type: 'token', token })).status).toBe(200);
  await expectStored(api, target.id, data);
  await expectStored(api, other.id, other.data);
});

const partialUpdates: [string, Partial<Booking>][] = [
  ['price', { totalprice: 777 }],
  ['deposit', { depositpaid: false }],
  ['additional needs', { additionalneeds: 'Dinner' }],
  ['both dates', { bookingdates: { checkin: '2032-01-05', checkout: '2032-01-08' } }],
];

for (const [name, change] of partialUpdates) {
  test(`API-008 a partial update of ${name} keeps the other fields`, async ({ api, bookings, token }) => {
    const { id, data } = await bookings.create();
    const result = await api.updateBooking(id, change, { type: 'token', token });
    expect(result.status).toBe(200);
    expect(result.body, 'response must show the merged data').toStrictEqual({ ...data, ...change });
    await expectStored(api, id, { ...data, ...change });
  });
}

test('API-008 a partial update of the names keeps the other fields', async ({ api, bookings, token }) => {
  const { id, data } = await bookings.create();
  const { firstname, lastname } = newBooking();
  expect((await api.updateBooking(id, { firstname, lastname }, { type: 'token', token })).status).toBe(200);
  await expectStored(api, id, { ...data, firstname, lastname });
});

for (const [field, other] of [['checkin', 'checkout'], ['checkout', 'checkin']] as const) {
  const defect = knownDefect('BUG-005', { behaviour: `stored bookingdates.${other} = "0NaN-aN-aN"`, failsWith: [messages.persisted] });
  test(`API-008 a partial update of only ${field} keeps the other date`, defect, async ({ api, bookings, token }) => {
    const { id, data } = await bookings.create();
    const change = { [field]: '2031-03-12' };
    expect((await api.updateBooking(id, { bookingdates: change }, { type: 'token', token })).status).toBe(200);
    await expectStored(api, id, { ...data, bookingdates: { ...data.bookingdates, ...change } });
  });
}

test('API-009 a deleted booking can no longer be retrieved or found', async ({ api, bookings, token }) => {
  const { id, data } = await bookings.create();
  const other = await bookings.create();
  const result = await api.deleteBooking(id, { type: 'token', token });
  expect(result.status, 'documented status is 201').toBe(201);
  expect((await api.getBooking(id)).status, 'deleted booking must be gone').toBe(404);
  expect(await findIds(api, { lastname: data.lastname }), 'deleted booking must not be listed').toEqual([]);
  await expectStored(api, other.id, other.data);
});

const badAuth: [string, Auth][] = [
  ['without credentials', { type: 'none' }],
  ['with an invalid token', { type: 'token', token: 'invalid-token' }],
];

for (const [name, auth] of badAuth) {
  for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
    test(`API-010 ${method} ${name} is rejected and changes nothing`, async ({ api, bookings }) => {
      const { id, data } = await bookings.create();
      const result =
        method === 'PUT' ? await api.replaceBooking(id, replacement(), auth)
        : method === 'PATCH' ? await api.updateBooking(id, { totalprice: 1 }, auth)
        : await api.deleteBooking(id, auth);
      expect.soft([401, 403], 'request must be refused as unauthorized').toContain(result.status);
      await expectStored(api, id, data);
    });
  }
}
