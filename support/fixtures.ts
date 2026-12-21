import { test as base, expect } from '@playwright/test';
import { BookerClient, credentials } from '../api/booker-client';
import type { Booking } from '../api/types';
import { isOwnBooking, newBooking } from '../test-data/booking-factory';
import { ENVIRONMENT_PREFIX } from './environment-error';
import { CLEANUP_PREFIX, RESET_ANNOTATION } from './failure-class';

/** Creates bookings and removes them after the test, also when the test failed. */
export class BookingTracker {
  private readonly ids = new Set<number>();

  constructor(private readonly api: BookerClient) {}

  /** Creates a valid booking as test setup. */
  async create(overrides: Partial<Booking> = {}): Promise<{ id: number; data: Booking }> {
    const data = newBooking(overrides);
    const result = await this.submit(data);
    expect(result.status, 'setup: booking must be created').toBe(200);
    expect(Number.isInteger(result.body?.bookingid), 'setup: created booking must have an ID').toBe(true);
    return { id: result.body.bookingid, data };
  }

  /** Sends any payload and tracks the record if the API creates one, also when it should not. */
  async submit(data: unknown) {
    const result = await this.api.createBooking(data);
    if (Number.isInteger(result.body?.bookingid)) this.ids.add(result.body.bookingid);
    return result;
  }

  track(ids: number[]): void {
    ids.forEach((id) => this.ids.add(id));
  }

  async cleanUp(): Promise<void> {
    const problems: string[] = [];
    for (const id of this.ids) {
      try {
        const { status, body } = await this.api.getBooking(id);
        // Already deleted by the test, or the ID now belongs to somebody else after a reset.
        if (status === 404 || !isOwnBooking(body)) continue;
        await this.api.deleteBooking(id, { type: 'basic' });
        const after = await this.api.getBooking(id);
        if (after.status !== 404) problems.push(`booking ${id} still exists (GET returned ${after.status})`);
      } catch (error) {
        problems.push((error as Error).message);
      }
    }
    // An unreachable API explains a failed cleanup, so it is reported as the cause.
    const environment = problems.find((p) => p.startsWith(ENVIRONMENT_PREFIX));
    if (problems.length > 0) throw new Error(environment ?? `${CLEANUP_PREFIX} ${problems.join('; ')}`);
  }
}

/**
 * A booking no test touches. If it disappears while a test runs, the shared server was reset,
 * so a failure of that test says nothing about the application.
 */
class ResetSentinel {
  private current?: { id: number; tracker: BookingTracker };

  constructor(private readonly api: BookerClient) {}

  async exists(): Promise<boolean> {
    if (!this.current) return false;
    const { status, body } = await this.api.getBooking(this.current.id);
    return status === 200 && isOwnBooking(body);
  }

  async ensure(): Promise<void> {
    if (await this.exists()) return;
    const tracker = new BookingTracker(this.api);
    this.current = { id: (await tracker.create()).id, tracker };
  }

  async dispose(): Promise<void> {
    await this.current?.tracker.cleanUp();
  }
}

interface TestFixtures {
  api: BookerClient;
  bookings: BookingTracker;
  /** Fresh token for one test. Never print it or pass it to expect(). */
  token: string;
  resetCheck: void;
}

export const test = base.extend<TestFixtures, { sentinel: ResetSentinel }>({
  sentinel: [
    async ({ playwright }, use, workerInfo) => {
      const context = await playwright.request.newContext({ baseURL: workerInfo.project.use.baseURL });
      const sentinel = new ResetSentinel(new BookerClient(context));
      await use(sentinel);
      await sentinel.dispose();
      await context.dispose();
    },
    { scope: 'worker' },
  ],

  resetCheck: [
    async ({ sentinel }, use, testInfo) => {
      await sentinel.ensure();
      await use();
      if (testInfo.errors.length > 0 && !(await sentinel.exists())) {
        testInfo.annotations.push({ type: RESET_ANNOTATION, description: 'The shared server lost its data during this test. Run it again.' });
      }
    },
    { auto: true },
  ],

  api: async ({ request }, use, testInfo) => {
    const api = new BookerClient(request);
    await use(api);
    if (testInfo.errors.length > 0) {
      await testInfo.attach('api-requests (tokens removed)', { body: JSON.stringify(api.log, null, 2), contentType: 'application/json' });
    }
  },

  bookings: async ({ api }, use) => {
    const tracker = new BookingTracker(api);
    await use(tracker);
    await tracker.cleanUp();
  },

  token: async ({ api }, use) => {
    const { status, body } = await api.createToken(credentials);
    expect(status, 'setup: authentication must succeed').toBe(200);
    expect(typeof body?.token, 'setup: authentication must return a token').toBe('string');
    await use(body.token);
  },
});

export { expect };
