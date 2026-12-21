import { test } from '@playwright/test';
import { BookerClient } from '../api/booker-client';

// The free host may need time to wake up. If the API cannot be reached, the API tests do not run,
// and the run is reported as an environment failure instead of a list of false defects.
test('preflight: the API can be reached', async ({ request }) => {
  await new BookerClient(request).ping(); // the status itself is judged by API-001
});
