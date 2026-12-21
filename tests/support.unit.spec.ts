import { expect, test } from '@playwright/test';
import { classifyFailure, headline } from '../support/failure-class';
import { redact } from '../support/redact';
import { isOwnBooking, newBooking } from '../test-data/booking-factory';

const assertion = (message: string) => `Error: ${message}\n\n\u001b[2mexpect(\u001b[22mreceived\u001b[2m).\u001b[22mtoBe(expected)`;

test('redact masks secrets at any depth and keeps other data', () => {
  const input = { Cookie: 'token=abc', Authorization: 'Basic abc', data: [{ token: 'abc', firstname: 'Ann' }], password: 'abc' };
  expect(redact(input)).toEqual({ Cookie: '***', Authorization: '***', data: [{ token: '***', firstname: 'Ann' }], password: '***' });
  expect(input.password).toBe('abc');
});

test('only bookings of this run count as own', () => {
  expect(isOwnBooking(newBooking())).toBe(true);
  expect(isOwnBooking({ ...newBooking(), firstname: '' })).toBe(true);
  expect(isOwnBooking({ firstname: 'Sally', lastname: 'Brown' })).toBe(false);
  expect(isOwnBooking(undefined)).toBe(false);
});

test('failures are classified by their cause', () => {
  const failsWith = 'registered message';
  const none = { resetDetected: false };
  expect(classifyFailure([assertion(failsWith)], { ...none, failsWith })).toBe('known defect');
  expect(classifyFailure([assertion('other message')], { ...none, failsWith })).toBe('new failure');
  expect(classifyFailure([assertion('other message')], none)).toBe('new failure');
  expect(classifyFailure(['EnvironmentError: ENVIRONMENT: GET /ping got no response'], { ...none, failsWith })).toBe('environment');
  expect(classifyFailure([assertion(failsWith)], { resetDetected: true, failsWith })).toBe('environment');
  expect(classifyFailure(['TypeError: x is undefined'], { ...none, failsWith })).toBe('automation');
  expect(classifyFailure(['Test timeout of 60000ms exceeded.'], none)).toBe('automation');
  expect(classifyFailure([assertion(failsWith), 'Error: cleanup failed: booking 1 still exists'], { ...none, failsWith })).toBe('new failure');
  expect(classifyFailure([assertion(failsWith), 'TypeError: x is undefined'], { ...none, failsWith })).toBe('automation');
});

test('headline returns the first line without prefix', () => {
  expect(headline(assertion('some message'))).toBe('some message');
});
