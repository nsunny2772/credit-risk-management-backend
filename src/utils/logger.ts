import winston from "winston";

export const createLogger = (level: string) =>
  winston.createLogger({
    level: level === "silent" ? "info" : level,
    silent: level === "silent",
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json(),
    ),
    defaultMeta: { service: "credit-risk-api" },
    transports: [new winston.transports.Console()],
  });
