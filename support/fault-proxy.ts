import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { isLocal } from '../environment/target';

export interface ProxiedRequest {
  method: string;
  path: string;
  /** Parsed JSON, or undefined when the request has no JSON body. */
  body: any;
  /** The connection carried an earlier request. */
  connectionReused: boolean;
}

export interface Reply {
  status: number;
  contentType: string;
  body: string;
}

/** Decides what the client gets. `undefined` closes the connection without an answer. */
export type Intercept = (request: ProxiedRequest, forward: () => Promise<Reply>) => Promise<Reply | undefined>;

const FORWARDED_HEADERS = ['accept', 'content-type', 'cookie', 'authorization', 'idempotency-key', 'if-match'];

/**
 * Stands between the tests and a real server to cause a failure at an exact request, so that no
 * scenario depends on timing. The application itself is never changed. Only for local servers.
 *
 * @param keepAlive Lets the client use a connection again, as a browser normally does.
 */
export async function startFaultProxy(target: string, intercept: Intercept, { keepAlive = false } = {}): Promise<{ url: string; close: () => Promise<void> }> {
  if (!isLocal(target)) throw new Error(`${target} is not a local server. Failures may only be caused on a local one.`);
  const usedConnections = new WeakSet<object>();
  const server = http.createServer(async (incoming, outgoing) => {
    const connectionReused = usedConnections.has(incoming.socket);
    usedConnections.add(incoming.socket);
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(chunk);
      const raw = Buffer.concat(chunks);
      const { method = 'GET', url: path = '/', headers } = incoming;

      const forward = async (): Promise<Reply> => {
        const sent = Object.fromEntries(FORWARDED_HEADERS.filter((h) => headers[h]).map((h) => [h, String(headers[h])]));
        const response = await fetch(target + path, { method, headers: sent, body: raw.length > 0 ? raw : undefined });
        return { status: response.status, contentType: response.headers.get('content-type') ?? '', body: await response.text() };
      };

      const reply = await intercept({ method, path, body: parse(raw.toString()), connectionReused }, forward);
      if (!reply) return void incoming.socket.destroy();
      outgoing.writeHead(reply.status, { 'content-type': reply.contentType, ...(!keepAlive && { connection: 'close' }) }).end(reply.body);
    } catch {
      incoming.socket.destroy(); // the server behind the proxy is down
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, 'close');
    },
  };
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
