import { expect, test } from '@playwright/test';
import { buildBookings, defectAnswer, expectedAnswer, planRequests } from '../performance/dataset';
import { degradationStart, percentile, summarise, type Sample } from '../performance/statistics';

// The calculations behind the performance results. No load is created here.

test('Performance: the data is the same every time', () => {
  expect(buildBookings(500)).toEqual(buildBookings(500));
});

test('Performance: no booking has a checkin on a day that is searched (BUG-006)', () => {
  expect(buildBookings(10_000).filter((booking) => booking.bookingdates.checkin.endsWith('-01'))).toEqual([]);
});

test('Performance: expected answers follow the filters', () => {
  const [first, second, third] = buildBookings(3);
  const bookings = [
    { ...first, firstname: 'Ann', lastname: 'Lee', bookingdates: { checkin: '2031-03-10', checkout: '2031-03-12' } },
    { ...second, firstname: 'Bob', lastname: 'Lee', bookingdates: { checkin: '2031-08-10', checkout: '2031-08-12' } },
    { ...third, firstname: 'Ann', lastname: 'Fox', bookingdates: { checkin: '2031-09-10', checkout: '2031-09-12' } },
  ];
  const ids = (path: string) => (expectedAnswer(bookings, path) as { bookingid: number }[]).map((b) => b.bookingid);
  expect(ids('/booking')).toEqual([1, 2, 3]);
  expect(ids('/booking?lastname=Lee')).toEqual([1, 2]);
  expect(ids('/booking?firstname=Ann&lastname=Lee')).toEqual([1]);
  expect(ids('/booking?checkin=2031-08-01')).toEqual([2, 3]);
  expect(ids('/booking?checkout=2031-08-12')).toEqual([2, 3]);
  expect(expectedAnswer(bookings, '/booking/2')).toEqual(bookings[1]);

  // The registered wrong answers, only for the searches that are meant to show them.
  const defect = (type: 'exactCheckin' | 'checkout' | 'checkin', path: string) => defectAnswer(bookings, { type, path });
  expect(defect('exactCheckin', '/booking?checkin=2031-08-10')).toEqual({ id: 'BUG-006', answer: [{ bookingid: 3 }] });
  expect(defect('checkout', '/booking?checkout=2031-08-12')).toEqual({ id: 'BUG-007', answer: [{ bookingid: 1 }, { bookingid: 2 }] });
  expect(defect('checkin', '/booking?checkin=2031-08-10')).toBeUndefined();
});

test('Performance: five minutes at 30 requests per second are 9,000 requests, exactly 70% searches', () => {
  const plan = planRequests(1_000, { rate: 30, seconds: 300, warmupSeconds: 30 }, 1);
  const measured = plan.filter((request) => request.at >= 30_000);
  expect(plan).toHaveLength(9_900);
  expect(measured).toHaveLength(9_000);
  const count = (type: string) => measured.filter((request) => request.type === type).length;
  // 2,700 single bookings. Of the 6,300 searches 40%, 25%, 25% and 10%.
  expect(['booking', 'name', 'lastname', 'checkin', 'all'].map(count)).toEqual([2_700, 2_520, 1_575, 1_575, 630]);
  expect(Math.max(...measured.map((request) => request.at))).toBeLessThan(330_000);
  expect(measured.map((r) => r.at)).toEqual(measured.map((r) => r.at).sort((a, b) => a - b));
});

test('Performance: in a burst all requests of a second start together', () => {
  const plan = planRequests(1_000, { rate: 50, seconds: 3, warmupSeconds: 0, burst: true, only: 'search' }, 1);
  expect([0, 1_000, 2_000].map((at) => plan.filter((request) => request.at === at).length)).toEqual([50, 50, 50]);
  expect(plan.some((request) => request.type === 'booking')).toBe(false);
});

test('Performance: percentiles are measured values', () => {
  const values = Array.from({ length: 100 }, (_, i) => 100 - i);
  expect([50, 95, 99, 100].map((p) => percentile(values, p))).toEqual([50, 95, 99, 100]);
  expect(percentile([7], 95)).toBe(7);
  expect(percentile([], 95)).toBeNaN();
});

test('Performance: failed, wrong and late answers do not count as throughput', () => {
  const sample = (change: Partial<Sample>): Sample => ({ type: 'name', at: 0, delay: 0, time: 10, ...change });
  const result = summarise([
    sample({}),
    sample({ type: 'booking' }),
    sample({ failure: 'HTTP 500' }),
    sample({ wrong: 'new' }),
    sample({ type: 'checkout', wrong: 'BUG-007' }),
    sample({ at: 950, time: 100 }), // answered after the end
  ], 1);
  expect(result).toMatchObject({
    offeredRate: 6, achievedRate: 2, achievedPercent: 33.33, failures: 3, failurePercent: 50, incorrect: 1, knownDefects: { 'BUG-007': 1 },
    failureReasons: { 'HTTP 500': 1, 'wrong data': 1, 'wrong data, BUG-007': 1 },
  });
  expect(result.search.max).toBe(100);
});

test('Performance: degradation starts where the times stay above twice the first step', () => {
  const steps = (...times: number[]) => times.map((p95, i) => ({ offeredRate: 30 * (i + 1), search: { p95 }, booking: { p95: 1 } }));
  expect(degradationStart(steps(5, 6, 12, 40))).toBe(90);
  expect(degradationStart(steps(5, 11, 6, 40))).toBe(120); // a single slow step is a variation
  expect(degradationStart(steps(5, 6, 7))).toBeUndefined();
});
