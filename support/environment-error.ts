export const ENVIRONMENT_PREFIX = 'ENVIRONMENT:';

/** The API could not be reached or did not answer itself. Never evidence of an application defect. */
export class EnvironmentError extends Error {
  constructor(message: string) {
    super(`${ENVIRONMENT_PREFIX} ${message}`);
    this.name = 'EnvironmentError';
  }
}

/**
 * Statuses produced by the hosting platform or by throttling, not by the application.
 * 500 is NOT included: it comes from the application and must be judged by the test.
 */
export const PLATFORM_STATUSES = [429, 502, 503, 504];
