import path from 'node:path';
import { defineConfig } from '@playwright/test';
// Also sets RUN_ID. A separate configuration, so that "npm test" and the CI regression never start a load test.
import { runDirectory } from './playwright.config';

export { runDirectory };

export default defineConfig({
  testDir: './performance',
  testMatch: '**/*.perf.spec.ts',
  outputDir: path.join(runDirectory, 'artifacts'),
  globalTeardown: './performance/write-summary.ts',
  forbidOnly: !!process.env.CI,
  workers: 1, // two measurements at the same time would influence each other
  fullyParallel: false,
  retries: 0, // a second attempt would hide a variation that belongs in the results
  timeout: 15 * 60_000,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(runDirectory, 'report') }],
    ['junit', { outputFile: path.join(runDirectory, 'junit.xml') }],
    ['./reporters/failure-class-reporter.ts', { outputDir: runDirectory }],
  ],
  projects: [
    { name: 'generator', testMatch: '**/generator.perf.spec.ts' },
    // Without a reliable generator the results would mean nothing, so these are skipped if it fails.
    { name: 'requirements', testMatch: '**/requirements.perf.spec.ts', dependencies: ['generator'] },
    { name: 'capacity', testMatch: '**/capacity.perf.spec.ts', dependencies: ['generator'] },
    { name: 'known-defects', testMatch: '**/known-defects.perf.spec.ts', dependencies: ['generator'] },
    { name: 'diagnosis', testMatch: '**/diagnosis.perf.spec.ts', dependencies: ['generator'] },
  ],
});
