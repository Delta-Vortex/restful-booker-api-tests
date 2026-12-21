import { findIds, messages, observe } from '../support/checks';
import { expect, test } from '../support/fixtures';
import { uniqueName } from '../test-data/booking-factory';
import { knownDefect } from '../test-data/known-defects';

test('API-006 first name filter returns only the matching booking', async ({ api, bookings }) => {
  const lastname = uniqueName();
  const match = await bookings.create({ lastname });
  await bookings.create({ lastname });
  expect(await findIds(api, { firstname: match.data.firstname }), messages.filter).toEqual([match.id]);
});

test('API-006 last name filter returns only the matching booking', async ({ api, bookings }) => {
  const firstname = uniqueName();
  const match = await bookings.create({ firstname });
  await bookings.create({ firstname });
  expect(await findIds(api, { lastname: match.data.lastname }), messages.filter).toEqual([match.id]);
});

test('API-006 first and last name filters must both match', async ({ api, bookings }) => {
  const match = await bookings.create();
  await bookings.create({ firstname: match.data.firstname });
  await bookings.create({ lastname: match.data.lastname });
  const { firstname, lastname } = match.data;
  expect(await findIds(api, { firstname, lastname }), messages.filter).toEqual([match.id]);
});

test('API-006 a name that does not exist returns an empty list', async ({ api, bookings }) => {
  await bookings.create();
  expect(await findIds(api, { firstname: uniqueName() })).toEqual([]);
});

// Date filters are combined with a unique last name, so bookings of other users cannot interfere.
// Expected behaviour (API documentation): checkin / checkout greater than or equal to the given date.
const early = { checkin: '2031-03-10', checkout: '2031-03-15' };
const late = { checkin: '2031-03-20', checkout: '2031-03-25' };

function observeFound(found: number[], names: Record<string, number>): void {
  const nameOf = (id: number) => Object.keys(names).find((name) => names[name] === id) ?? 'an unknown booking';
  observe(`returned ${found.map(nameOf).join(' and ') || 'no booking'}`);
}

test('API-006 checkin filter returns later checkins and excludes earlier ones', async ({ api, bookings }) => {
  const lastname = uniqueName();
  await bookings.create({ lastname, bookingdates: early });
  const match = await bookings.create({ lastname, bookingdates: late });
  expect(await findIds(api, { lastname, checkin: '2031-03-15' }), messages.filter).toEqual([match.id]);
});

test('API-006 checkin filter includes the exact date', knownDefect('BUG-006', { behaviour: 'returned no booking', failsWith: [messages.filter] }), async ({ api, bookings }) => {
  const lastname = uniqueName();
  const excluded = await bookings.create({ lastname, bookingdates: early });
  const match = await bookings.create({ lastname, bookingdates: late });
  const found = await findIds(api, { lastname, checkin: late.checkin });
  observeFound(found, { 'the earlier booking': excluded.id, 'the later booking': match.id });
  expect(found, messages.filter).toEqual([match.id]);
});

test('API-006 checkout filter returns later checkouts and excludes earlier ones', knownDefect('BUG-007', { behaviour: 'returned the earlier booking', failsWith: [messages.filter] }), async ({ api, bookings }) => {
  const lastname = uniqueName();
  const excluded = await bookings.create({ lastname, bookingdates: early });
  const match = await bookings.create({ lastname, bookingdates: late });
  const found = await findIds(api, { lastname, checkout: '2031-03-20' });
  observeFound(found, { 'the earlier booking': excluded.id, 'the later booking': match.id });
  expect(found, messages.filter).toEqual([match.id]);
});
