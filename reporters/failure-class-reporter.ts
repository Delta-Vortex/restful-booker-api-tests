import fs from 'node:fs';
import path from 'node:path';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestError } from '@playwright/test/reporter';
import { classifyFailure, headline, OBSERVED_ANNOTATION, REGISTERED_ANNOTATION, RESET_ANNOTATION, RESET_NOTICE_ANNOTATION, type FailureClass } from '../support/failure-class';
import { KNOWN_DEFECT_TAG } from '../test-data/known-defects';

interface Failure {
  class: FailureClass;
  defect: string;
  test: string;
  observed: string;
  checks: string;
}

/** Contents of summary.json, for scripts and tests that judge a complete run. */
export interface RunSummary {
  status: FullResult['status'];
  api: string;
  workers: number;
  durationMs: number;
  passed: number;
  failed: number;
  notRun: number;
  /** Resets seen between two tests of a worker. One reset is counted once for every worker that sees it. */
  resetsNoticed: number;
  failures: Failure[];
  globalErrors: string[];
}

/**
 * Lists every failure with its class (support/failure-class.ts) in summary.md and summary.json.
 * It never changes the run's result.
 */
export default class FailureClassReporter implements Reporter {
  private suite?: Suite;
  private workers = 0;
  private readonly directory: string;
  private readonly globalErrors: string[] = [];

  constructor(options: { outputDir: string }) {
    this.directory = options.outputDir;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.suite = suite;
    this.workers = config.workers;
  }

  onError(error: TestError): void {
    this.globalErrors.push(headline(error.message ?? 'unknown error'));
  }

  onEnd(result: FullResult): void {
    const tests = this.suite?.allTests() ?? [];
    if (tests.length === 0 && this.globalErrors.length === 0) return;

    const passed = tests.filter((t) => t.outcome() === 'expected');
    const failed = tests.filter((t) => t.outcome() === 'unexpected' && t.results.length > 0 && t.results.at(-1)!.status !== 'skipped');
    const notRun = tests.length - passed.length - failed.length;
    const failures = failed.map(describe);
    const fixed = passed.filter((t) => t.tags.includes(KNOWN_DEFECT_TAG));
    const resetsNoticed = tests.flatMap((t) => t.results.flatMap((r) => r.annotations)).filter((a) => a.type === RESET_NOTICE_ANNOTATION).length;

    const summary: RunSummary = {
      status: result.status,
      api: process.env.API_BASE_URL ?? 'not started',
      workers: this.workers,
      durationMs: Math.round(result.duration),
      passed: passed.length,
      failed: failed.length,
      notRun,
      resetsNoticed,
      failures,
      globalErrors: this.globalErrors,
    };

    const lines = [
      '## API test results',
      '',
      `Run status: **${result.status}**. ${passed.length} passed, ${failed.length} failed, ${notRun} not run.`,
      `${summary.api}, ${this.workers} ${this.workers === 1 ? 'worker' : 'workers'}, ${(summary.durationMs / 1000).toFixed(1)} s.`,
      '',
    ];
    if (failures.length > 0) {
      lines.push('| Class | Defect | Test | Observed behaviour | Failed checks |', '|---|---|---|---|---|');
      lines.push(...failures.map((f) => `| ${[f.class, f.defect, f.test, f.observed, f.checks].map(escape).join(' | ')} |`), '');
    }
    for (const t of fixed) lines.push(`- Known defect passed, re-test it: ${escape(t.title)}`);
    if (resetsNoticed > 0) lines.push('- The server lost its data during the run. It restarted, or somebody reset it.');
    for (const e of this.globalErrors) lines.push(`- Error outside a test: ${escape(e)}`);

    fs.mkdirSync(this.directory, { recursive: true });
    fs.writeFileSync(path.join(this.directory, 'summary.md'), lines.join('\n') + '\n');
    fs.writeFileSync(path.join(this.directory, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');

    const counts = new Map<string, number>();
    for (const f of failures) counts.set(f.class, (counts.get(f.class) ?? 0) + 1);
    if (counts.size > 0) console.log(`\n  Failures by class: ${[...counts].map(([c, n]) => `${n} ${c}`).join(', ')}`);
  }
}

function describe(test: TestCase): Failure {
  const result = test.results.at(-1)!;
  const annotations = [...test.annotations, ...result.annotations];
  const find = (type: string) => annotations.find((a) => a.type === type)?.description;
  const errors = result.errors.map((e) => e.message ?? String(e.value ?? ''));
  const registered = find(REGISTERED_ANNOTATION);
  // Result annotations repeat the test's own; the behaviour is only recorded while the test runs.
  const observed = result.annotations.filter((a) => a.type === OBSERVED_ANNOTATION).map((a) => a.description).join('; ');
  const cls = classifyFailure(errors, {
    registered: registered === undefined ? undefined : JSON.parse(registered),
    observed,
    resetDetected: annotations.some((a) => a.type === RESET_ANNOTATION),
  });
  return {
    class: cls,
    defect: find('issue')?.split(':')[0] ?? '-',
    test: test.title,
    observed: observed || '-',
    checks: errors.map(headline).join('; ') || result.status,
  };
}

const escape = (text: string) => text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
