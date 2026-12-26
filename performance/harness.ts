import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { runDirectory } from '../playwright.performance.config';
import { freePort, startServer, type BookerServer } from '../environment/booker-server';
import { EnvironmentError } from '../support/environment-error';
import { buildBookings, type Load } from './dataset.ts';
import type { GeneratorOptions } from './load-generator.ts';
import type { LoadResult } from './statistics.ts';
import type { Fault } from './stub-server.ts';

/** Shortened loads for trying out the suite. Such a run is no evidence for the requirements. */
export const QUICK = process.env.PERF_QUICK === '1';

/** Set by the ticket. Never relax them to make a run pass. */
export const LIMITS = { searchP95: 500, bookingP95: 250, failurePercent: 1, achievedPercent: 95 };

export const BASELINE = 1_000;
export const HIGH_VOLUME = 10_000;

export interface ServerState {
  searchP95: number | null;
  bookingP95: number | null;
  utilization: number;
  loopDelayP99: number;
  cpuPercent: number;
  gcPercent: number;
  heapMB: number;
  rssMB: number;
  nodeVersion: string;
}

export interface Measurement extends LoadResult { size: number; server?: ServerState }

/** One private API with a known number of bookings, observed from inside by server-probe.cjs. */
export class MeasuredServer {
  private constructor(readonly size: number, private readonly server: BookerServer, private readonly probeUrl: string) {}

  static async start(size: number): Promise<MeasuredServer> {
    const probePort = await freePort();
    // Always a Node.js process: the virtual network of Docker would be part of the measured times.
    const server = await startServer({
      runtime: 'process',
      env: {
        SEED: 'false', // the random seed bookings would make the correct answers unknown
        NODE_OPTIONS: `--require ${JSON.stringify(path.join(__dirname, 'server-probe.cjs').replaceAll('\\', '/'))}`,
        PERF_PROBE_PORT: String(probePort),
      },
    });
    const measured = new MeasuredServer(size, server, `http://127.0.0.1:${probePort}`);
    try {
      await measured.fill();
    } catch (error) {
      await server.dispose();
      throw error;
    }
    return measured;
  }

  /** Stores the bookings through the API and checks that each one got the expected ID. */
  private async fill(): Promise<void> {
    for (const [index, booking] of buildBookings(this.size).entries()) {
      const response = await fetch(`${this.server.url}/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(booking),
      });
      const created = response.ok ? ((await response.json()) as { bookingid: number }) : undefined;
      if (created?.bookingid !== index + 1) throw new EnvironmentError(`Booking ${index + 1} was not stored as planned (HTTP ${response.status})`);
    }
    const stored = (await (await fetch(`${this.server.url}/booking`)).json()) as unknown[];
    if (stored.length !== this.size) throw new EnvironmentError(`${stored.length} instead of ${this.size} bookings are stored`);
  }

  async measure(name: string, load: Load, seed: number): Promise<Measurement> {
    let server: Promise<ServerState> | undefined;
    const result = await runLoad(this.server.url, this.size, name, load, seed, {
      onMeasuring: () => this.probe('/reset'),
      onSent: () => (server = this.probe<ServerState>('/snapshot')),
    });
    return { size: this.size, ...result, server: await server };
  }

  startProfile = () => this.probe('/profile/start');
  stopProfile = () => this.probe<CpuProfile>('/profile/stop');
  dispose = (logFile?: string) => this.server.dispose(logFile);

  private async probe<T = void>(action: string): Promise<T> {
    const response = await fetch(this.probeUrl + action);
    if (!response.ok) throw new EnvironmentError(`The server probe failed: ${await response.text()}`);
    return (await response.json()) as T;
  }
}

export interface CpuProfile {
  nodes: { id: number; callFrame: { functionName: string; url: string } }[];
  samples: number[];
  timeDeltas: number[];
}

/** The same load against prepared answers instead of the API. */
export async function measureStub(name: string, size: number, load: Load, fault: Fault = 'none'): Promise<Measurement> {
  const stub = forkScript('stub-server.ts');
  try {
    stub.send({ size, fault });
    const [url] = (await once(stub, 'message')) as [string];
    return { size, ...(await runLoad(url, size, name, load, 1)) };
  } finally {
    stub.kill();
  }
}

async function runLoad(
  url: string, size: number, name: string, load: Load, seed: number,
  { onMeasuring, onSent }: { onMeasuring?: () => unknown; onSent?: () => unknown } = {},
): Promise<LoadResult> {
  fs.mkdirSync(path.join(runDirectory, 'samples'), { recursive: true });
  const generator = forkScript('load-generator.ts');
  try {
    return await new Promise<LoadResult>((resolve, reject) => {
      generator.on('message', (message: { measuring?: true; sent?: true; result?: LoadResult }) => {
        if (message.measuring) onMeasuring?.();
        if (message.sent) onSent?.();
        if (message.result) resolve(message.result);
      });
      generator.once('exit', (code) => reject(new EnvironmentError(`The load generator stopped with exit code ${code}`)));
      const options: GeneratorOptions = { url, size, load, seed, samplesFile: path.join(runDirectory, 'samples', `${name}.csv`) };
      generator.send(options);
    });
  } finally {
    generator.kill();
  }
}

/** Node.js runs these TypeScript files itself. Older versions need the flag. */
function forkScript(file: string): ChildProcess {
  const execArgv = ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '--disable-warning=ExperimentalWarning'];
  if (!('typescript' in process.features && process.features.typescript)) execArgv.push('--experimental-strip-types');
  return fork(path.join(__dirname, file), { execArgv });
}

/** Stored for the summary, which is written when all tests are done. */
export function saveResult(name: string, data: unknown): void {
  const directory = path.join(runDirectory, 'results');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, `${name}.json`), JSON.stringify(data, null, 2));
}

/** The largest delay for sending requests that still allows a statement about the API. */
export const MAX_GENERATOR_DELAY = 10;
export const MAX_GENERATOR_UTILIZATION = 0.8;

export const generatorKeptUp = ({ generator }: LoadResult): boolean =>
  generator.delayP95 <= MAX_GENERATOR_DELAY && generator.utilization <= MAX_GENERATOR_UTILIZATION;

export const meetsLimits = (m: LoadResult): boolean =>
  !(m.search.p95 > LIMITS.searchP95) && !(m.booking.p95 > LIMITS.bookingP95) &&
  m.failurePercent < LIMITS.failurePercent && m.achievedPercent >= LIMITS.achievedPercent && m.incorrect === 0;
