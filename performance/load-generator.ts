// Runs as a process of its own, so that neither the API nor Playwright can slow it down.
import { createWriteStream } from 'node:fs';
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { isDeepStrictEqual } from 'node:util';
import { buildBookings, defectAnswer, expectedAnswer, planRequests, type Load } from './dataset.ts';
import { percentile, round, summarise, type LoadResult, type Sample } from './statistics.ts';

export interface GeneratorOptions { url: string; size: number; load: Load; seed: number; samplesFile: string }

const REQUEST_TIMEOUT = 10_000;
/** More open requests than this means that the API is far beyond its limit. Further requests fail at once. */
const MAX_IN_FLIGHT = 2_000;

process.once('message', (options: GeneratorOptions) => void run(options));
process.once('disconnect', () => process.exit());

async function run({ url, size, load, seed, samplesFile }: GeneratorOptions): Promise<void> {
  const bookings = buildBookings(size);
  const plan = planRequests(size, load, seed);
  // Calculated before the start, so that it takes no time during the load.
  const answers = new Map<string, { correct: Answer; defect?: Answer & { id: string } }>();
  for (const request of plan) {
    // The type is part of the key: only the types with a known defect may be explained by it.
    const key = request.type + request.path;
    if (answers.has(key)) continue;
    const defect = defectAnswer(bookings, request);
    answers.set(key, {
      correct: prepare(expectedAnswer(bookings, request.path)),
      defect: defect && { id: defect.id, ...prepare(defect.answer) },
    });
  }

  const { hostname, port } = new URL(url);
  const agent = new http.Agent({ keepAlive: true });
  const warmup = load.warmupSeconds * 1000;
  const samples: Sample[] = [];
  let inFlight = 0;
  let maxInFlight = 0;

  /** Resolves with the reason for a failure, or with the body. */
  const send = (path: string) => new Promise<{ failure?: string; body?: Buffer; end: number }>((resolve) => {
    const fail = (failure: string) => resolve({ failure, end: performance.now() });
    const request = http.get({ agent, hostname, port, path, headers: { Accept: 'application/json' } }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('error', (error: NodeJS.ErrnoException) => fail(error.code ?? error.message));
      response.on('end', () => {
        const end = performance.now();
        if (response.statusCode !== 200) resolve({ failure: `HTTP ${response.statusCode}`, end });
        else resolve({ body: Buffer.concat(chunks), end });
      });
    });
    const timer = setTimeout(() => request.destroy(new Error('timeout')), REQUEST_TIMEOUT);
    request.on('close', () => clearTimeout(timer));
    request.on('error', (error: NodeJS.ErrnoException) => fail(error.code ?? error.message));
  });

  const start = performance.now() + 100;
  const execute = async ({ at, type, path }: (typeof plan)[number]) => {
    const planned = start + at;
    const delay = performance.now() - planned;
    maxInFlight = Math.max(maxInFlight, inFlight + 1);
    let result: Awaited<ReturnType<typeof send>>;
    if (inFlight >= MAX_IN_FLIGHT) {
      result = { failure: 'not sent, too many open requests', end: performance.now() };
    } else {
      inFlight++;
      result = await send(path);
      inFlight--;
    }
    if (at < warmup) return;
    const { correct, defect } = answers.get(type + path)!;
    const judge = (body: Buffer) => (matches(body, correct) ? undefined : defect && matches(body, defect) ? defect.id : 'new');
    samples.push({
      type, at: at - warmup, delay, time: result.end - planned, failure: result.failure,
      wrong: result.body && judge(result.body),
    });
  };

  // Open workload: a request is sent at its planned moment, also when earlier ones are not answered yet.
  const running: Promise<void>[] = [];
  let before = performance.eventLoopUtilization();
  let measuring = false;
  for (const request of plan) {
    const wait = start + request.at - performance.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if (!measuring && request.at >= warmup) {
      measuring = true;
      before = performance.eventLoopUtilization();
      maxInFlight = inFlight;
      process.send!({ measuring: true });
    }
    running.push(execute(request));
  }
  const rest = start + warmup + load.seconds * 1000 - performance.now();
  if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
  const { utilization } = performance.eventLoopUtilization(before);
  process.send!({ sent: true });
  await Promise.all(running);
  agent.destroy();

  await saveSamples(samplesFile, samples);
  const delays = samples.map((sample) => sample.delay);
  const result: LoadResult = {
    ...summarise(samples, load.seconds),
    maxInFlight,
    generator: { delayP95: round(percentile(delays, 95)), delayMax: round(percentile(delays, 100)), utilization: round(utilization, 3) },
  };
  process.send!({ result });
}

interface Answer { value: unknown; text: Buffer }
const prepare = (value: unknown): Answer => ({ value, text: Buffer.from(JSON.stringify(value)) });

function matches(body: Buffer, expected: Answer): boolean {
  if (body.equals(expected.text)) return true;
  // The order of the list and of the fields is not specified, so only a different content is wrong.
  try {
    const sort = (value: unknown) => (Array.isArray(value) ? [...value].sort((a, b) => a.bookingid - b.bookingid) : value);
    return isDeepStrictEqual(sort(JSON.parse(body.toString())), sort(expected.value));
  } catch {
    return false;
  }
}

async function saveSamples(file: string, samples: Sample[]): Promise<void> {
  const stream = createWriteStream(file);
  stream.write('type,at_ms,delay_ms,time_ms,failure,wrong\n');
  for (const s of samples) stream.write(`${s.type},${s.at.toFixed(1)},${s.delay.toFixed(2)},${s.time.toFixed(2)},${s.failure ?? ''},${s.wrong ?? ''}\n`);
  await new Promise<void>((resolve) => stream.end(resolve));
}
