import type { APIRequestContext } from '@playwright/test';
import { EnvironmentError, PLATFORM_STATUSES } from '../support/environment-error';
import { redact } from '../support/redact';
import type { Auth, BookingFilter } from './types';

const REQUEST_TIMEOUT = 20_000;

/** Public demo credentials from the API documentation; override them for another environment. */
export const credentials = {
  username: process.env.BOOKER_USERNAME || 'admin',
  password: process.env.BOOKER_PASSWORD || 'password123',
};

export interface ApiResult {
  status: number;
  headers: Record<string, string>;
  /** Parsed JSON, or the plain text when the body is not JSON. */
  body: any;
}

interface RequestOptions {
  auth?: Auth;
  data?: unknown;
  params?: Record<string, string>;
  /** Added to the standard headers, or replaces them. */
  headers?: Record<string, string>;
}

/**
 * Thin wrapper around Playwright's APIRequestContext, one method per endpoint. It never asserts:
 * tests judge the status and body. It throws an EnvironmentError when the API did not answer, and
 * keeps a redacted log of every exchange as evidence.
 */
export class BookerClient {
  readonly log: object[] = [];

  constructor(private readonly request: APIRequestContext) {}

  ping = () => this.send('GET', '/ping');
  createToken = (data: unknown) => this.send('POST', '/auth', { data });
  listBookings = (filter: BookingFilter = {}) => this.send('GET', '/booking', { params: { ...filter } });
  getBooking = (id: number) => this.send('GET', `/booking/${id}`);
  createBooking = (data: unknown, headers?: Record<string, string>) => this.send('POST', '/booking', { data, headers });
  replaceBooking = (id: number, data: unknown, auth: Auth, headers?: Record<string, string>) => this.send('PUT', `/booking/${id}`, { data, auth, headers });
  updateBooking = (id: number, data: unknown, auth: Auth, headers?: Record<string, string>) => this.send('PATCH', `/booking/${id}`, { data, auth, headers });
  deleteBooking = (id: number, auth: Auth, headers?: Record<string, string>) => this.send('DELETE', `/booking/${id}`, { auth, headers });

  private async send(method: string, path: string, { auth = { type: 'none' }, data, params, headers: extra }: RequestOptions = {}): Promise<ApiResult> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    if (auth.type === 'token') headers.Cookie = `token=${auth.token}`;
    if (auth.type === 'basic') {
      const { username, password } = credentials;
      headers.Authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    }
    Object.assign(headers, extra);
    const sent = { time: new Date().toISOString(), method, path, params, headers: redact(headers), body: redact(data) };
    let result: ApiResult;
    try {
      const response = await this.request.fetch(path, { method, headers, data, params, timeout: REQUEST_TIMEOUT });
      result = { status: response.status(), headers: response.headers(), body: parse(await response.text()) };
    } catch (error) {
      // First line only: the rest of Playwright's message lists the request headers, including tokens.
      const reason = String((error as Error).message).split('\n')[0];
      this.log.push({ ...sent, error: reason });
      throw new EnvironmentError(`${method} ${path} got no response (${reason})`);
    }

    this.log.push({
      ...sent,
      response: { status: result.status, headers: redact(result.headers), body: summarise(redact(result.body)) },
    });
    if (PLATFORM_STATUSES.includes(result.status)) {
      throw new EnvironmentError(`${method} ${path} returned ${result.status} from the hosting platform`);
    }
    return result;
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** An unfiltered booking list can hold thousands of IDs; the first ones are enough as evidence. */
function summarise(body: unknown): unknown {
  return Array.isArray(body) && body.length > 20 ? { total: body.length, first: body.slice(0, 20) } : body;
}
