import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/** A local HTTP server standing in for Google's key address, to simulate its failures. */
export interface FakeKeyServer {
  readonly url: string;
  close(): Promise<void>;
}

export async function startFakeKeyServer(handler: RequestListener): Promise<FakeKeyServer> {
  const server: Server = createServer(handler);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}/oauth2/v3/certs`,
    close: () =>
      new Promise<void>((resolve) => {
        // Hanging requests (the timeout case) would otherwise keep the server open.
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}

/** How Google's key address can fail, each as a request handler. */
export const KEY_SERVER_FAILURES: readonly [string, RequestListener][] = [
  [
    "answers 500",
    (_request, response) => {
      response.writeHead(500).end("internal error");
    },
  ],
  [
    "answers 404",
    (_request, response) => {
      response.writeHead(404).end();
    },
  ],
  [
    "answers something that is not JSON",
    (_request, response) => {
      response.writeHead(200, { "content-type": "text/html" }).end("<html>maintenance</html>");
    },
  ],
  [
    "answers JSON that is not a key set",
    (_request, response) => {
      response.writeHead(200, { "content-type": "application/json" }).end('{"error":"x"}');
    },
  ],
  [
    "does not answer in time",
    () => {
      // Never responds: the verifier's timeout must end the wait.
    },
  ],
];

/** A port nothing listens on: the connection is refused, as when Google is unreachable. */
export const UNREACHABLE_KEYS_URL = "http://127.0.0.1:1/oauth2/v3/certs";
