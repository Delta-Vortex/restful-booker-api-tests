import type { Booking } from '../api/types';
import { expectStored, findIds, messages, observe } from '../support/checks';
import { expect, test } from '../support/fixtures';
import { newBooking } from '../test-data/booking-factory';
import { knownDefect, type BugId } from '../test-data/known-defects';

const reversedDates = { checkin: '2031-03-15', checkout: '2031-03-10' };

/** Copy of a booking without one field, e.g. "totalprice" or "bookingdates.checkin". */
function without(booking: Booking, field: string): unknown {
  const copy = structuredClone(booking) as any;
  const [parent, child] = field.split('.');
  if (child) delete copy[parent][child];
  else delete copy[parent];
  return copy;
}

const accepted = { behaviour: 'HTTP 200, 1 record stored', failsWith: [messages.rejected, messages.notStored] };
const serverError = { behaviour: 'HTTP 500, 0 records stored', failsWith: [messages.rejected] };

const requiredFields = ['firstname', 'lastname', 'totalprice', 'depositpaid', 'bookingdates', 'bookingdates.checkin', 'bookingdates.checkout'];

const invalidBookings: [string, BugId, (valid: Booking) => unknown][] = [
  ['empty first name', 'BUG-001', (b) => ({ ...b, firstname: '' })],
  ['empty last name', 'BUG-001', (b) => ({ ...b, lastname: '' })],
  ['first name of only spaces', 'BUG-001', (b) => ({ ...b, firstname: '   ' })],
  ...requiredFields.map((f): [string, BugId, (valid: Booking) => unknown] => [`missing ${f}`, 'BUG-002', (b) => without(b, f)]),
  ['negative price', 'BUG-003', (b) => ({ ...b, totalprice: -1 })],
  ['checkout before checkin', 'BUG-004', (b) => ({ ...b, bookingdates: reversedDates })],
];

for (const [name, bug, invalidate] of invalidBookings) {
  test(`API-012 a booking with ${name} is rejected and not stored`, knownDefect(bug, bug === 'BUG-002' ? serverError : accepted), async ({ api, bookings }) => {
    const valid = newBooking();
    const result = await bookings.submit(invalidate(valid));
    // Soft, so that a wrong status does not hide whether a record was created.
    expect.soft(Math.floor(result.status / 100), messages.rejected).toBe(4);

    // Only one field is invalid, so one of the two unique names still finds a wrongly stored record.
    const filter = name.includes('last name') || name.includes('lastname') ? { firstname: valid.firstname } : { lastname: valid.lastname };
    const stored = await findIds(api, filter);
    bookings.track(stored);
    observe(`HTTP ${result.status}, ${stored.length} ${stored.length === 1 ? 'record' : 'records'} stored`);
    expect(stored, messages.notStored).toEqual([]);
  });
}

// API-012 covers creation only, so accepting an invalid update is recorded as an observation.
// The test itself requires that the answer is honest: refused means unchanged, accepted means stored.
const invalidUpdates: [string, Partial<Booking>][] = [
  ['a negative price', { totalprice: -1 }],
  ['checkout before checkin', { bookingdates: reversedDates }],
];

for (const [name, change] of invalidUpdates) {
  for (const method of ['PUT', 'PATCH'] as const) {
    test(`Observation: ${method} with ${name} leaves stored data in line with the response`, async ({ api, bookings, token }, testInfo) => {
      const { id, data } = await bookings.create();
      const auth = { type: 'token', token } as const;
      const result = method === 'PUT' ? await api.replaceBooking(id, { ...data, ...change }, auth) : await api.updateBooking(id, change, auth);
      testInfo.annotations.push({ type: 'observation', description: `Invalid update answered with HTTP ${result.status}` });
      expect(result.status, 'update must not cause a server error').toBeLessThan(500);
      await expectStored(api, id, result.status < 300 ? { ...data, ...change } : data);
    });
  }
}

test('Observation: PUT with a missing required field is refused and changes nothing', async ({ api, bookings, token }) => {
  const { id, data } = await bookings.create();
  const result = await api.replaceBooking(id, without({ ...data, totalprice: 1 }, 'lastname'), { type: 'token', token });
  expect(result.status).toBe(400);
  await expectStored(api, id, data);
});
