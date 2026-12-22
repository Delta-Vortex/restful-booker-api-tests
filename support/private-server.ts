import { expect, test as base } from '@playwright/test';
import { BookerClient } from '../api/booker-client';
import { startServer, type BookerServer } from '../environment/booker-server';

/** Every test gets a server of its own, so it can restart or damage it without affecting other tests. */
export const test = base.extend<{ server: BookerServer; api: BookerClient }>({
  server: async ({}, use) => {
    const server = await startServer();
    await use(server);
    await server.dispose();
  },
  api: async ({ playwright, server }, use) => {
    const context = await playwright.request.newContext({ baseURL: server.url });
    await use(new BookerClient(context));
    await context.dispose();
  },
});

export const restart = async (server: BookerServer) => {
  await server.kill();
  await server.start();
};

export { expect };
