import { expect, test } from '@playwright/test';
import type { ApiResult } from '../api/booker-client';
import { BookingTracker, ownership } from '../support/booking-tracker';
import { EnvironmentError } from '../support/environment-error';
import { newBooking } from '../test-data/booking-factory';

const answer = (status: number, body: unknown = ''): ApiResult => ({ status, body, headers: {} });
const own = answer(200, newBooking());
const foreign = answer(200, { ...newBooking(), firstname: 'Sally', lastname: 'Brown' });

/** Tracker on a fake API. Each booking ID has its list of answers to GET, used in order. */
function setup(answers: Record<number, (ApiResult | Error)[]>) {
  const deleted: number[] = [];
  const tracker = new BookingTracker({
    createBooking: async () => answer(500),
    getBooking: async (id) => {
      const next = answers[id].shift()!;
      if (next instanceof Error) throw next;
      return next;
    },
    deleteBooking: async (id) => {
      deleted.push(id);
      return answer(201);
    },
  }, () => ({ type: 'token', token: 'test' }));
  tracker.track(Object.keys(answers).map(Number));
  return { tracker, deleted };
}

test('ownership is only decided by a clear answer', () => {
  expect(ownership(own)).toBe('own');
  expect(ownership(foreign)).toBe('foreign');
  expect(ownership(answer(404, 'Not Found'))).toBe('gone');
  for (const unclear of [answer(500, 'Internal Server Error'), answer(403), answer(418), answer(200, 'text'), answer(200, null), answer(200, {}), answer(500, own.body)]) {
    expect(ownership(unclear), JSON.stringify(unclear)).toBe('unknown');
  }
});

test('cleanup deletes own bookings and accepts missing and foreign ones', async () => {
  const { tracker, deleted } = setup({ 1: [own, answer(404)], 2: [answer(404)], 3: [foreign] });
  await tracker.cleanUp();
  expect(deleted).toEqual([1]);
});

for (const [name, unclear] of [['HTTP 500', answer(500)], ['an unreadable body', answer(200, 'text')]] as const) {
  test(`cleanup reports ${name} at the ownership check and does not delete`, async () => {
    const { tracker, deleted } = setup({ 1: [unclear], 2: [own, answer(404)] });
    await expect(tracker.cleanUp()).rejects.toThrow(/^cleanup failed: booking 1 was not deleted because its ownership could not be verified/);
    expect(deleted, 'other bookings are still cleaned up').toEqual([2]);
  });
}

test('cleanup reports a deletion that is not confirmed', async () => {
  const { tracker } = setup({ 1: [own, own], 2: [own, answer(500)] });
  await expect(tracker.cleanUp()).rejects.toThrow(/^cleanup failed: deletion of booking 1 .*GET returned 200.*deletion of booking 2 .*GET returned 500/);
});

test('cleanup reports an unreachable API as environment, unless something else failed too', async () => {
  const unreachable = new EnvironmentError('GET got no response');
  const only = setup({ 1: [unreachable] });
  await expect(only.tracker.cleanUp()).rejects.toThrow(/^ENVIRONMENT:/);
  expect(only.deleted).toEqual([]);
  await expect(setup({ 1: [unreachable], 2: [answer(500)] }).tracker.cleanUp()).rejects.toThrow(/^cleanup failed:/);
});
