import { Worker, UnrecoverableError, DelayedError } from "bullmq";

import { JobType, JobErrorCategory } from "@constants/job.constants";
import {
  policyDocumentJobSchema,
  policyDocumentJobId,
} from "@src/jobs/policyDocument.job";
import createPolicyDocumentProcessor from "@src/processors/policyDocument.processor";
import createExtractionRepository from "@repositories/extraction.repository";
import createTextractService from "@services/documentService/textract.service";
import { ProcessingDeferredError } from "@utils/processing-deferred-error";
import createProcessingRepository from "@repositories/processing.repository";
import type { WorkerDependencies } from "@src/types/job.types";
import { createRedisConnection } from "@utils/redis-connection";

const createWorkerService = ({
  config,
  database,
  storage,
  logger,
  textract,
}: WorkerDependencies) => {
  if (!config.redisUrl || !database.configured || !storage.configured)
    throw new Error(
      "Worker requires configured Redis, PostgreSQL and document storage",
    );
  const repository = createProcessingRepository({ database });
  const processor = createPolicyDocumentProcessor({
    repository,
    config,
    storage,
    logger,
    textract: textract ?? createTextractService({ config }),
    extractions: createExtractionRepository({ database }),
  });
  const worker = new Worker(
    config.policyQueueName,
    async (job, token) => {
      const parsed = policyDocumentJobSchema.safeParse(job.data);
      const context = {
        jobId: job.id,
        jobType: job.name,
        ...(parsed.success ? parsed.data : {}),
        attempt: job.attemptsMade + 1,
      };
      if (job.name !== JobType.PROCESS_POLICY_DOCUMENT)
        throw new UnrecoverableError(JobErrorCategory.INVALID_PAYLOAD);
      logger.info("background_job", { ...context, operation: "start" });
      try {
        const result = await processor.process({
          payload: job.data,
          jobId: job.id ?? "",
          attempt: job.attemptsMade + 1,
          maxAttempts: job.opts.attempts ?? 1,
        });
        logger.info("background_job", {
          ...context,
          operation: "finish",
          status: result.status,
        });
        return result;
      } catch (error) {
        if (error instanceof ProcessingDeferredError) {
          await job.moveToDelayed(Date.now() + error.delayMs, token);
          throw new DelayedError();
        }
        logger.error("background_job", {
          ...context,
          operation: "failed",
          errorCategory:
            error instanceof Error
              ? error.message
              : JobErrorCategory.INFRASTRUCTURE_UNAVAILABLE,
        });
        throw error;
      }
    },
    {
      prefix: config.jobQueuePrefix,
      connection: createRedisConnection({ url: config.redisUrl, worker: true }),
      concurrency: config.workerConcurrency,
      autorun: false,
    },
  );
  worker.on("error", () =>
    logger.error("background_worker", {
      operation: "connection",
      status: "unavailable",
    }),
  );
  worker.on("failed", (job, error) => {
    if (
      !job ||
      !(
        error instanceof UnrecoverableError ||
        job.attemptsMade >= (job.opts.attempts ?? 1) ||
        error.message.includes("stalled")
      )
    )
      return;
    const parsed = policyDocumentJobSchema.safeParse(job.data);
    if (!parsed.success || job.id !== policyDocumentJobId(parsed.data)) return;
    void repository.failTerminal(parsed.data).catch(() =>
      logger.error("background_job", {
        jobId: job.id,
        operation: "persist_terminal_failure",
        errorCategory: JobErrorCategory.INFRASTRUCTURE_UNAVAILABLE,
      }),
    );
  });
  let stopping = false;
  const start = async () => {
    await database.check();
    await worker.waitUntilReady();
    void worker.run().catch(() =>
      logger.error("background_worker", {
        operation: "run",
        status: "failed",
      }),
    );
  };
  const ready = async () => {
    if (stopping || !worker.isRunning()) return false;
    try {
      const client = await worker.getBackend().client;
      if (client.status !== "ready") return false;
      await client.hget(worker.toKey("meta"), "opts.maxLenEvents");
      await database.check();
      return true;
    } catch {
      return false;
    }
  };
  const close = async () => {
    stopping = true;
    await worker.close();
  };
  return { start, ready, close };
};
export default createWorkerService;
