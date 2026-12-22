import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface ProxiedRequest {
  method: string;
  path: string;
  /** Parsed JSON, or undefined when the request has no JSON body. */
  body: any;
}

export interface Reply {
  status: number;
  contentType: string;
  body: string;
}

/** Decides what the client gets. `undefined` closes the connection without an answer. */
export type Intercept = (request: ProxiedRequest, forward: () => Promise<Reply>) => Promise<Reply | undefined>;

/**
 * Stands between the tests and a real server to cause a failure at an exact request, so that no
 * scenario depends on timing. The application itself is never changed.
 */
export async function startFaultProxy(target: string, intercept: Intercept): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer(async (incoming, outgoing) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(chunk);
      const raw = Buffer.concat(chunks);
      const { method = 'GET', url: path = '/', headers } = incoming;

      const forward = async (): Promise<Reply> => {
        const sent = Object.fromEntries(['accept', 'content-type', 'cookie', 'authorization'].filter((h) => headers[h]).map((h) => [h, String(headers[h])]));
        const response = await fetch(target + path, { method, headers: sent, body: raw.length > 0 ? raw : undefined });
        return { status: response.status, contentType: response.headers.get('content-type') ?? '', body: await response.text() };
      };

      const reply = await intercept({ method, path, body: parse(raw.toString()) }, forward);
      if (!reply) return void incoming.socket.destroy();
      outgoing.writeHead(reply.status, { 'content-type': reply.contentType, connection: 'close' }).end(reply.body);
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
