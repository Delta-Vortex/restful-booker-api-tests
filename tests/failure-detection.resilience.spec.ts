import { expect, test } from '@playwright/test';
import { credentials } from '../api/booker-client';
import { startServer } from '../environment/booker-server';
import type { FailureClass } from '../support/failure-class';
import { startFaultProxy, type Intercept, type Reply } from '../support/fault-proxy';
import { runApiTests } from '../support/nested-run';

// Runs the real regression tests against a real server and causes one failure at an exact request.
// The run must fail, and the failures must get the right class.
test.setTimeout(120_000);

const REGRESSION = ['--grep-invert', '@known-defect'];

async function withFault(createIntercept: (server: Awaited<ReturnType<typeof startServer>>) => Intercept, ...args: string[]) {
  const server = await startServer();
  const proxy = await startFaultProxy(server.url, createIntercept(server));
  try {
    return await runApiTests(proxy.url, ...args);
  } finally {
    await proxy.close();
    await server.dispose();
  }
}

const classes = (failures: { class: FailureClass }[]) => [...new Set(failures.map((f) => f.class))];
const isCreate = (method: string, path: string) => method === 'POST' && path === '/booking';

test('control: without a fault the regression passes through the proxy', async () => {
  const run = await withFault(() => (_request, forward) => forward(), ...REGRESSION);
  expect(run.failures).toEqual([]);
  expect(run).toMatchObject({ exitCode: 0, status: 'passed', failed: 0, notRun: 0, resetsNoticed: 0 });
});

test('a temporary outage fails the run as environment only, and later tests pass again', async () => {
  let requests = 0;
  let restarted: Promise<void> | undefined;
  const run = await withFault(
    (server) => async (_request, forward) => {
      requests++;
      if (requests < 100) return forward();
      if (requests === 100) await server.kill();
      if (requests < 110) return undefined;
      restarted ??= server.start();
      await restarted;
      return forward();
    },
    ...REGRESSION,
  );
  expect(classes(run.failures)).toEqual(['environment']);
  expect(run).toMatchObject({ exitCode: 1, notRun: 0 });
  expect(requests, 'the run continued after the outage').toBeGreaterThan(200);
});

test('a restart during the run fails it as environment only', async () => {
  let restarted: Promise<void> | undefined;
  const run = await withFault(
    (server) => async ({ method }, forward) => {
      // An update always needs a booking and a token from before the restart.
      if (method === 'PATCH') await (restarted ??= server.kill().then(server.start.bind(server)));
      return forward();
    },
    ...REGRESSION,
  );
  expect(classes(run.failures)).toEqual(['environment']);
  expect(run).toMatchObject({ exitCode: 1, notRun: 0 });
});

test('a restart is recognised when the lost control booking and a new booking share an ID', async () => {
  let creations = 0;
  const run = await withFault(
    (server) => async ({ method, path }, forward) => {
      // 1st creation: the control booking. 2nd: the booking of the test, which gets the same ID.
      if (isCreate(method, path) && ++creations === 2) {
        await server.kill();
        await server.start();
      }
      return forward();
    },
    '--workers=1',
    '--grep=a partial update of price',
  );
  expect(run.failures).toHaveLength(1);
  expect(run.failures[0].class).toBe('environment');
});

// Faults of the application. A healthy environment must never be blamed for them.
const reply = (status: number, body: string): Reply => ({ status, contentType: 'text/plain; charset=utf-8', body });

const faults: [string, FailureClass, string, (server: { url: string }) => Intercept][] = [
  ['a booking that disappears', 'new failure', 'a booking with price zero', ({ url }) => async ({ method, path, body }, forward) => {
    const created = await forward();
    if (isCreate(method, path) && body.totalprice === 0) {
      const { username, password } = credentials;
      const authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
      await fetch(`${url}/booking/${JSON.parse(created.body).bookingid}`, { method: 'DELETE', headers: { authorization } });
    }
    return created;
  }],
  ['an update answered with the data of another booking', 'new failure', 'a partial update of price', ({ url }) => async ({ method, body }, forward) => {
    const own = await forward();
    if (method !== 'PATCH' || body.totalprice !== 777) return own;
    const other = await fetch(`${url}/booking/1`, { headers: { accept: 'application/json' } });
    return { ...own, body: await other.text() };
  }],
  ['a query result with an additional booking', 'new failure', 'last name filter returns only', () => async ({ method, path }, forward) => {
    const found = await forward();
    if (method !== 'GET' || !path.startsWith('/booking?lastname=')) return found;
    return { ...found, body: JSON.stringify([...JSON.parse(found.body), { bookingid: 1 }]) };
  }],
  ['HTTP 500 for a valid request', 'new failure', 'a full update with basic authentication', () => async ({ method }, forward) =>
    method === 'PUT' ? reply(500, 'Internal Server Error') : forward()],
  ['HTTP 503 from the hosting platform', 'environment', 'a full update with basic authentication', () => async ({ method }, forward) =>
    method === 'PUT' ? reply(503, 'Service Unavailable') : forward()],
];

for (const [name, expected, affected, createIntercept] of faults) {
  test(`${name} is reported as ${expected}`, async () => {
    const run = await withFault(createIntercept, ...REGRESSION);
    expect(classes(run.failures)).toEqual([expected]);
    expect(run.failures.some((f) => f.test.includes(affected)), `must include "${affected}"`).toBe(true);
    expect(run).toMatchObject({ exitCode: 1, notRun: 0, resetsNoticed: 0 });
  });
}
