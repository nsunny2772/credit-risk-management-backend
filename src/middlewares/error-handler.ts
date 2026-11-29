import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) return next(error);
  const type =
    error && typeof error === "object" && "type" in error
      ? error.type
      : undefined;
  const status =
    type === "entity.parse.failed"
      ? 400
      : type === "entity.too.large"
        ? 413
        : 500;
  response.status(status).json({
    requestId: response.locals.requestId,
    error: {
      code: status === 500 ? "INTERNAL_ERROR" : "INVALID_REQUEST",
      message:
        status === 500 ? "An unexpected error occurred" : "Invalid request",
    },
  });
};
