import { ENVIRONMENT_PREFIX } from './environment-error';

export const RESET_ANNOTATION = 'environment-reset';
/** On a test that is not affected itself: the reset happened before it started. */
export const RESET_NOTICE_ANNOTATION = 'environment-reset-noticed';
export const REGISTERED_ANNOTATION = 'registered-defect';
export const OBSERVED_ANNOTATION = 'observed-behaviour';
export const CLEANUP_PREFIX = 'cleanup failed:';

export type FailureClass =
  | 'known defect' // the registered defect, with exactly the registered behaviour
  | 'new failure' // any other failed check on the application: investigate as a possible defect
  | 'environment' // API unreachable, platform error, or data reset during the test
  | 'automation'; // the test code itself broke, or the test ran out of time

/** What a known defect does: the wrong behaviour of the API and every check that fails because of it. */
export interface RegisteredFailure {
  behaviour: string;
  failsWith: string[];
}

/** Removes colour codes and the "Error: " prefix, and returns the first line. */
export function headline(message: string): string {
  const plain = message.replace(/\u001b\[[0-9;]*m/g, '');
  const first = plain.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
  return first.replace(/^\s*\w*Error:\s*/, '').trim();
}

interface FailureContext {
  registered?: RegisteredFailure;
  /** Behaviour recorded by the test (support/checks.ts). */
  observed?: string;
  resetDetected: boolean;
}

/** Classifies a failed test by its errors. A first diagnosis: every failure still needs a review. */
export function classifyFailure(errors: string[], { registered, observed, resetDetected }: FailureContext): FailureClass {
  if (resetDetected || errors.some((e) => headline(e).startsWith(ENVIRONMENT_PREFIX))) return 'environment';
  if (errors.length === 0 || !errors.every((e) => isAssertion(e) || isCleanupFailure(e))) return 'automation';

  // Same behaviour AND exactly the registered checks. The same failed check with another behaviour,
  // or one more failed check, is something new.
  const failed = errors.map(headline);
  const asRegistered =
    registered !== undefined &&
    observed === registered.behaviour &&
    failed.length === registered.failsWith.length &&
    failed.every((message, i) => message === registered.failsWith[i]);
  return asRegistered ? 'known defect' : 'new failure';
}

const isAssertion = (message: string) => /expect(\.\w+)*\(/.test(message.replace(/\u001b\[[0-9;]*m/g, ''));
const isCleanupFailure = (message: string) => headline(message).startsWith(CLEANUP_PREFIX);
