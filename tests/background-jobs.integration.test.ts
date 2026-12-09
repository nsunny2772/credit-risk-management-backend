import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import { Queue } from "bullmq";
import express from "express";
import { v4 as uuid } from "uuid";

import { loadConfig } from "@config";
import { createDatabase } from "@connection/database";
import { ProcessingStatus } from "@consts/job.constants";
import { errorHandler } from "@middlewares/error-handler";
import createApplicationRepository from "@repositories/application.repository";
import createProcessingRepository from "@repositories/processing.repository";
import { createWorkerHealthRoutes } from "@routes/worker-health.routes";
import { createUnderwritingRoutes } from "@routes/underwriting.routes";
import { policyDocumentJobId } from "@src/jobs/policyDocument.job";
import createJobProducer from "@src/queues/background.queue";
import type {
  ObjectMetadata,
  ObjectStorageService,
} from "@src/types/storage.types";
import createWorkerService from "@src/workerService/worker.service";
import { AppError } from "@utils/app-error";
import { createLogger } from "@utils/logger";
import { createRedisConnection } from "@utils/redis-connection";
import { withServer } from "@tests/http-test-server";

const url = process.env.UNDERWRITING_TEST_DATABASE_URL;
const redisUrl = process.env.JOB_TEST_REDIS_URL;
(url && redisUrl ? describe : describe.skip)(
  "real local PostgreSQL/Redis upload-to-worker flow with an explicit S3 double",
  function () {
    this.timeout(20000);
    it("recovers a missed enqueue, deduplicates, retries and processes the original without parsing", async () => {
      const dbAddress = new URL(url!);
      const redisAddress = new URL(redisUrl!);
      assert.ok(
        dbAddress.hostname === "127.0.0.1" &&
          dbAddress.pathname.startsWith("/underwriting_test_"),
      );
      assert.ok(["127.0.0.1", "localhost"].includes(redisAddress.hostname));
      const config = loadConfig({
        REDIS_URL: redisUrl,
        JOB_QUEUE_PREFIX: "credit-risk-test-" + uuid(),
        JOB_BACKOFF_MS: "100",
        LOG_LEVEL: "silent",
      });
      const database = createDatabase(url!);
      const logger = createLogger("silent");
      const producer = createJobProducer({ config, logger });
      const observer = new Queue(config.policyQueueName, {
        prefix: config.jobQueuePrefix,
        connection: createRedisConnection({ url: redisUrl! }),
      });
      const bytes = Buffer.from("%PDF-1.7\nSynthetic queue original\n%%EOF");
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const objects = new Map<string, ObjectMetadata>();
      let readAttempts = 0;
      const storage: ObjectStorageService = {
        configured: true,
        namespace: "explicit-storage-double",
        createPresignedUploadUrl: async () => ({
          url: "https://example.test/signed-put",
          headers: {},
          expiresIn: 600,
        }),
        createPresignedDownloadUrl: async () => ({
          url: "https://example.test/get",
          expiresAt: "",
        }),
        getObjectMetadata: async (key) => objects.get(key),
        objectExists: async (key) => objects.has(key),
        deleteObject: async () => undefined,
        readObject: async () => {
          readAttempts++;
          if (readAttempts === 1)
            throw new AppError(
              503,
              "STORAGE_UNAVAILABLE",
              "Synthetic transient outage",
            );
          return bytes;
        },
      };
      const worker = createWorkerService({ config, database, storage, logger });
      const repository = createApplicationRepository(database);
      const identity = { subject: "worker-fixture-" + uuid() };
      const organization = await repository.createOrganization({
        identity: identity,
        name: "Synthetic background bank",
      });
      const foreign = await repository.createOrganization({
        identity: identity,
        name: "Other synthetic bank",
      });
      let failEnqueue = true;
      const app = express();
      app.use(express.json());
      app.use(
        createUnderwritingRoutes({
          database,
          config,
          verify: async () => identity,
          storage,
          producer: {
            enqueuePolicyDocument: async (input) => {
              if (failEnqueue) {
                failEnqueue = false;
                throw new AppError(
                  503,
                  "QUEUE_UNAVAILABLE",
                  "Synthetic enqueue outage",
                );
              }
              await producer.enqueuePolicyDocument(input);
            },
            close: producer.close,
          },
        }),
      );
      app.use(errorHandler);
      try {
        await withServer(app, async (base) => {
          const path = `${base}/organizations/${organization.id}/documents`;
          const initialized = await fetch(path, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": uuid(),
            },
            body: JSON.stringify({
              type: "policy",
              documentType: "policy",
              title: "Synthetic policy",
              policyKey: "SME",
              policyVersion: "1",
              productCode: "SME",
              fileName: "policy.pdf",
              mediaType: "application/pdf",
              byteSize: bytes.length,
              sha256,
            }),
          });
          assert.equal(initialized.status, 201);
          const document = await initialized.json();
          const complete = () =>
            fetch(`${path}/${document.id}/complete`, { method: "POST" });
          assert.equal((await complete()).status, 409);
          let key = "";
          await database.transaction(async (db) => {
            await db.query("SELECT set_config('app.tenant_id',$1,true)", [
              organization.id,
            ]);
            const result = await db.query(
              "SELECT object_key FROM underwriting.documents WHERE id=$1",
              [document.id],
            );
            key = result.rows[0]!.object_key;
          });
          objects.set(key, {
            byteSize: bytes.length,
            contentType: "application/pdf",
            checksumSha256: Buffer.from(sha256, "hex").toString("base64"),
            metadata: {
              sha256,
              documentid: document.id,
              organizationid: organization.id,
            },
          });
          assert.equal((await complete()).status, 503);
          const response = await complete();
          assert.equal(response.status, 200);
          assert.equal(
            (await response.json()).processingStatus,
            ProcessingStatus.QUEUED,
          );
          assert.equal((await complete()).status, 200);
          const processing = createProcessingRepository({ database });
          const payload = await processing.getPayload({
            identity,
            organizationId: organization.id,
            documentId: document.id,
          });
          const job = await observer.getJob(policyDocumentJobId(payload));
          assert.ok(job);
          assert.deepEqual(job.data, payload);
          assert.equal(await observer.getWaitingCount(), 1);
          await assert.rejects(
            processing.begin({
              payload: { ...payload, tenantId: foreign.id },
              attempt: 1,
              token: uuid(),
            }),
            /not eligible/,
          );
          await assert.rejects(
            processing.begin({
              payload: { ...payload, policyVersionId: uuid() },
              attempt: 1,
              token: uuid(),
            }),
            /not eligible/,
          );
          await worker.start();
          assert.equal(await worker.ready(), true);
          const health = express();
          health.use("/health", createWorkerHealthRoutes({ worker }));
          await withServer(health, async (host) => {
            assert.equal((await fetch(host + "/health/live")).status, 200);
            assert.equal((await fetch(host + "/health/ready")).status, 200);
          });
          const deadline = Date.now() + 10000;
          let state = "";
          while (Date.now() < deadline) {
            state = await job.getState();
            if (state === "completed" || state === "failed") break;
            await delay(50);
          }
          assert.equal(state, "completed");
          assert.equal(readAttempts, 2);
          const listed = await (await fetch(path + "?type=policy")).json();
          assert.equal(
            listed.attachments[0].processingStatus,
            ProcessingStatus.PROCESSED,
          );
          assert.equal((await complete()).status, 200);
          assert.equal(await observer.getCompletedCount(), 1);
          assert.equal(readAttempts, 2);
        });
      } finally {
        await worker.close();
        await producer.close();
        await observer.obliterate({ force: true });
        await observer.close();
        await database.close();
      }
    });
  },
);
