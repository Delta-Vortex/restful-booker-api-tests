import { BookerClient } from '../api/booker-client';
import { findIds } from './checks';
import { EnvironmentError, PLATFORM_STATUSES } from './environment-error';
import { startFaultProxy, type Intercept } from './fault-proxy';
import { expect, test as base } from './fixtures';

/** Where an exchange breaks. The client sees the same error in both cases. */
export type BreakPoint = 'before' | 'after';

/** The connection closes without an answer, before or after the application processed the request. */
export const breakConnection =
  (point: BreakPoint): Intercept =>
  async (_request, forward) => {
    if (point === 'after') await forward();
    return undefined;
  };

/** A connection to the server of the run that fails when the test says so. Lookups (GET) always work. */
export class UnreliableConnection {
  /** Status of every changing request that the application processed. */
  readonly processed: number[] = [];
  /** Applies to every changing request. */
  fault?: Intercept;

  constructor(readonly api: BookerClient) {}

  /** Applies to the next changing request only. */
  failNext(fault: Intercept): void {
    this.fault = (request, forward) => {
      this.fault = undefined;
      return fault(request, forward);
    };
  }

  /** Interrupts one request, and proves that the application did, or did not, process it. */
  async interrupt(point: BreakPoint, send: () => Promise<unknown>): Promise<void> {
    const before = this.processed.length;
    this.failNext(breakConnection(point));
    await expect(send(), 'the client must get no answer').rejects.toThrow('got no response');
    const statuses = this.processed.slice(before);
    // Not the planned failure: the server of the run has a problem of its own.
    if (statuses.some((s) => PLATFORM_STATUSES.includes(s))) throw new EnvironmentError(`the server answered ${statuses}`);
    expect(statuses.map((s) => s < 300), 'requests processed successfully').toEqual(point === 'after' ? [true] : []);
  }

  readonly intercept: Intercept = async (request, forward) => {
    if (request.method === 'GET') return forward();
    const counted = async () => {
      const reply = await forward();
      this.processed.push(reply.status);
      return reply;
    };
    return this.fault ? this.fault(request, counted) : counted();
  };
}

interface Fixtures {
  connection: UnreliableConnection;
  /** IDs of the bookings with this last name. Also registers them for the cleanup, because an interrupted creation returns no ID. */
  stored: (lastname: string) => Promise<number[]>;
}

export const test = base.extend<Fixtures>({
  connection: async ({ playwright, baseURL }, use) => {
    let connection: UnreliableConnection;
    const proxy = await startFaultProxy(baseURL!, (request, forward) => connection.intercept(request, forward));
    const context = await playwright.request.newContext({ baseURL: proxy.url });
    connection = new UnreliableConnection(new BookerClient(context));
    await use(connection);
    await context.dispose();
    await proxy.close();
  },

  stored: async ({ api, bookings }, use) => {
    await use(async (lastname) => {
      const ids = await findIds(api, { lastname });
      bookings.track(ids);
      return ids;
    });
  },
});

export { expect };
