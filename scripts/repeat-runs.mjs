// Runs the regression several times and compares the runs. Every run is an independent Playwright
// process with its own server and results folder. Failed runs are counted, never repeated.
//
//   node scripts/repeat-runs.mjs --runs 10                    ten runs, one after the other
//   node scripts/repeat-runs.mjs --runs 6 --simultaneous 2    three pairs at the same time
//   node scripts/repeat-runs.mjs --runs 5 -- --workers=1      options after -- go to Playwright
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { runs: { type: 'string', default: '10' }, simultaneous: { type: 'string', default: '1' }, name: { type: 'string', default: 'repeat' } },
});
const runs = Number(values.runs);
const simultaneous = Number(values.simultaneous);
if (!(Number.isInteger(runs) && runs > 0 && Number.isInteger(simultaneous) && simultaneous > 0)) throw new Error('--runs and --simultaneous must be positive integers');
if (!/^[\w-]+$/.test(values.name)) throw new Error('--name may only contain letters, digits, "-" and "_"');
if (process.env.API_BASE_URL) throw new Error('Remove API_BASE_URL: repeated runs only use servers of their own');

const root = path.resolve(import.meta.dirname, '..');
const id = `${values.name}-${randomUUID().slice(0, 6)}`;
const results = [];

for (let first = 1; first <= runs; first += simultaneous) {
  const batch = Array.from({ length: Math.min(simultaneous, runs - first + 1) }, (_, i) => first + i);
  results.push(...(await Promise.all(batch.map(runRegression))));
}

const clean = results.filter((r) => r.clean).length;
const seconds = results.map((r) => r.seconds).sort((a, b) => a - b);
const middle = Math.floor(seconds.length / 2);
const median = seconds.length % 2 ? seconds[middle] : (seconds[middle - 1] + seconds[middle]) / 2;
const report = [
  `## ${values.name}: ${clean} of ${runs} runs without a failure`,
  '',
  `${simultaneous} at a time${positionals.length ? `, options \`${positionals.join(' ')}\`` : ''}. Median ${median.toFixed(1)} s, from ${seconds[0].toFixed(1)} s to ${seconds.at(-1).toFixed(1)} s, including the start of the server.`,
  '',
  '| Run | Result | Workers | Passed | Failed | Not run | Seconds | Failure classes |',
  '|---|---|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.run} | ${r.clean ? 'clean' : '**failed**'} | ${r.workers} | ${r.passed} | ${r.failed} | ${r.notRun} | ${r.seconds.toFixed(1)} | ${r.classes || '-'} |`),
  '',
].join('\n');
const file = path.join(root, 'test-results', `${id}.md`);
fs.writeFileSync(file, report);
console.log(`\n${report}\nSaved in ${path.relative(root, file)}`);
process.exitCode = clean === runs ? 0 : 1;

async function runRegression(run) {
  const runId = `${id}-${run}`;
  const directory = path.join(root, 'test-results', runId);
  const started = performance.now();
  const child = spawn(
    process.execPath,
    [path.join(root, 'node_modules/@playwright/test/cli.js'), 'test', '--project=unit', '--project=api', '--project=integrity', '--grep-invert', '@known-defect', ...positionals],
    { cwd: root, env: { ...process.env, RUN_ID: runId }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const [exitCode] = await once(child, 'close');
  const seconds = (performance.now() - started) / 1000;

  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'output.txt'), output);
  const file = path.join(directory, 'summary.json');
  const summary = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { workers: '-', passed: 0, failed: 0, notRun: 0, resetsNoticed: 0, failures: [] };
  const clean = exitCode === 0 && summary.passed > 0 && summary.failed === 0 && summary.notRun === 0 && summary.resetsNoticed === 0;
  console.log(`Run ${run}: ${clean ? 'clean' : 'FAILED'}, ${summary.passed} passed, ${summary.failed} failed, ${seconds.toFixed(1)} s`);
  if (!clean) console.log(output);
  return { run, clean, seconds, ...summary, classes: [...new Set(summary.failures.map((f) => f.class))].join(', ') };
}
