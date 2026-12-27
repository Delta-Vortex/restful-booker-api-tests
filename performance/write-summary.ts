import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runDirectory } from '../playwright.performance.config';
import { degradationStart } from './statistics.ts';
import { generatorKeptUp, LIMITS, meetsLimits, QUICK, type Measurement } from './harness';

/** Writes performance.md from the stored results. Runs after all tests, also when some failed. */
export default function writeSummary(): void {
  const directory = path.join(runDirectory, 'results');
  if (!fs.existsSync(directory)) return;
  const names = fs.readdirSync(directory).map((file) => path.basename(file, '.json'));
  const read = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(directory, `${name}.json`), 'utf8'));
  const readAll = (prefix: string) => names.filter((name) => name.startsWith(prefix)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const lines: string[] = ['# Performance results', ''];

  if (QUICK) lines.push('**Shortened run (PERF_QUICK=1). No evidence for the requirements.**', '');
  const cpus = os.cpus();
  lines.push(`${cpus.length} x ${cpus[0]?.model.trim()}, ${Math.round(os.totalmem() / 1024 ** 3)} GB, ${os.platform()} ${os.release()}, Node.js ${process.version}`, '');

  const runs = readAll('requirements-').map((name) => ({ name, m: read<Measurement>(name) }));
  if (runs.length > 0) {
    lines.push(`## Requirements`, '',
      `Limits: search p95 ${LIMITS.searchP95} ms, booking p95 ${LIMITS.bookingP95} ms, failures below ${LIMITS.failurePercent}%, throughput at least ${LIMITS.achievedPercent}%, no wrong data.`, '',
      ...table(['Bookings', 'Run', 'Requests', 'Search p95', 'Slowest type p95', 'Booking p95', 'Failed', 'Throughput', 'Wrong data', 'API busy', 'Generator delay p95', 'Result'],
        runs.map(({ name, m }) => [
          m.size, name.split('-').pop()!, m.requests, ms(m.search.p95), ms(Math.max(...Object.entries(m.byType).map(([type, t]) => (type === 'booking' ? 0 : t.p95)))),
          ms(m.booking.p95), failed(m), `${m.achievedPercent}%`, m.incorrect, percent(m.server?.utilization), ms(m.generator.delayP95),
          !generatorKeptUp(m) ? 'invalid (generator)' : meetsLimits(m) ? 'met' : '**not met**',
        ])));
  }
  for (const name of readAll('capacity-')) {
    const steps = read<Measurement[]>(name);
    lines.push(`## Rising load, ${steps[0]?.size} bookings, run ${name.split('-').pop()}`, '',
      `Degradation (p95 stays above twice the first step) starts at: ${degradationStart(steps) ?? 'not reached'} requests/s`, '', ...table(
      ['Requests/s', 'Search p95', 'Booking p95', 'API time, search p95', 'Failed', 'Throughput', 'Wrong data', 'API busy', 'Generator busy', 'Result'],
      steps.map((m) => [
        m.offeredRate, ms(m.search.p95), ms(m.booking.p95), ms(m.server?.searchP95), failed(m), `${m.achievedPercent}%`, m.incorrect,
        percent(m.server?.utilization), percent(m.generator.utilization), !generatorKeptUp(m) ? 'generator at its limit' : meetsLimits(m) ? 'met' : '**not met**',
      ])));
  }
  for (const name of readAll('burst-')) {
    const results = read<(Measurement & { only: string; simultaneous: number })[]>(name);
    lines.push(`## Simultaneous requests, ${results[0]?.size} bookings`, '', ...table(
      ['Kind', 'At once', 'p50', 'p95', 'max', 'Failed', 'Wrong data'],
      results.map((m) => {
        const t = m.only === 'search' ? m.search : m.booking;
        return [m.only, m.simultaneous, ms(t.p50), ms(t.p95), ms(t.max), m.failures, m.incorrect];
      })));
  }
  if (names.includes('known-defects')) {
    const { idle, loaded } = read<Record<'idle' | 'loaded', Measurement>>('known-defects');
    lines.push('## Known defects of the date filters, without and with load', '', ...table(
      ['Load', 'Requests', 'BUG-006', 'BUG-007', 'Other failures', 'Other wrong data'],
      [idle, loaded].map((m) => {
        const { 'BUG-006': exact = 0, 'BUG-007': checkout = 0 } = m.knownDefects;
        return [`${m.offeredRate} requests/s`, m.requests, exact, checkout, m.failures - m.incorrect - exact - checkout, m.incorrect];
      })));
  }
  if (names.includes('generator-30')) {
    const all = [read<Measurement>('generator-30'), ...(names.includes('generator-ramp') ? read<Measurement[]>('generator-ramp') : [])];
    lines.push('## Load generator without the API', '', ...table(['Requests/s', 'Search p95', 'Booking p95', 'Throughput', 'Generator busy'],
      all.map((m) => [m.offeredRate, ms(m.search.p95), ms(m.booking.p95), `${m.achievedPercent}%`, percent(m.generator.utilization)])));
  }
  if (names.includes('single-requests')) {
    lines.push('## Single requests', '', ...table(['Bookings', 'Type', 'p50', 'p95'],
      read<{ size: number; type: string; p50: number; p95: number }[]>('single-requests').map((r) => [r.size, r.type, ms(r.p50), ms(r.p95)])));
  }
  if (names.includes('cpu-profile')) {
    lines.push('## CPU time of the API, 10,000 bookings', '', ...table(['Function', 'Share'],
      read<{ name: string; percent: number }[]>('cpu-profile').map((f) => [`\`${f.name}\``, `${f.percent}%`])));
  }
  fs.writeFileSync(path.join(runDirectory, 'performance.md'), lines.join('\n'));
  console.log(`\nPerformance results: ${path.join(runDirectory, 'performance.md')}`);
}

const ms = (value: number | null | undefined) => (value == null ? '-' : `${value.toFixed(1)} ms`);
const failed = ({ failurePercent, failureReasons }: Measurement) =>
  [`${failurePercent}%`, ...Object.entries(failureReasons).map(([reason, count]) => `${count} x ${reason}`)].join(', ');
const percent = (share: number | undefined) => (share === undefined ? '-' : `${Math.round(share * 100)}%`);
const table = (head: string[], rows: (string | number)[][]) =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).concat('');
