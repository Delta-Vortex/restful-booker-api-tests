import { credentials, type BookerClient } from '../api/booker-client';
import type { Auth } from '../api/types';
import { BookingTracker, ownership } from './booking-tracker';
import { EnvironmentError } from './environment-error';

/**
 * A booking no test touches, one for each worker. If it disappears while a test runs, the server lost
 * its data, so a failure of that test says nothing about the application.
 */
export class ResetSentinel {
  private readonly tracker: BookingTracker;
  private current?: { id: number; firstname: string; token: string };

  constructor(private readonly api: BookerClient) {
    this.tracker = new BookingTracker(api, () => this.auth);
  }

  /** Token issued in the same server session as the booking. A restart makes both invalid. */
  get auth(): Auth {
    return this.current ? { type: 'token', token: this.current.token } : { type: 'none' };
  }

  /** Makes sure the booking exists before a test. Returns true if the data was lost since the last call. */
  async ensure(): Promise<boolean> {
    if (this.current && (await this.state()) === 'present') return false;
    const lost = this.current !== undefined && (await this.wasReset());

    const { id, data } = await this.tracker.create();
    const { body } = await this.api.createToken(credentials);
    this.current = { id, firstname: data.firstname, token: body?.token };
    // Created before the token and still there after it: both belong to the same server session.
    if ((await this.state()) !== 'present') throw new EnvironmentError('the server lost its data during the test setup');
    return lost;
  }

  /** True only if the booking is proven to be gone. A failed request is not a reset. */
  async wasReset(): Promise<boolean> {
    return this.current !== undefined && (await this.state()) === 'lost';
  }

  dispose = () => this.tracker.cleanUp();

  private async state(): Promise<'present' | 'lost' | 'unknown'> {
    const { id, firstname } = this.current!;
    const found = await this.api.getBooking(id);
    const owner = ownership(found);
    // The ID alone proves nothing: after a restart it can belong to another booking of this run.
    if (owner === 'own') return found.body.firstname === firstname ? 'present' : 'lost';
    return owner === 'unknown' ? 'unknown' : 'lost';
  }
}
