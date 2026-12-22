import { expect, test } from '@playwright/test';
import { isLocal } from '../environment/target';
import { differences } from '../support/checks';
import { startFaultProxy } from '../support/fault-proxy';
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

const failsWith = ['must be rejected', 'must not be stored'];
const registered = { behaviour: 'HTTP 200, 1 record stored', failsWith };
const asRegistered = { registered, observed: registered.behaviour, resetDetected: false };
const bothChecks = failsWith.map(assertion);

test('a known defect needs the registered behaviour and exactly the registered checks', () => {
  expect(classifyFailure(bothChecks, asRegistered)).toBe('known defect');
});

test('changed behaviour at the same check is a new failure', () => {
  expect(classifyFailure(bothChecks, { ...asRegistered, observed: 'HTTP 500, 1 record stored' })).toBe('new failure');
  expect(classifyFailure([bothChecks[0]], { ...asRegistered, observed: 'HTTP 500, 0 records stored' })).toBe('new failure');
  expect(classifyFailure(bothChecks, { ...asRegistered, observed: undefined })).toBe('new failure');
});

test('an additional, missing or different failed check is a new failure', () => {
  expect(classifyFailure([...bothChecks, assertion('unrelated check')], asRegistered)).toBe('new failure');
  expect(classifyFailure([assertion('unrelated check'), ...bothChecks], asRegistered)).toBe('new failure');
  expect(classifyFailure([bothChecks[0]], asRegistered)).toBe('new failure');
  expect(classifyFailure([bothChecks[0], assertion('unrelated check')], asRegistered)).toBe('new failure');
  expect(classifyFailure([...bothChecks, 'Error: cleanup failed: booking 1'], asRegistered)).toBe('new failure');
});

test('failures outside the known defects are classified by their cause', () => {
  const unregistered = { resetDetected: false };
  expect(classifyFailure([assertion('some check')], unregistered)).toBe('new failure');
  expect(classifyFailure(['EnvironmentError: ENVIRONMENT: GET /ping got no response'], asRegistered)).toBe('environment');
  expect(classifyFailure(bothChecks, { ...asRegistered, resetDetected: true })).toBe('environment');
  expect(classifyFailure(['TypeError: x is undefined'], asRegistered)).toBe('automation');
  expect(classifyFailure([...bothChecks, 'TypeError: x is undefined'], asRegistered)).toBe('automation');
  expect(classifyFailure(['Test timeout of 60000ms exceeded.'], unregistered)).toBe('automation');
});

test('differences lists every wrong field with its actual value', () => {
  const expected = newBooking({ totalprice: 99.95 });
  expect(differences(structuredClone(expected), expected)).toEqual([]);
  const actual = { ...expected, totalprice: 99, bookingdates: { checkin: expected.bookingdates.checkin }, extra: true };
  expect(differences(actual, expected)).toEqual(['totalprice = 99', 'bookingdates.checkout = missing', 'extra = true']);
  expect(differences({ ...expected, totalprice: '99.95' }, expected)).toEqual(['totalprice = "99.95"']);
});

test('headline returns the first line without prefix', () => {
  expect(headline(assertion('some message'))).toBe('some message');
});

test('only this machine counts as a local server', () => {
  for (const url of ['http://localhost:3001', 'http://127.0.0.1:3001', 'http://[::1]:3001']) expect(isLocal(url), url).toBe(true);
  for (const url of ['https://restful-booker.herokuapp.com', 'http://localhost.example.com', 'http://192.168.1.20:3001']) expect(isLocal(url), url).toBe(false);
});

test('failures cannot be caused on a server that is not local', async () => {
  await expect(startFaultProxy('https://restful-booker.herokuapp.com', async (_request, forward) => forward())).rejects.toThrow('not a local server');
});
