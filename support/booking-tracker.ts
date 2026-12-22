import { expect } from '@playwright/test';
import type { ApiResult, BookerClient } from '../api/booker-client';
import type { Auth, Booking } from '../api/types';
import { isOwnBooking, newBooking } from '../test-data/booking-factory';
import { ENVIRONMENT_PREFIX } from './environment-error';
import { CLEANUP_PREFIX } from './failure-class';

export type Ownership =
  | 'own' // created by this run
  | 'gone' // confirmed by a 404
  | 'foreign' // a readable booking of somebody else: the API reused the ID after a reset
  | 'unknown'; // the answer proves nothing: never delete, never ignore

/** Judges who owns a booking from the response of GET /booking/{id}. */
export function ownership({ status, body }: Pick<ApiResult, 'status' | 'body'>): Ownership {
  if (status === 404) return 'gone';
  const isBooking = body !== null && typeof body === 'object' && 'firstname' in body && 'lastname' in body;
  if (status !== 200 || !isBooking) return 'unknown';
  return isOwnBooking(body) ? 'own' : 'foreign';
}

/** Creates bookings and removes them after the test, also when the test failed. */
export class BookingTracker {
  private readonly ids = new Set<number>();

  /**
   * @param auth Must be a token issued before the bookings are created, not basic authentication. A
   * restarted server reuses the IDs but refuses old tokens, so cleanup cannot delete the booking of
   * another run, even if the restart happens between the ownership check and the deletion.
   */
  constructor(
    private readonly api: Pick<BookerClient, 'createBooking' | 'getBooking' | 'deleteBooking'>,
    private readonly auth: () => Auth,
  ) {}

  /** Creates a valid booking as test setup. */
  async create(overrides: Partial<Booking> = {}): Promise<{ id: number; data: Booking }> {
    const data = newBooking(overrides);
    const result = await this.submit(data);
    expect(result.status, 'setup: booking must be created').toBe(200);
    expect(Number.isInteger(result.body?.bookingid), 'setup: created booking must have an ID').toBe(true);
    return { id: result.body.bookingid, data };
  }

  /** Sends any payload and tracks the record if the API creates one, also when it should not. */
  async submit(data: unknown): Promise<ApiResult> {
    const result = await this.api.createBooking(data);
    if (Number.isInteger(result.body?.bookingid)) this.ids.add(result.body.bookingid);
    return result;
  }

  track(ids: number[]): void {
    ids.forEach((id) => this.ids.add(id));
  }

  /** Tries every booking, then throws if any of them could not be confirmed as removed. */
  async cleanUp(): Promise<void> {
    const problems: string[] = [];
    for (const id of this.ids) {
      try {
        const problem = await this.remove(id);
        if (problem) problems.push(problem);
      } catch (error) {
        problems.push((error as Error).message);
      }
    }
    if (problems.length === 0) return;
    // Reported as an environment failure only if nothing else went wrong.
    const onlyEnvironment = problems.every((p) => p.startsWith(ENVIRONMENT_PREFIX));
    throw new Error(onlyEnvironment ? problems[0] : `${CLEANUP_PREFIX} ${problems.join('; ')}`);
  }

  private async remove(id: number): Promise<string | undefined> {
    const found = await this.api.getBooking(id);
    const owner = ownership(found);
    if (owner === 'gone' || owner === 'foreign') return undefined;
    if (owner === 'unknown') {
      return `booking ${id} was not deleted because its ownership could not be verified (GET returned ${found.status})`;
    }
    const deletion = await this.api.deleteBooking(id, this.auth());
    const after = await this.api.getBooking(id);
    if (['gone', 'foreign'].includes(ownership(after))) return undefined;
    return `deletion of booking ${id} was not confirmed (DELETE returned ${deletion.status}, GET returned ${after.status})`;
  }
}
