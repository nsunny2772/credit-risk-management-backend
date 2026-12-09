import { createHash } from "node:crypto";

import { v4 as uuid } from "uuid";

import {
  JobErrorCategory,
  ProcessingStatus,
  JOB_ERRORS,
} from "@consts/job.constants";
import type {
  PolicyProcessingDependencies,
  ProcessPolicyInput,
} from "@src/types/job.types";
import { throwError } from "@utils/throw-error";
import { AppError } from "@utils/app-error";
import { verifyDocumentObject } from "@utils/verify-document-object";

const { DOCUMENT_BYTES_MISMATCH } = JOB_ERRORS;

const createPolicyDocumentProcessingService = ({
  repository,
  storage,
}: PolicyProcessingDependencies) => {
  const processDocument = async ({
    payload,
    attempt,
    maxAttempts,
  }: ProcessPolicyInput) => {
    const token = uuid();
    try {
      const document = await repository.begin({ payload, token, attempt });
      if (!document) return { alreadyProcessed: true };
      await verifyDocumentObject({ document, storage });
      const { objectKey, byteSize, sha256 } = document;
      const bytes = await storage.readObject({
        key: objectKey,
        maxBytes: byteSize,
      });
      if (
        bytes.length !== byteSize ||
        createHash("sha256").update(bytes).digest("hex") !== sha256
      ) {
        const { code, message } = DOCUMENT_BYTES_MISMATCH;
        throwError(409, code, message);
      }
      await repository.finish({
        payload,
        token,
        status: ProcessingStatus.PROCESSED,
      });
      return { alreadyProcessed: false };
    } catch (error) {
      const permanent = error instanceof AppError && error.status < 500;
      const category = permanent
        ? JobErrorCategory.INVALID_DOCUMENT
        : error instanceof AppError
          ? JobErrorCategory.STORAGE_UNAVAILABLE
          : JobErrorCategory.INFRASTRUCTURE_UNAVAILABLE;
      try {
        await repository.finish({
          payload,
          token,
          status:
            permanent || attempt >= maxAttempts
              ? ProcessingStatus.FAILED
              : ProcessingStatus.QUEUED,
          errorCategory: category,
        });
      } catch {
        throw new Error(JobErrorCategory.INFRASTRUCTURE_UNAVAILABLE);
      }
      throw error;
    }
  };
  return { processDocument };
};
export default createPolicyDocumentProcessingService;
