import { test as base, expect } from '@playwright/test';
import { BookerClient, credentials } from '../api/booker-client';
import { BookingTracker, ownership } from './booking-tracker';
import { RESET_ANNOTATION } from './failure-class';

/**
 * A booking no test touches. If it disappears while a test runs, the shared server was reset,
 * so a failure of that test says nothing about the application.
 */
class ResetSentinel {
  private readonly tracker: BookingTracker;
  private id?: number;

  constructor(private readonly api: BookerClient) {
    this.tracker = new BookingTracker(api);
  }

  /** Makes sure the booking exists before a test. Earlier ones stay tracked until dispose(). */
  async ensure(): Promise<void> {
    if (this.id !== undefined && ownership(await this.api.getBooking(this.id)) === 'own') return;
    this.id = (await this.tracker.create()).id;
  }

  /** True only if the booking is proven to be gone. A failed request is not a reset. */
  async wasReset(): Promise<boolean> {
    if (this.id === undefined) return false;
    const owner = ownership(await this.api.getBooking(this.id));
    return owner === 'gone' || owner === 'foreign';
  }

  dispose = () => this.tracker.cleanUp();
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
      if (testInfo.errors.length > 0 && (await sentinel.wasReset())) {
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
