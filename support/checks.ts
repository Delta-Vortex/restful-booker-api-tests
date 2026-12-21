import { expect } from '@playwright/test';
import type { ApiResult, BookerClient } from '../api/booker-client';
import type { Booking, BookingFilter } from '../api/types';

/** First-assertion messages that known defects are matched against (test-data/known-defects.ts). */
export const messages = {
  persisted: 'stored booking must match the expected data',
  rejected: 'invalid booking must be rejected with a client error (4xx)',
  filter: 'filter must return exactly the matching booking',
};

export function expectJson(result: ApiResult): void {
  expect(result.headers['content-type'], 'response must be JSON').toMatch(/^application\/json\b/);
}

/** Reads the booking with a separate request and compares every field, including data types. */
export async function expectStored(api: BookerClient, id: number, expected: Booking): Promise<void> {
  const result = await api.getBooking(id);
  expect(result.status, 'booking must be retrievable').toBe(200);
  expectJson(result);
  expect(result.body, messages.persisted).toStrictEqual(expected);
}

export async function findIds(api: BookerClient, filter: BookingFilter): Promise<number[]> {
  const result = await api.listBookings(filter);
  expect(result.status, 'booking list must be returned').toBe(200);
  expectJson(result);
  expect(Array.isArray(result.body), 'booking list must be an array').toBe(true);
  return result.body.map((entry: { bookingid: number }) => entry.bookingid);
}
