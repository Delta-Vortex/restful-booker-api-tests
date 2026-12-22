import { REGISTERED_ANNOTATION, type RegisteredFailure } from '../support/failure-class';

/**
 * Confirmed application defects (docs/BUG-REPORTS.md). Their tests keep the normal assertions and
 * FAIL while the defect exists. The tag lets CI run them in a job of their own.
 *
 * Each test registers the wrong behaviour of the API and every check that fails because of it. If the
 * behaviour changes (e.g. HTTP 500 instead of 200) or another check fails too, the failure is
 * reported as new instead of being counted as the known defect.
 * When a defect is fixed its tests pass: re-test it, then remove knownDefect() from those tests.
 */
export const bugs = {
  'BUG-001': 'Bookings with empty names are accepted',
  'BUG-002': 'Missing required fields cause HTTP 500 instead of a client error',
  'BUG-003': 'Bookings with a negative total price are accepted',
  'BUG-004': 'Bookings with checkout before checkin are accepted',
  'BUG-005': 'Partial update of one booking date destroys the other date',
  'BUG-006': 'Checkin filter excludes bookings on the exact date',
  'BUG-007': 'Checkout filter returns earlier instead of later checkouts',
  'BUG-008': 'Decimals of the total price are cut off',
  'BUG-010': 'Bookings are saved although the API answers with an error',
  'BUG-011': 'An interrupted creation cannot be repeated without a duplicate',
  'BUG-012': 'A repeated update overwrites a newer one, If-Match is ignored',
  'BUG-013': 'Changing a booking that no longer exists is answered with 405',
  'BUG-014': 'A request with an old ID changes the booking of another guest after a restart',
  'BUG-015': 'An update can change the ID of a booking and damage other bookings',
} as const;

export type BugId = keyof typeof bugs;
export const KNOWN_DEFECT_TAG = '@known-defect';

/** Test details for a test that fails because of a known defect. */
export function knownDefect(bugId: BugId, registered: RegisteredFailure) {
  return {
    tag: KNOWN_DEFECT_TAG,
    annotation: [
      { type: 'issue', description: `${bugId}: ${bugs[bugId]}` },
      { type: REGISTERED_ANNOTATION, description: JSON.stringify(registered) },
    ],
  };
}
