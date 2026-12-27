import { expect, test } from '@playwright/test';
import { HIGH_VOLUME, measureStub, meetsLimits, QUICK, saveResult } from './harness';
import { SLOW_BY } from './stub-server.ts';

// The load generator against prepared answers. What it measures here is its own share of every result.

const seconds = QUICK ? 5 : 30;

test('Generator: adds almost no time at the required load', async () => {
  const result = await measureStub('generator-30', HIGH_VOLUME, { rate: 30, seconds, warmupSeconds: 5 });
  saveResult('generator-30', result);
  expect(result.failures, 'failed requests').toBe(0);
  expect(result.incorrect, 'incorrect answers').toBe(0);
  expect(result.search.p95, 'search p95 without the API (ms)').toBeLessThan(25); // 5% of the limit
  expect(result.booking.p95, 'booking p95 without the API (ms)').toBeLessThan(12.5);
});

test('Generator: highest rate it can send itself', async () => {
  const results = [];
  for (const rate of [240, 480, 960, 1440, 1920, 2400]) {
    const result = await measureStub(`generator-${rate}`, HIGH_VOLUME, { rate, seconds: QUICK ? 5 : 15, warmupSeconds: 3 });
    results.push(result);
    if (!meetsLimits(result)) break;
  }
  saveResult('generator-ramp', results);
  // The capacity test states for each step whether the generator kept up. This is only the minimum.
  expect(results[0] && meetsLimits(results[0]), '240 requests per second without the API').toBe(true);
});

// Every tenth answer is bad. A check that cannot fail would prove nothing.
const load = { rate: 50, seconds: 5, warmupSeconds: 1 };

test('Generator: slow answers are noticed', async () => {
  const result = await measureStub('fault-slow', 1_000, load, 'slow');
  expect(result.search.p95).toBeGreaterThanOrEqual(SLOW_BY - 1);
  expect(result.booking.p95).toBeGreaterThanOrEqual(SLOW_BY - 1);
  expect(meetsLimits(result)).toBe(false);
});

test('Generator: failed requests are noticed', async () => {
  const result = await measureStub('fault-error', 1_000, load, 'error');
  expect(result.failurePercent).toBeCloseTo(10, 0);
  expect(result.failureReasons).toEqual({ 'HTTP 500': result.failures });
  expect(meetsLimits(result)).toBe(false);
});

test('Generator: answers with wrong data are noticed', async () => {
  const result = await measureStub('fault-wrong', 1_000, load, 'wrong');
  expect(result.incorrect).toBeGreaterThanOrEqual(20);
  expect(result.failureReasons).toEqual({ 'wrong data': result.incorrect });
  expect(result.knownDefects).toEqual({});
  expect(meetsLimits(result)).toBe(false);
});
