import { Queue } from "bullmq";

import { JobType, JOB_ERRORS } from "@constants/job.constants";
import {
  policyDocumentJobId,
  policyDocumentJobSchema,
} from "@src/jobs/policyDocument.job";
import type {
  JobProducerDependencies,
  JobProducer,
  ProcessPolicyDocumentJob,
} from "@src/types/job.types";
import { createLogger } from "@utils/logger";
import { createRedisConnection } from "@utils/redis-connection";
import { throwError } from "@utils/throw-error";

const { QUEUE_NOT_CONFIGURED, QUEUE_UNAVAILABLE } = JOB_ERRORS;
const createJobProducer = ({
  config,
  logger = createLogger(config.logLevel),
}: JobProducerDependencies): JobProducer => {
  const queue = config.redisUrl
    ? new Queue<ProcessPolicyDocumentJob>(config.policyQueueName, {
        prefix: config.jobQueuePrefix,
        connection: createRedisConnection({ url: config.redisUrl }),
        defaultJobOptions: {
          attempts: config.jobMaxAttempts,
          backoff: { type: "exponential", delay: config.jobBackoffMs },
          removeOnComplete: false,
          removeOnFail: false,
        },
      })
    : undefined;
  queue?.on("error", () =>
    logger.error("background_queue", {
      operation: "connection",
      status: "unavailable",
    }),
  );
  const enqueuePolicyDocument = async (input: ProcessPolicyDocumentJob) => {
    if (!queue) {
      const { code, message } = QUEUE_NOT_CONFIGURED;
      throwError(503, code, message);
    }
    const payload = policyDocumentJobSchema.parse(input);
    try {
      await queue.add(JobType.PROCESS_POLICY_DOCUMENT, payload, {
        jobId: policyDocumentJobId(payload),
      });
    } catch {
      const { code, message } = QUEUE_UNAVAILABLE;
      throwError(503, code, message);
    }
  };
  const close = async () => {
    await queue?.close();
  };
  return { enqueuePolicyDocument, close };
};
export default createJobProducer;
