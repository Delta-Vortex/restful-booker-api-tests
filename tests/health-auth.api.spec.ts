import { credentials } from '../api/booker-client';
import { expectJson, expectStored } from '../support/checks';
import { expect, test } from '../support/fixtures';

test('API-001 health check returns the documented 201 response', async ({ api }) => {
  const result = await api.ping();
  expect(result.status, 'documented status is 201').toBe(201);
  expect(result.headers['content-type']).toMatch(/^text\/plain\b/);
  expect(result.body).toBe('Created');
});

test('API-002 valid credentials return a token that authorizes an update', async ({ api, bookings }) => {
  const auth = await api.createToken(credentials);
  expect(auth.status).toBe(200);
  expectJson(auth);
  // Compare properties of the token, never the token itself: a failure message would print it.
  expect(typeof auth.body.token, 'token must be a string').toBe('string');
  expect(auth.body.token.length, 'token must not be empty').toBeGreaterThan(0);

  const { id, data } = await bookings.create();
  const update = await api.updateBooking(id, { totalprice: 321 }, { type: 'token', token: auth.body.token });
  expect(update.status, 'token must be accepted').toBe(200);
  await expectStored(api, id, { ...data, totalprice: 321 });
});

const invalidCredentials: [string, unknown][] = [
  ['wrong password', { username: credentials.username, password: 'wrong-password' }],
  ['unknown user', { username: 'no-such-user', password: credentials.password }],
  ['empty credentials', { username: '', password: '' }],
  ['missing credentials', {}],
];

for (const [name, data] of invalidCredentials) {
  test(`API-003 ${name} does not return a token`, async ({ api }, testInfo) => {
    const result = await api.createToken(data);
    expectJson(result);
    expect(Object.keys(result.body), 'response must not contain a token').not.toContain('token');
    expect(result.body.reason, 'response must state the reason').toBe('Bad credentials');
    expect(result.status, 'a rejected login must not be a server error').toBeLessThan(500);
    testInfo.annotations.push({ type: 'observation', description: `Rejected login answered with HTTP ${result.status}` });
  });
}
