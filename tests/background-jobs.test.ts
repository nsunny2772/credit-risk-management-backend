import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { UnrecoverableError } from "bullmq";
import { v4 as uuid } from "uuid";

import { JobErrorCategory, ProcessingStatus } from "@consts/job.constants";
import { DocumentStatus, DocumentType } from "@models/document.model";
import {
  policyDocumentJobId,
  policyDocumentJobSchema,
} from "@src/jobs/policyDocument.job";
import createPolicyDocumentProcessor from "@src/processors/policyDocument.processor";
import type { ProcessingRepository } from "@src/types/job.types";
import type { ObjectStorageService } from "@src/types/storage.types";
import { AppError } from "@utils/app-error";

const payload = {
  tenantId: uuid(),
  policyId: uuid(),
  policyVersionId: uuid(),
  documentId: uuid(),
};
const body = Buffer.from("%PDF-1.7\nSynthetic original\n%%EOF");
const sha256 = createHash("sha256").update(body).digest("hex");
const document = {
  organizationId: payload.tenantId,
  id: payload.documentId,
  type: DocumentType.POLICY,
  applicationId: null,
  documentType: "policy",
  title: "Synthetic",
  policyKey: "SME",
  policyVersion: "1",
  productCode: "SME",
  fileName: "policy.pdf",
  mediaType: "application/pdf",
  byteSize: body.length,
  sha256,
  objectKey: "trusted-db-key",
  storageNamespace: "fixture",
  status: DocumentStatus.STORED,
  createdAt: "2026-12-09T00:00:00Z",
  storedAt: "2026-12-09T00:00:00Z",
  createdBy: "fixture",
};
const fixture = () => {
  let processed = false;
  const statuses: ProcessingStatus[] = [];
  const repository: ProcessingRepository = {
    failTerminal: async () => undefined,
    getPayload: async () => payload,
    markQueued: async () => undefined,
    begin: async () => (processed ? null : document),
    finish: async (input) => {
      statuses.push(input.status);
      processed = input.status === ProcessingStatus.PROCESSED;
    },
  };
  const storage: ObjectStorageService = {
    configured: true,
    namespace: "fixture",
    createPresignedUploadUrl: async () => ({
      url: "https://example.test",
      headers: {},
      expiresIn: 600,
    }),
    createPresignedDownloadUrl: async () => ({
      url: "https://example.test",
      expiresAt: "",
    }),
    objectExists: async () => true,
    deleteObject: async () => undefined,
    getObjectMetadata: async () => ({
      byteSize: body.length,
      contentType: "application/pdf",
      checksumSha256: Buffer.from(sha256, "hex").toString("base64"),
      metadata: {
        documentid: document.id,
        organizationid: payload.tenantId,
        sha256,
      },
    }),
    readObject: async (key) => {
      assert.equal(key.key, "trusted-db-key");
      return body;
    },
  };
  return { repository, storage, statuses };
};
describe("background policy job contracts and processor", () => {
  it("accepts identifiers only and uses a stable BullMQ-compatible identity", () => {
    assert.equal(
      policyDocumentJobId(payload),
      policyDocumentJobId({ ...payload }),
    );
    assert.ok(!policyDocumentJobId(payload).includes(":"));
    assert.equal(
      policyDocumentJobSchema.safeParse({ ...payload, objectKey: "client-key" })
        .success,
      false,
    );
    assert.equal(
      policyDocumentJobSchema.safeParse({ ...payload, tenantId: "invalid" })
        .success,
      false,
    );
  });
  it("reads and checksums originals, then skips repeated processing", async () => {
    const dependencies = fixture();
    let reads = 0;
    dependencies.storage.readObject = async () => {
      reads++;
      return body;
    };
    const processor = createPolicyDocumentProcessor(dependencies);
    const input = {
      payload,
      jobId: policyDocumentJobId(payload),
      attempt: 1,
      maxAttempts: 3,
    };
    await processor.process(input);
    await processor.process(input);
    assert.equal(reads, 1);
    assert.deepEqual(dependencies.statuses, [ProcessingStatus.PROCESSED]);
  });
  it("rejects malformed jobs and classifies missing originals as permanent", async () => {
    const dependencies = fixture();
    const processor = createPolicyDocumentProcessor(dependencies);
    await assert.rejects(
      processor.process({
        payload: {},
        jobId: "invalid",
        attempt: 1,
        maxAttempts: 3,
      }),
      UnrecoverableError,
    );
    dependencies.storage.getObjectMetadata = async () => undefined;
    await assert.rejects(
      processor.process({
        payload,
        jobId: policyDocumentJobId(payload),
        attempt: 1,
        maxAttempts: 3,
      }),
      UnrecoverableError,
    );
    assert.deepEqual(dependencies.statuses, [ProcessingStatus.FAILED]);
  });
  it("retries transient access failures and marks terminal exhaustion failed", async () => {
    const dependencies = fixture();
    const processor = createPolicyDocumentProcessor(dependencies);
    dependencies.storage.readObject = async () => {
      throw new AppError(503, "STORAGE_UNAVAILABLE", "Synthetic outage");
    };
    const input = {
      payload,
      jobId: policyDocumentJobId(payload),
      attempt: 1,
      maxAttempts: 2,
    };
    await assert.rejects(
      processor.process(input),
      new RegExp(JobErrorCategory.STORAGE_UNAVAILABLE),
    );
    await assert.rejects(
      processor.process({ ...input, attempt: 2 }),
      new RegExp(JobErrorCategory.STORAGE_UNAVAILABLE),
    );
    assert.deepEqual(dependencies.statuses, [
      ProcessingStatus.QUEUED,
      ProcessingStatus.FAILED,
    ]);
  });
});
