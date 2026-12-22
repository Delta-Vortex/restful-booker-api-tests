import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import type { RunSummary } from '../reporters/failure-class-reporter';

const ROOT = path.resolve(__dirname, '..');

/** Runs the API tests in a Playwright process of their own, as a person or CI job would. */
export async function runApiTests(apiUrl: string, ...args: string[]): Promise<RunSummary & { exitCode: number | null; directory: string }> {
  const runId = `nested-${randomUUID().slice(0, 8)}`;
  const directory = path.join(ROOT, 'test-results', runId);
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules/@playwright/test/cli.js'), 'test', '--project=api', ...args], {
    cwd: ROOT,
    env: { ...process.env, API_BASE_URL: apiUrl, RUN_ID: runId },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stopNow = () => void child.kill('SIGKILL');
  process.once('exit', stopNow); // Ctrl+C ends a test without running its cleanup
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const [exitCode] = await once(child, 'close');
  process.off('exit', stopNow);

  const file = path.join(directory, 'summary.json');
  if (!fs.existsSync(file)) throw new Error(`The nested run wrote no summary:\n${output}`);
  return { ...(JSON.parse(fs.readFileSync(file, 'utf8')) as RunSummary), exitCode, directory };
}
