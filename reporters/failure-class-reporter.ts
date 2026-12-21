import fs from 'node:fs';
import path from 'node:path';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestError } from '@playwright/test/reporter';
import { classifyFailure, headline, OBSERVED_ANNOTATION, REGISTERED_ANNOTATION, RESET_ANNOTATION } from '../support/failure-class';
import { KNOWN_DEFECT_TAG } from '../test-data/known-defects';

/** Lists every failure with its class (support/failure-class.ts). It never changes the run's result. */
export default class FailureClassReporter implements Reporter {
  private suite?: Suite;
  private file: string;
  private readonly globalErrors: string[] = [];

  constructor(options: { outputFile?: string } = {}) {
    this.file = options.outputFile ?? 'test-results/summary.md';
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.suite = suite;
    this.file = path.resolve(config.configFile ? path.dirname(config.configFile) : config.rootDir, this.file);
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
    const rows = failed.map(describe);
    const fixed = passed.filter((t) => t.tags.includes(KNOWN_DEFECT_TAG));

    const lines = [
      '## API test results',
      '',
      `Run status: **${result.status}**. ${passed.length} passed, ${failed.length} failed, ${notRun} not run.`,
      '',
    ];
    if (rows.length > 0) {
      lines.push('| Class | Defect | Test | Observed behaviour | Failed checks |', '|---|---|---|---|---|');
      lines.push(...rows.map((r) => `| ${r.map(escape).join(' | ')} |`), '');
    }
    for (const t of fixed) lines.push(`- Known defect passed, re-test it: ${escape(t.title)}`);
    for (const e of this.globalErrors) lines.push(`- Error outside a test: ${escape(e)}`);

    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, lines.join('\n') + '\n');

    const counts = new Map<string, number>();
    for (const [cls] of rows) counts.set(cls, (counts.get(cls) ?? 0) + 1);
    if (counts.size > 0) console.log(`\n  Failures by class: ${[...counts].map(([c, n]) => `${n} ${c}`).join(', ')}`);
  }
}

function describe(test: TestCase): string[] {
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
  return [cls, find('issue')?.split(':')[0] ?? '-', test.title, observed || '-', errors.map(headline).join('; ') || result.status];
}

const escape = (text: string) => text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
