// Opens the HTML report of the latest run, or of the run given as argument.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const results = path.join(root, 'test-results');
const reports = (fs.existsSync(results) ? fs.readdirSync(results) : [])
  .filter((run) => !process.argv[2] || run === process.argv[2])
  .map((run) => path.join(results, run, 'report'))
  .filter((report) => fs.existsSync(path.join(report, 'index.html')))
  .sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs);
if (reports.length === 0) throw new Error('No report found. Run the tests first.');
spawn(process.execPath, [path.join(root, 'node_modules/@playwright/test/cli.js'), 'show-report', reports.at(-1)], { stdio: 'inherit' });
