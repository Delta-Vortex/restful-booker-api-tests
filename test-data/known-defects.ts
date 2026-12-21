/**
 * Confirmed application defects (docs/BUG-REPORTS.md). Their tests keep the normal assertions and
 * FAIL while the defect exists. The tag lets CI run them in a job of their own.
 *
 * `failsWith` is the message of the assertion that is expected to fail first. Any other failure of
 * the same test is reported as new instead of being counted as the known defect.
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
} as const;

export type BugId = keyof typeof bugs;
export const KNOWN_DEFECT_TAG = '@known-defect';

/** Test details for a test that fails because of a known defect. */
export function knownDefect(bugId: BugId, failsWith: string) {
  return {
    tag: KNOWN_DEFECT_TAG,
    annotation: [
      { type: 'issue', description: `${bugId}: ${bugs[bugId]}` },
      { type: 'fails-with', description: failsWith },
    ],
  };
}
