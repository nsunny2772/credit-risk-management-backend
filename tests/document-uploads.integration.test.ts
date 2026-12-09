import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import express from "express";
import { v4 as uuid } from "uuid";

import { loadConfig } from "@config";
import { createDatabase } from "@connection/database";
import { errorHandler } from "@middlewares/error-handler";
import createApplicationRepository from "@repositories/application.repository";
import { createUnderwritingRoutes } from "@routes/underwriting.routes";
import type { DocumentStorage } from "@services/s3-storage.service";
import { AppError } from "@utils/app-error";
import { withServer } from "@tests/http-test-server";

const url = process.env.UNDERWRITING_TEST_DATABASE_URL;
(url ? describe : describe.skip)(
  "real tenant-scoped uploads with an explicit S3 storage double",
  function () {
    this.timeout(20000);
    it("preserves originals, recovers a partial failure, detects duplicates and denies cross-tenant requests", async () => {
      const address = new URL(url!);
      assert.ok(
        ["localhost", "127.0.0.1"].includes(address.hostname) &&
          address.pathname.startsWith("/underwriting_test_"),
      );
      const database = createDatabase(url!);
      const applications = createApplicationRepository(database);
      const user = { subject: "upload-owner-" + uuid() },
        foreign = { subject: "foreign-owner-" + uuid() };
      const a = await applications.createOrganization(user, "Upload Bank A"),
        b = await applications.createOrganization(foreign, "Upload Bank B");
      const input = {
        borrowerName: "Synthetic borrower",
        borrowerType: "company" as const,
        productCode: "SME",
        requestedAmountPaise: "10000",
        termMonths: 12,
        purpose: "Synthetic test",
        currency: "INR" as const,
      };
      const loan = await applications.create(user, a.id, input, uuid());
      const otherLoan = await applications.create(foreign, b.id, input, uuid());
      const body = Buffer.from("%PDF-1.7\nSynthetic original\n%%EOF");
      const sha256 = createHash("sha256").update(body).digest("hex");
      const objects = new Map<string, Buffer>();
      let failAfterPut = true,
        puts = 0,
        downloads = 0;
      const storage: DocumentStorage = {
        configured: true,
        namespace: "explicit-test-s3/private-bucket",
        putImmutable: async (document, bytes) => {
          if (!objects.has(document.objectKey)) {
            objects.set(document.objectKey, Buffer.from(bytes));
            puts++;
          } else assert.deepEqual(objects.get(document.objectKey), bytes);
          if (failAfterPut) {
            failAfterPut = false;
            throw new AppError(
              503,
              "STORAGE_UNAVAILABLE",
              "Explicit storage double failure",
            );
          }
        },
        download: async () => {
          downloads++;
          return {
            url: "https://example.test/private-test-link",
            expiresAt: new Date(Date.now() + 60000).toISOString(),
          };
        },
      };
      const app = express();
      app.use(express.json());
      app.use(
        createUnderwritingRoutes(
          database,
          loadConfig({}),
          async (authorization) =>
            authorization === "Bearer foreign" ? foreign : user,
          storage,
        ),
      );
      app.use(errorHandler);
      try {
        await withServer(app, async (base) => {
          const path = `${base}/organizations/${a.id}/documents`;
          const metadata = {
            kind: "policy",
            documentType: "policy",
            title: "Synthetic policy",
            policyKey: "SME",
            policyVersion: "test-v1",
            productCode: "SME",
            fileName: "policy.pdf",
            mediaType: "application/pdf",
            byteSize: body.length,
            sha256,
          };
          const key = uuid();
          const reserve = () =>
            fetch(path, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Idempotency-Key": key,
              },
              body: JSON.stringify(metadata),
            });
          let response = await reserve();
          assert.equal(response.status, 201);
          const document = await response.json();
          assert.equal(document.objectKey, undefined);
          assert.equal(document.status, "awaiting_upload");
          assert.equal((await (await reserve()).json()).id, document.id);
          response = await fetch(path + "/" + document.id + "/content", {
            method: "PUT",
            headers: { "Content-Type": "application/octet-stream" },
            body: Buffer.from("bad"),
          });
          assert.equal(response.status, 400);
          assert.equal(puts, 0);
          const upload = () =>
            fetch(path + "/" + document.id + "/content", {
              method: "PUT",
              headers: { "Content-Type": "application/octet-stream" },
              body,
            });
          assert.equal((await upload()).status, 503);
          assert.equal(objects.size, 1);
          response = await upload();
          assert.equal(response.status, 200);
          const stored = await response.json();
          assert.equal(stored.status, "stored");
          assert.equal(stored.processingStatus, "not_started");
          assert.equal(puts, 1);
          assert.equal((await upload()).status, 200);
          assert.equal(puts, 1);
          response = await fetch(path + "?kind=policy");
          assert.equal(response.status, 200);
          assert.equal((await response.json()).documents.length, 1);
          assert.equal(
            (
              await fetch(path, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Idempotency-Key": uuid(),
                },
                body: JSON.stringify(metadata),
              })
            ).status,
            409,
          );
          response = await fetch(path + "/" + document.id + "/download");
          assert.equal(response.status, 200);
          assert.equal(downloads, 1);
          response = await fetch(
            `${base}/organizations/${b.id}/documents/${document.id}/download`,
            { headers: { Authorization: "Bearer foreign" } },
          );
          assert.equal(response.status, 404);
          assert.equal(downloads, 1);
          response = await fetch(
            `${base}/organizations/${b.id}/documents?kind=policy`,
          );
          assert.equal(response.status, 403);
          const borrower = {
            kind: "borrower",
            applicationId: otherLoan.id,
            documentType: "bank_statement",
            title: "Foreign statement",
            fileName: "statement.pdf",
            mediaType: "application/pdf",
            byteSize: body.length,
            sha256,
          };
          response = await fetch(path, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": uuid(),
            },
            body: JSON.stringify(borrower),
          });
          assert.equal(response.status, 404);
          response = await fetch(path, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": uuid(),
            },
            body: JSON.stringify({ ...borrower, applicationId: loan.id }),
          });
          assert.equal(response.status, 201);
          const pending = await response.json();
          assert.equal(
            (await fetch(path + "/" + pending.id + "/download")).status,
            409,
          );
          await database.transaction(async (db) => {
            await db.query(
              "SELECT set_config('app.user_id',$1,true),set_config('app.tenant_id',$2,true)",
              [user.subject, a.id],
            );
            await assert.rejects(
              db.query(
                "UPDATE underwriting.documents SET status='stored',stored_at=now() WHERE organization_id=$1 AND id=$2",
                [a.id, document.id],
              ),
              /immutable/,
            );
          });
          assert.equal(
            (await database.query("SELECT id FROM underwriting.documents")).rows
              .length,
            0,
          );
        });
      } finally {
        await database.close();
      }
    });
  },
);
