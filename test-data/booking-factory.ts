import { randomUUID } from 'node:crypto';
import type { Booking } from '../api/types';

/** Every name this suite creates starts with this marker. Cleanup deletes marked bookings only. */
const RUN_MARKER = `Qa6x${randomUUID().slice(0, 8)}`;

export const uniqueName = (): string => `${RUN_MARKER}n${randomUUID().slice(0, 8)}`;

/** True if this run created the booking. IDs are not enough: the API may reuse them after a reset. */
export function isOwnBooking(booking: Partial<Booking> | undefined): boolean {
  return [booking?.firstname, booking?.lastname].some((name) => typeof name === 'string' && name.startsWith(RUN_MARKER));
}

/** A valid booking with unique names. */
export function newBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    firstname: uniqueName(),
    lastname: uniqueName(),
    totalprice: 250,
    depositpaid: true,
    bookingdates: { checkin: '2031-03-10', checkout: '2031-03-15' },
    additionalneeds: 'Breakfast',
    ...overrides,
  };
}
