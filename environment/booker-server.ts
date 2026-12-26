import { execFile, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { devDependencies } from '../package.json';

const ROOT = path.resolve(__dirname, '..');
/** The application version under test. package.json is the only place that defines it. */
export const APP_COMMIT = devDependencies['restful-booker'].split('#')[1];

const START_TIMEOUT = 30_000;
const POLL_INTERVAL = 50;
const PORT_ATTEMPTS = 5;

/** A private Restful Booker. Its data lives in memory, so every start begins with ten seed bookings. */
export interface BookerServer {
  readonly url: string;
  /** Ends the server at once, like a crash. The address stays the same for the next start(). */
  kill(): Promise<void>;
  start(): Promise<void>;
  /** Removes the server and saves its log. */
  dispose(logFile?: string): Promise<void>;
}

export interface ServerOptions {
  /** Default: BOOKER_RUNTIME, or Docker. */
  runtime?: string;
  /** More environment variables for the application. Only for the runtime "process". */
  env?: Record<string, string>;
}

/** Starts a server of its own on a free port, in Docker or as a Node.js process. */
export async function startServer({ runtime = process.env.BOOKER_RUNTIME || 'docker', env = {} }: ServerOptions = {}): Promise<BookerServer> {
  if (runtime !== 'docker' && runtime !== 'process') throw new Error(`BOOKER_RUNTIME must be "docker" or "process", not "${runtime}"`);
  if (runtime === 'docker') await requireDocker();

  // Another program can take the port between the check and the start. Only that case is repeated.
  for (let attempt = 1; ; attempt++) {
    const port = await freePort();
    const server = runtime === 'docker' ? new DockerServer(port) : new ProcessServer(port, env);
    try {
      await server.start();
      return server;
    } catch (error) {
      await server.dispose();
      const portTaken = /EADDRINUSE|address already in use|port is already allocated|ports are not available/i.test(String(error));
      if (!portTaken || attempt === PORT_ATTEMPTS) throw error;
    }
  }
}

class ProcessServer implements BookerServer {
  readonly url: string;
  private child?: ChildProcess;
  private log = '';

  constructor(private readonly port: number, private readonly env: Record<string, string>) {
    this.url = `http://127.0.0.1:${port}`;
  }

  async start(): Promise<void> {
    const child = spawn(process.execPath, [path.join(ROOT, 'node_modules/restful-booker/bin/www')], {
      env: { ...process.env, PORT: String(this.port), SEED: 'true', TZ: 'UTC', DEBUG: 'restful-booker-v2:server', ...this.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.child = child;
    process.once('exit', this.stopNow); // Ctrl+C ends a test without running its cleanup
    let output = '';
    // Waits for the application's own message. An answer on the port could come from another server.
    let timer: NodeJS.Timeout | undefined;
    const started = new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Restful Booker did not start in time:\n${output}`)), START_TIMEOUT);
      const onData = (chunk: Buffer) => {
        this.log += chunk;
        output += chunk;
        if (output.includes('Listening on')) resolve();
      };
      child.stdout.on('data', onData);
      child.stderr.on('data', onData);
      child.once('error', reject);
      child.once('close', (code) => reject(new Error(`Restful Booker stopped with exit code ${code}:\n${output}`)));
    });
    await started.finally(() => clearTimeout(timer));
  }

  private readonly stopNow = () => void this.child?.kill('SIGKILL');

  async kill(): Promise<void> {
    process.off('exit', this.stopNow);
    const child = this.child;
    this.child = undefined;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, 'close');
    child.kill('SIGKILL');
    await closed;
    this.log += '--- server stopped ---\n';
  }

  async dispose(logFile?: string): Promise<void> {
    await this.kill();
    saveLog(logFile, this.log);
  }
}

class DockerServer implements BookerServer {
  readonly url: string;
  /** Unique, so a run only ever stops and removes its own container. */
  private readonly project = `booker-${randomUUID().slice(0, 12)}`;

  constructor(private readonly port: number) {
    this.url = `http://127.0.0.1:${port}`;
  }

  private readonly removeNow = () => void spawnSync('docker', this.arguments('down', '--volumes', '--timeout', '0'), { env: this.env() });

  async start(): Promise<void> {
    process.off('exit', this.removeNow);
    process.once('exit', this.removeNow); // Ctrl+C ends a test without running its cleanup
    await this.compose('up', '--detach');
    const deadline = Date.now() + START_TIMEOUT;
    while (!(await answers(this.url))) {
      if (Date.now() > deadline) throw new Error(`Restful Booker did not start in time:\n${await this.logs()}`);
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
    }
  }

  kill = async (): Promise<void> => void (await this.compose('kill'));

  async dispose(logFile?: string): Promise<void> {
    if (logFile) saveLog(logFile, await this.logs());
    await this.compose('down', '--volumes', '--timeout', '0');
    process.off('exit', this.removeNow);
  }

  private logs = () => this.compose('logs', '--no-color', '--no-log-prefix');

  private arguments = (...args: string[]) => ['compose', '--project-name', this.project, '--file', path.join(__dirname, 'docker-compose.yml'), ...args];
  private env = () => ({ ...process.env, BOOKER_PORT: String(this.port), BOOKER_COMMIT: APP_COMMIT });

  private async compose(...args: string[]): Promise<string> {
    const { stdout } = await exec('docker', this.arguments(...args), { env: this.env(), maxBuffer: 64 * 1024 * 1024 });
    return stdout;
  }
}

const exec = promisify(execFile);

async function requireDocker(): Promise<void> {
  try {
    await exec('docker', ['info']);
  } catch {
    throw new Error('Docker is not available. Start Docker, or set BOOKER_RUNTIME=process to run the API without it.');
  }
}

async function answers(url: string): Promise<boolean> {
  try {
    return (await fetch(`${url}/ping`, { signal: AbortSignal.timeout(1_000) })).status === 201;
  } catch {
    return false;
  }
}

export async function freePort(): Promise<number> {
  const probe = net.createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address() as net.AddressInfo;
  probe.close();
  await once(probe, 'close');
  return port;
}

function saveLog(file: string | undefined, log: string): void {
  if (!file) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, log);
}
