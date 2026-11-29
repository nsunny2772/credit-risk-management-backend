import { once } from "node:events";

import type { Express } from "express";

export const withServer = async <T>(
  app: Express,
  run: (baseUrl: string) => Promise<T>,
): Promise<T> => {
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Test server did not bind a TCP port");
    return await run(`http://127.0.0.1:${address.port}`);
  } finally {
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    }
  }
};
