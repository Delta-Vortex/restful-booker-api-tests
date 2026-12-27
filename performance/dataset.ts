import type { Booking } from '../api/types.ts';

export type SearchType = 'name' | 'lastname' | 'checkin' | 'all';
/** Searches that are known to return wrong bookings, see KNOWN_DEFECTS. Never part of the required workload. */
export type DefectType = 'exactCheckin' | 'checkout';
export type RequestType = SearchType | DefectType | 'booking';

export interface PlannedRequest {
  /** Milliseconds after the start of the load. */
  at: number;
  type: RequestType;
  path: string;
}

/**
 * Share of each kind of request in percent. The ticket gives 70% searches and 30% single bookings. The
 * Engineering Lead confirmed the searches: 40% full name, 25% last name, 25% check-in date, 10% complete list.
 */
export const MIX: Record<SearchType | 'booking', number> = { name: 28, lastname: 17.5, checkin: 17.5, all: 7, booking: 30 };
export const SEARCH_TYPES: SearchType[] = ['name', 'lastname', 'checkin', 'all'];
const DEFECT_MIX: Record<DefectType, number> = { exactCheckin: 25, checkout: 25 };

/** Registered in docs/BUG-REPORTS.md before this work: which bookings these filters really return. */
const KNOWN_DEFECTS = {
  exactCheckin: { id: 'BUG-006', returned: (date: string, wanted: string) => date > wanted }, // the exact date is missing
  checkout: { id: 'BUG-007', returned: (date: string, wanted: string) => date <= wanted }, // up to the date instead of from it
};

const FIRST_NAMES = 50;
const LAST_NAMES = 100;

/** Reproducible random numbers from 0 to 1 (mulberry32). */
export function randomSource(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The same bookings for the same size, on every machine. Booking number i gets the ID i + 1.
 * Nobody checks in on the first day of a month, and the check-in searches only use such days. The
 * answer is then the same with and without BUG-006 (exact date is missing).
 */
export function buildBookings(size: number): Booking[] {
  const random = randomSource(12);
  const pick = (count: number) => Math.floor(random() * count);
  return Array.from({ length: size }, () => {
    const checkin = new Date(Date.UTC(2031, pick(12), 2 + pick(27)));
    const checkout = new Date(checkin.getTime() + (1 + pick(14)) * 86_400_000);
    const booking: Booking = {
      firstname: `First${pick(FIRST_NAMES)}`,
      lastname: `Last${pick(LAST_NAMES)}`,
      totalprice: 50 + pick(950),
      depositpaid: random() < 0.5,
      bookingdates: { checkin: isoDate(checkin), checkout: isoDate(checkout) },
    };
    if (random() < 0.5) booking.additionalneeds = 'Breakfast';
    return booking;
  });
}

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

/** The correct answer according to the API documentation, calculated from the stored bookings without the API. */
export function expectedAnswer(bookings: Booking[], path: string): Booking | { bookingid: number }[] {
  const url = new URL(path, 'http://localhost');
  const id = /^\/booking\/(\d+)$/.exec(url.pathname)?.[1];
  if (id) return bookings[Number(id) - 1];
  const { firstname, lastname, checkin, checkout } = Object.fromEntries(url.searchParams);
  const found: { bookingid: number }[] = [];
  bookings.forEach((booking, index) => {
    if (firstname && booking.firstname !== firstname) return;
    if (lastname && booking.lastname !== lastname) return;
    if (checkin && booking.bookingdates.checkin < checkin) return;
    if (checkout && booking.bookingdates.checkout < checkout) return;
    found.push({ bookingid: index + 1 });
  });
  return found;
}

/** The wrong answer that a registered defect gives, or undefined for all other requests. */
export function defectAnswer(bookings: Booking[], { type, path }: Pick<PlannedRequest, 'type' | 'path'>) {
  if (type !== 'exactCheckin' && type !== 'checkout') return undefined;
  const { id, returned } = KNOWN_DEFECTS[type];
  const field = type === 'checkout' ? 'checkout' : 'checkin';
  const wanted = new URL(path, 'http://localhost').searchParams.get(field)!;
  const answer = bookings.flatMap((booking, index) => (returned(booking.bookingdates[field], wanted) ? [{ bookingid: index + 1 }] : []));
  return { id, answer };
}

export interface Load {
  /** Requests per second, at random moments like independent users. */
  rate: number;
  seconds: number;
  /** Load before the measurement, not part of the results. */
  warmupSeconds: number;
  /** Every second, all requests of that second are sent at the same moment. */
  burst?: boolean;
  /** Only this kind of request instead of the mix. */
  only?: RequestType | 'search' | 'defects';
  /** Adds one search with a known defect to every two requests of the mix. The rate includes them. */
  withDefects?: boolean;
}

/** All requests of one load, in the order of sending. The number of each type is exact, not random. */
export function planRequests(size: number, load: Load, seed: number): PlannedRequest[] {
  const random = randomSource(seed);
  const plan = (from: number, seconds: number) => {
    const count = Math.round(load.rate * seconds);
    const times = Array.from({ length: count }, (_, i) =>
      from + 1000 * (load.burst ? Math.floor(i / load.rate) : random() * seconds)).sort((a, b) => a - b);
    const types = shuffle(typesFor(count, load), random);
    return times.map((at, i) => ({ at, type: types[i], path: pathFor(types[i], size, random) }));
  };
  return [...plan(0, load.warmupSeconds), ...plan(load.warmupSeconds * 1000, load.seconds)];
}

function typesFor(count: number, { only, withDefects }: Load): RequestType[] {
  if (only && only !== 'search' && only !== 'defects') return Array<RequestType>(count).fill(only);
  const mix = only === 'defects' ? DEFECT_MIX : { ...MIX, ...(withDefects ? DEFECT_MIX : {}) };
  const share = (Object.entries(mix) as [RequestType, number][]).filter(([type]) => only !== 'search' || type !== 'booking');
  const total = share.reduce((sum, [, percent]) => sum + percent, 0);
  const types: RequestType[] = [];
  let reached = 0;
  for (const [type, percent] of share) {
    reached += percent;
    while (types.length < Math.round((count * reached) / total)) types.push(type);
  }
  return types;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function pathFor(type: RequestType, size: number, random: () => number): string {
  const pick = (count: number) => Math.floor(random() * count);
  switch (type) {
    case 'booking': return `/booking/${1 + pick(size)}`;
    case 'name': return `/booking?firstname=First${pick(FIRST_NAMES)}&lastname=Last${pick(LAST_NAMES)}`;
    case 'lastname': return `/booking?lastname=Last${pick(LAST_NAMES)}`;
    case 'checkin': return `/booking?checkin=2031-${twoDigits(7 + pick(6))}-01`;
    case 'all': return '/booking';
    case 'exactCheckin': return `/booking?checkin=2031-${twoDigits(1 + pick(12))}-${twoDigits(2 + pick(27))}`;
    case 'checkout': return `/booking?checkout=2031-${twoDigits(2 + pick(11))}-${twoDigits(1 + pick(28))}`;
  }
}

const twoDigits = (value: number) => String(value).padStart(2, '0');
