import winston from "winston";

import { LogLevel } from "@src/types/logger.types";

export const createLogger = (level: string) =>
  winston.createLogger({
    level: level === LogLevel.SILENT ? LogLevel.INFO : level,
    silent: level === LogLevel.SILENT,
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.json(),
    ),
    defaultMeta: { service: "credit-risk-api" },
    transports: [new winston.transports.Console()],
  });
