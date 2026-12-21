import { ENVIRONMENT_PREFIX } from './environment-error';

export const RESET_ANNOTATION = 'environment-reset';

export const CLEANUP_PREFIX = 'cleanup failed:';

export type FailureClass =
  | 'known defect' // the registered assertion of a known defect failed
  | 'new failure' // another check on the application failed: investigate as a possible defect
  | 'environment' // API unreachable, platform error, or data reset during the test
  | 'automation'; // the test code itself broke, or the test ran out of time

/** Removes colour codes and the "Error: " prefix, and returns the first line. */
export function headline(message: string): string {
  const plain = message.replace(/\u001b\[[0-9;]*m/g, '');
  const first = plain.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
  return first.replace(/^\s*\w*Error:\s*/, '').trim();
}

/** Classifies a failed test by its errors. A first diagnosis: every failure still needs a review. */
export function classifyFailure(errors: string[], options: { failsWith?: string; resetDetected: boolean }): FailureClass {
  if (options.resetDetected || errors.some((e) => headline(e).startsWith(ENVIRONMENT_PREFIX))) return 'environment';
  if (errors.length === 0 || !errors.every((e) => isAssertion(e) || isCleanupFailure(e))) return 'automation';
  // A failed cleanup means the API did not delete a booking, which no known defect covers.
  if (errors.some(isCleanupFailure)) return 'new failure';
  return options.failsWith !== undefined && headline(errors[0]) === options.failsWith ? 'known defect' : 'new failure';
}

const isAssertion = (message: string) => /expect(\.\w+)*\(/.test(message.replace(/\u001b\[[0-9;]*m/g, ''));
const isCleanupFailure = (message: string) => headline(message).startsWith(CLEANUP_PREFIX);
