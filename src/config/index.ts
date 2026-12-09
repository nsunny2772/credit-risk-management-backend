import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import * as yup from "yup";

config({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  quiet: true,
});
const schema = yup.object({
  S3_PRESIGNED_UPLOAD_EXPIRY_SECONDS: yup
    .number()
    .integer()
    .min(60)
    .max(900)
    .default(600),
  S3_PRESIGNED_DOWNLOAD_EXPIRY_SECONDS: yup
    .number()
    .integer()
    .min(30)
    .max(300)
    .default(60),
  REDIS_URL: yup
    .string()
    .test("redis-url", "Invalid Redis URL", (value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        return (
          ["redis:", "rediss:"].includes(url.protocol) &&
          /^\/\d*$/.test(url.pathname || "/")
        );
      } catch {
        return false;
      }
    })
    .default(""),
  POLICY_QUEUE_NAME: yup
    .string()
    .matches(/^[a-zA-Z][a-zA-Z0-9_-]{0,99}$/)
    .default("document-processing"),
  JOB_QUEUE_PREFIX: yup
    .string()
    .matches(/^[a-zA-Z][a-zA-Z0-9_-]{0,99}$/)
    .default("credit-risk-underwriting"),
  WORKER_CONCURRENCY: yup.number().integer().min(1).max(10).default(2),
  WORKER_HEALTH_PORT: yup.number().integer().min(1).max(65535).default(3002),
  JOB_MAX_ATTEMPTS: yup.number().integer().min(1).max(10).default(3),
  JOB_BACKOFF_MS: yup.number().integer().min(100).max(60000).default(1000),
  APPLICATION_MODE: yup
    .string()
    .oneOf(["underwriting", "legacy_demo"])
    .default("underwriting"),
  EVIDENCE_ENABLED: yup.boolean().default(false),
  INVESTIGATIONS_ENABLED: yup.boolean().default(false),
  HOST: yup.string().default("127.0.0.1"),
  PORT: yup.number().integer().min(1).max(65535).default(3001),
  NODE_ENV: yup
    .string()
    .oneOf(["development", "test", "production"])
    .default("development"),
  CORS_ORIGIN: yup.string().url().default("http://127.0.0.1:5173"),
  RATE_LIMIT_WINDOW_MS: yup
    .number()
    .integer()
    .min(1000)
    .max(2147483647)
    .default(900000),
  RATE_LIMIT_MAX: yup.number().integer().min(1).default(100),
  TRUST_PROXY_HOPS: yup.number().integer().min(0).max(10).default(0),
  LOG_LEVEL: yup.string().oneOf(["error", "warn", "info", "debug", "silent"]),
});

export const loadConfig = (env: NodeJS.ProcessEnv = process.env) => {
  let settings: yup.InferType<typeof schema>;
  try {
    settings = schema.validateSync(env, {
      abortEarly: false,
      stripUnknown: true,
    });
  } catch {
    throw new Error("Invalid environment configuration");
  }
  const databaseUrl = (env.DATABASE_URL ?? "")
    .trim()
    .replace(/^(['"])(.*)\1$/, "$2");
  return {
    jobQueuePrefix: settings.JOB_QUEUE_PREFIX,
    redisUrl: settings.REDIS_URL,
    policyQueueName: settings.POLICY_QUEUE_NAME,
    workerConcurrency: settings.WORKER_CONCURRENCY,
    workerHealthPort: settings.WORKER_HEALTH_PORT,
    jobMaxAttempts: settings.JOB_MAX_ATTEMPTS,
    jobBackoffMs: settings.JOB_BACKOFF_MS,
    s3Region: (env.AWS_REGION ?? env.AWS_DEFAULT_REGION ?? "").trim(),
    s3Bucket: (env.S3_DOCUMENT_BUCKET ?? env.S3_BUCKET ?? "").trim(),
    s3UploadExpirySeconds: settings.S3_PRESIGNED_UPLOAD_EXPIRY_SECONDS,
    s3DownloadExpirySeconds: settings.S3_PRESIGNED_DOWNLOAD_EXPIRY_SECONDS,
    embeddingUrl: (env.EMBEDDING_URL ?? "http://127.0.0.1:8081").trim(),
    embeddingApiKey: (env.EMBEDDING_API_KEY ?? "").trim(),
    embeddingRevision: (env.EMBEDDING_REVISION ?? "").trim(),
    applicationMode: settings.APPLICATION_MODE,
    authBaseUrl: (env.NEON_AUTH_BASE_URL ?? "").trim(),
    authJwksUrl: (env.NEON_AUTH_JWKS_URL ?? "").trim(),
    authIssuer: (env.NEON_AUTH_ISSUER ?? "").trim(),
    authAudience: (env.NEON_AUTH_AUDIENCE ?? "").trim(),
    ocrPython: (env.OCR_PYTHON ?? "").trim(),
    ocrCacheDirectory: (env.OCR_CACHE_DIRECTORY ?? "").trim(),
    evidenceEnabled: settings.EVIDENCE_ENABLED,
    investigationsEnabled: settings.INVESTIGATIONS_ENABLED,
    grokApiKey: (env.XAI_API_KEY ?? "").trim(),
    grokModel: (env.XAI_MODEL ?? "").trim(),
    host: settings.HOST,
    port: settings.PORT,
    databaseUrl,
    corsOrigin: settings.CORS_ORIGIN,
    rateLimitWindowMs: settings.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: settings.RATE_LIMIT_MAX,
    trustProxyHops: settings.TRUST_PROXY_HOPS,
    logLevel:
      settings.LOG_LEVEL ?? (settings.NODE_ENV === "test" ? "silent" : "info"),
  };
};

export type Config = ReturnType<typeof loadConfig>;
