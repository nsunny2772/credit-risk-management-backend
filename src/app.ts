import { extname } from "node:path";

import express from "express";

import type { HealthDatabase } from "@connection/database";
import { createRoutes } from "@routes";
import { errorHandler } from "@middlewares/error-handler";
import { loadConfig, type Config } from "@config";
import { registerSecurity } from "@middlewares/security";
import { createRequestLogger } from "@middlewares/request-logger";
import { createLogger } from "@utils/logger";

export const createApp = ({
  database,
  frontendDir,
  config = loadConfig(),
}: {
  database: HealthDatabase;
  frontendDir?: string;
  config?: Config;
}) => {
  const app = express();
  app.disable("x-powered-by");
  app.use(createRequestLogger(createLogger(config.logLevel)));
  registerSecurity(app, config);
  app.use(express.json({ limit: "64kb" }));
  app.use(createRoutes(database));
  if (frontendDir) {
    app.use(express.static(frontendDir));
    app.get("/{*path}", (request, response, next) => {
      const reservedPath = ["/api", "/health", "/assets"].some(
        (prefix) =>
          request.path === prefix || request.path.startsWith(`${prefix}/`),
      );
      if (reservedPath || extname(request.path) || !request.accepts("html"))
        return next();
      response.sendFile("index.html", { root: frontendDir });
    });
  }
  app.use((_request, response) =>
    response.status(404).json({
      error: { code: "NOT_FOUND", message: "Route not found" },
      requestId: response.locals.requestId,
    }),
  );
  app.use(errorHandler);
  return app;
};
