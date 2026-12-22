import { test as base, expect } from '@playwright/test';
import { BookerClient, credentials } from '../api/booker-client';
import { BookingTracker } from './booking-tracker';
import { RESET_ANNOTATION, RESET_NOTICE_ANNOTATION } from './failure-class';
import { ResetSentinel } from './reset-sentinel';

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
      if (await sentinel.ensure()) {
        testInfo.annotations.push({ type: RESET_NOTICE_ANNOTATION, description: 'The server lost its data before this test.' });
      }
      await use();
      if (testInfo.errors.length > 0 && (await sentinel.wasReset())) {
        testInfo.annotations.push({ type: RESET_ANNOTATION, description: 'The server lost its data during this test. Run it again.' });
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

  bookings: async ({ api, sentinel }, use) => {
    const tracker = new BookingTracker(api, () => sentinel.auth);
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
