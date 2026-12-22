import type { Booking } from '../api/types';
import { expectJson, expectStored, messages } from '../support/checks';
import { expect, test } from '../support/fixtures';
import { newBooking } from '../test-data/booking-factory';
import { knownDefect } from '../test-data/known-defects';

test('API-004 a valid booking is created, returned and stored', async ({ api, bookings }) => {
  const data = newBooking();
  const result = await bookings.submit(data);
  expect(result.status).toBe(200);
  expectJson(result);
  expect(Number.isInteger(result.body.bookingid) && result.body.bookingid > 0, 'ID must be a positive integer').toBe(true);
  expect(result.body.booking, 'response must repeat the submitted booking').toStrictEqual(data);
  await expectStored(api, result.body.bookingid, data);
});

test('API-004 identical bookings get different IDs and are both stored', async ({ api, bookings }) => {
  const data = newBooking();
  const first = await bookings.submit(data);
  const second = await bookings.submit(data);
  expect([first.status, second.status]).toEqual([200, 200]);
  expect(second.body.bookingid, 'IDs must be unique').not.toBe(first.body.bookingid);
  await expectStored(api, first.body.bookingid, data);
  await expectStored(api, second.body.bookingid, data);
});

/** Built for every test: a shared object would give parallel or repeated tests the same names. */
function withoutNeeds(): Booking {
  const { additionalneeds: _omitted, ...booking } = newBooking();
  return booking;
}

// toStrictEqual also compares data types: "250" or "true" as text would fail.
const readCases: [string, () => Booking][] = [
  ['deposit paid', () => newBooking({ depositpaid: true })],
  ['deposit not paid', () => newBooking({ depositpaid: false })],
  ['price zero', () => newBooking({ totalprice: 0 })],
  ['checkin and checkout on the same day', () => newBooking({ bookingdates: { checkin: '2031-03-10', checkout: '2031-03-10' } })],
  ['a leap day', () => newBooking({ bookingdates: { checkin: '2032-02-29', checkout: '2032-03-01' } })],
  ['accents and an apostrophe', () => newBooking({ additionalneeds: "Crème brûlée, O'Brien, 毛布" })],
  ['no additional needs', withoutNeeds],
];

for (const [name, build] of readCases) {
  test(`API-005 a booking with ${name} is retrieved with correct data and types`, async ({ api, bookings }) => {
    const data = build();
    const created = await bookings.submit(data);
    expect(created.status, 'booking must be created').toBe(200);
    await expectStored(api, created.body.bookingid, data);
  });
}

test('API-005 a decimal price is retrieved unchanged', knownDefect('BUG-008', { behaviour: 'stored totalprice = 99', failsWith: [messages.persisted] }), async ({ api, bookings }) => {
  const { id, data } = await bookings.create({ totalprice: 99.95 });
  await expectStored(api, id, data);
});

test('API-011 a nonexistent booking returns 404', async ({ api }) => {
  const result = await api.getBooking(2_000_000_000);
  expect(result.status).toBe(404);
  expect(result.body).toBe('Not Found');
});
