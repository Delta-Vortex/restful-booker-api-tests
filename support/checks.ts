import { expect, test } from '@playwright/test';
import type { ApiResult, BookerClient } from '../api/booker-client';
import type { Booking, BookingFilter } from '../api/types';
import { OBSERVED_ANNOTATION } from './failure-class';

/** Messages of the checks that known defects are matched against (test-data/known-defects.ts). */
export const messages = {
  persisted: 'stored booking must match the expected data',
  rejected: 'invalid booking must be rejected with a client error (4xx)',
  notStored: 'no record may be created',
  filter: 'filter must return exactly the matching booking',
  errorChangesNothing: 'an error response must mean that nothing was changed',
  oneBooking: 'one submission must create one booking, also when it is repeated',
  originalReturned: 'a repeated submission must return the original booking',
  keyReused: 'a key that was used for other data must be refused with 422',
  outdatedRefused: 'a request for an old version must be refused with 412',
  newerKept: 'a repeated update must not overwrite a newer one',
  unrelated: 'a request must not affect the booking of another guest',
  identity: 'every booking must keep its own ID',
  missing: 'a booking that no longer exists must be answered with 404 or 410',
};

/** Records what the API really did, so a known defect is recognised by its behaviour. */
export function observe(behaviour: string): void {
  test.info().annotations.push({ type: OBSERVED_ANNOTATION, description: behaviour });
}

/** Lists every field that differs, with its actual value, e.g. `totalprice = 99`. */
export function differences(actual: unknown, expected: unknown, path = ''): string[] {
  const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';
  if (isObject(actual) && isObject(expected)) {
    const keys = [...new Set([...Object.keys(expected), ...Object.keys(actual)])];
    return keys.flatMap((key) => differences(actual[key], expected[key], path ? `${path}.${key}` : key));
  }
  return Object.is(actual, expected) ? [] : [`${path || 'body'} = ${JSON.stringify(actual) ?? 'missing'}`];
}

export function expectJson(result: ApiResult): void {
  expect(result.headers['content-type'], 'response must be JSON').toMatch(/^application\/json\b/);
}

/** Reads the booking with a separate request and compares every field, including data types. */
export async function expectStored(api: BookerClient, id: number, expected: Booking): Promise<void> {
  const result = await api.getBooking(id);
  expect(result.status, 'booking must be retrievable').toBe(200);
  expectJson(result);
  const wrong = differences(result.body, expected);
  if (wrong.length > 0) observe(`stored ${wrong.join(', ')}`);
  expect(result.body, messages.persisted).toStrictEqual(expected);
}

export async function findIds(api: BookerClient, filter: BookingFilter): Promise<number[]> {
  const result = await api.listBookings(filter);
  expect(result.status, 'booking list must be returned').toBe(200);
  expectJson(result);
  expect(Array.isArray(result.body), 'booking list must be an array').toBe(true);
  return result.body.map((entry: { bookingid: number }) => entry.bookingid);
}
