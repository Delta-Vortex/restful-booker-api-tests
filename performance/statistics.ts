import type { RequestType } from './dataset.ts';

export interface Sample {
  type: RequestType;
  /** Planned moment of sending, in ms after the start of the measurement. */
  at: number;
  /** How much later than planned the generator sent the request. */
  delay: number;
  /** From the planned moment to the last byte. Includes the delay, so a stalled generator or API cannot hide waiting time. */
  time: number;
  /** Undefined when the request succeeded. */
  failure?: string;
  /** HTTP 200 with wrong content: the ID of the registered defect that explains exactly this answer, or "new". */
  wrong?: string;
}

export interface Timing { count: number; p50: number; p95: number; p99: number; max: number }

export interface LoadResult {
  offeredRate: number;
  /** Correct answers received before the end of the measurement, per second. */
  achievedRate: number;
  achievedPercent: number;
  requests: number;
  /** Without a correct answer: no answer, an error, or wrong data. A wrong answer is never a success. */
  failures: number;
  failurePercent: number;
  failureReasons: Record<string, number>;
  /** Wrong data that no registered defect explains. */
  incorrect: number;
  /** Wrong data exactly as registered, by defect. */
  knownDefects: Record<string, number>;
  search: Timing;
  booking: Timing;
  byType: Partial<Record<RequestType, Timing>>;
  /** p95 of all searches in each tenth of the measurement. Rising values mean that the API slows down over time. */
  searchP95OverTime: number[];
  maxInFlight: number;
  generator: { delayP95: number; delayMax: number; utilization: number };
}

/** Nearest-rank percentile: always a value that was really measured. */
export function percentile(values: number[], percent: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((percent / 100) * sorted.length) - 1)];
}

export function timing(values: number[]): Timing {
  const of = (percent: number) => round(percentile(values, percent));
  return { count: values.length, p50: of(50), p95: of(95), p99: of(99), max: of(100) };
}

export const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

export function summarise(samples: Sample[], seconds: number): Omit<LoadResult, 'maxInFlight' | 'generator'> {
  const isSearch = (sample: Sample) => sample.type !== 'booking';
  // Failed requests count with the time until they failed. Leaving them out would make an overloaded API look fast.
  const times = (filter: (sample: Sample) => boolean) => samples.filter(filter).map((sample) => sample.time);
  const failed = samples.filter((sample) => sample.failure || sample.wrong);
  const inTime = samples.filter((sample) => !sample.failure && !sample.wrong && sample.at + sample.time <= seconds * 1000);
  const failureReasons: Record<string, number> = {};
  const knownDefects: Record<string, number> = {};
  for (const { failure, wrong } of failed) {
    const reason = failure ?? (wrong === 'new' ? 'wrong data' : `wrong data, ${wrong}`);
    failureReasons[reason] = (failureReasons[reason] ?? 0) + 1;
    if (wrong && wrong !== 'new') knownDefects[wrong] = (knownDefects[wrong] ?? 0) + 1;
  }
  const byType: LoadResult['byType'] = {};
  for (const type of new Set(samples.map((sample) => sample.type))) byType[type] = timing(times((sample) => sample.type === type));
  const part = (seconds * 1000) / 10;
  return {
    offeredRate: round(samples.length / seconds),
    achievedRate: round(inTime.length / seconds),
    achievedPercent: round((100 * inTime.length) / samples.length),
    requests: samples.length,
    failures: failed.length,
    failurePercent: round((100 * failed.length) / samples.length, 3),
    failureReasons,
    incorrect: samples.filter((sample) => sample.wrong === 'new').length,
    knownDefects,
    search: timing(times(isSearch)),
    booking: timing(times((sample) => !isSearch(sample))),
    byType,
    searchP95OverTime: Array.from({ length: 10 }, (_, i) =>
      round(percentile(times((sample) => isSearch(sample) && Math.floor(sample.at / part) === i), 95))),
  };
}

/**
 * The first rate from which on the search or booking p95 stays above twice its value at the first rate.
 * This is where users start to wait for each other, long before a limit is reached.
 */
export function degradationStart(steps: { offeredRate: number; search: { p95: number }; booking: { p95: number } }[]): number | undefined {
  const slower = (step: (typeof steps)[number]) => step.search.p95 > 2 * steps[0].search.p95 || step.booking.p95 > 2 * steps[0].booking.p95;
  return steps.find((_, i) => steps.slice(i).every(slower))?.offeredRate;
}
