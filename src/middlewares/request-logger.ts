import { randomUUID } from "node:crypto";

import type { RequestHandler } from "express";
import type { Logger } from "winston";

export const createRequestLogger =
  (logger: Logger): RequestHandler =>
  (request, response, next) => {
    const requestId = randomUUID();
    const started = performance.now();
    response.locals.requestId = requestId;
    response.setHeader("X-Request-Id", requestId);
    response.once("finish", () => {
      if (request.path.startsWith("/health") && response.statusCode < 400)
        return;
      logger.log(
        response.statusCode >= 500
          ? "error"
          : response.statusCode >= 400
            ? "warn"
            : "info",
        "HTTP request completed",
        {
          requestId,
          method: request.method,
          path: request.path,
          status: response.statusCode,
          durationMs: Math.round(performance.now() - started),
        },
      );
    });
    next();
  };
