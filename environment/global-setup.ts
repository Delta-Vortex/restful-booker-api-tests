import path from 'node:path';
import type { FullConfig } from '@playwright/test';
import { runDirectory } from '../playwright.config';
import { startServer } from './booker-server';
import { isLocal } from './target';

/** Gives the run its own API, unless API_BASE_URL names one. Returns the teardown. */
export default async function globalSetup(config: FullConfig): Promise<(() => Promise<void>) | void> {
  const given = process.env.API_BASE_URL;
  if (given) {
    // The command line can override the configuration, so this is checked here again.
    const repeated = config.projects.some((project) => project.repeatEach > 1);
    if (!isLocal(given) && (config.workers > 1 || repeated)) {
      throw new Error(`${given} is not a local server. Parallel or repeated tests may only use a local one.`);
    }
    return;
  }

  const server = await startServer();
  process.env.API_BASE_URL = server.url; // passed on to the workers
  return () => server.dispose(path.join(runDirectory, 'server.log'));
}
