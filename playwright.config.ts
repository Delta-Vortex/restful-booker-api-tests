import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { isLocal } from './environment/target';

// Set once by the main process and inherited by its workers. Every run writes to a folder of its own:
// Playwright empties the output folder at the start, which would delete the files of another run.
process.env.RUN_ID ||= `${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}-${randomUUID().slice(0, 6)}`;
if (!/^[\w-]+$/.test(process.env.RUN_ID)) throw new Error('RUN_ID may only contain letters, digits, "-" and "_"');
export const runDirectory = path.join(__dirname, 'test-results', process.env.RUN_ID);

// Not set: environment/global-setup.ts starts a private server and sets it before the workers start.
const baseURL = process.env.API_BASE_URL;

export default defineConfig({
  testDir: './tests',
  outputDir: path.join(runDirectory, 'artifacts'),
  globalSetup: './environment/global-setup.ts',
  forbidOnly: !!process.env.CI,
  workers: baseURL && !isLocal(baseURL) ? 1 : 4, // a shared API gets one request at a time
  fullyParallel: true,
  retries: 0, // a flaky test must be visible, not hidden by a second attempt
  timeout: 60_000,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(runDirectory, 'report') }],
    ['junit', { outputFile: path.join(runDirectory, 'junit.xml') }],
    ['./reporters/failure-class-reporter.ts', { outputDir: runDirectory }],
  ],
  use: {
    baseURL,
    // Off on purpose: a trace stores request headers and bodies, including authentication tokens.
    // Failed tests attach a redacted request log instead (support/fixtures.ts).
    trace: 'off',
  },
  projects: [
    { name: 'unit', testMatch: '**/*.unit.spec.ts' },
    { name: 'preflight', testMatch: '**/preflight.setup.ts' },
    { name: 'api', testMatch: '**/*.api.spec.ts', dependencies: ['preflight'] },
    { name: 'integrity', testMatch: '**/*.integrity.spec.ts', dependencies: ['preflight'] },
    // The Chrome installed on this machine. GitHub's ubuntu-latest has one too.
    { name: 'browser', testMatch: '**/*.browser.spec.ts', use: { channel: 'chrome' } },
    { name: 'resilience', testMatch: '**/*.resilience.spec.ts' },
  ],
});
