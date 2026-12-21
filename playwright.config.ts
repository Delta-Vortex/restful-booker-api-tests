import { defineConfig } from '@playwright/test';

export const DEFAULT_BASE_URL = 'https://restful-booker.herokuapp.com';

export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  workers: 1, // shared public API: one request at a time
  fullyParallel: false,
  retries: 0, // a flaky test must be visible, not hidden by a second attempt
  timeout: 60_000,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
    ['./reporters/failure-class-reporter.ts', { outputFile: 'test-results/summary.md' }],
  ],
  use: {
    baseURL: process.env.API_BASE_URL || DEFAULT_BASE_URL,
    // Off on purpose: a trace stores request headers and bodies, including authentication tokens.
    // Failed tests attach a redacted request log instead (support/fixtures.ts).
    trace: 'off',
  },
  projects: [
    { name: 'unit', testMatch: '**/*.unit.spec.ts' },
    { name: 'preflight', testMatch: '**/preflight.setup.ts' },
    { name: 'api', testMatch: '**/*.api.spec.ts', dependencies: ['preflight'] },
  ],
});
