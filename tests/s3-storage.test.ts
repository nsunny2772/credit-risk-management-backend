import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";

import { S3Client } from "@aws-sdk/client-s3";

import { loadConfig } from "@config";
import { documentSchema, type DocumentRecord } from "@models/document.model";
import validateDocument from "@services/document-validation.service";
import createS3Storage from "@services/s3-storage.service";

const body = Buffer.from("%PDF-1.7\nsynthetic-policy\n%%EOF");
const organizationId = "4c7bc592-bab3-47c9-bf11-e606b2ca2c81";
const id = "2aab3805-bbea-4500-8785-39fb86aa3789";
const region = "ap-south-1";
const config = loadConfig({
  AWS_REGION: region,
  S3_BUCKET: "private-test-bucket",
});
const document: DocumentRecord = {
  organizationId,
  id,
  kind: "policy",
  applicationId: null,
  documentType: "policy",
  title: "Synthetic policy",
  policyKey: "SME",
  policyVersion: "1",
  productCode: "SME",
  fileName: "policy.pdf",
  mediaType: "application/pdf",
  byteSize: body.length,
  sha256: createHash("sha256").update(body).digest("hex"),
  objectKey: `organizations/${organizationId}/documents/${id}/original`,
  storageNamespace: `aws-s3/${region}/private-test-bucket`,
  status: "awaiting_upload",
  createdAt: "2026-12-09T00:00:00Z",
  storedAt: null,
  createdBy: "test-user",
};

describe("private AWS S3 storage adapter with an explicit HTTP transport double", () => {
  it("signs requests for the AWS S3 endpoint, uses conditional writes and retries without overwriting originals", async () => {
    let saved: Record<string, string> | undefined;
    let puts = 0;
    const client = new S3Client({
      region,
      forcePathStyle: true,
      endpoint: `https://s3.${region}.amazonaws.com`,
      credentials: {
        accessKeyId: "synthetic-key",
        secretAccessKey: "synthetic-secret",
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
      maxAttempts: 1,
      requestHandler: {
        handle: async (request: {
          hostname: string;
          method: string;
          headers: Record<string, string>;
          body?: unknown;
        }) => {
          assert.equal(request.hostname, `s3.${region}.amazonaws.com`);
          const headers = Object.fromEntries(
            Object.entries(request.headers).map(([key, value]) => [
              key.toLowerCase(),
              value,
            ]),
          );
          if (request.method === "PUT") {
            assert.equal(headers["if-none-match"], "*");
            assert.deepEqual(request.body, body);
            puts++;
            saved = {
              "content-length": String(body.length),
              "content-type": document.mediaType,
              "x-amz-meta-sha256": document.sha256,
              "x-amz-meta-documentid": id,
              "x-amz-meta-organizationid": organizationId,
            };
            return {
              response: {
                statusCode: 200,
                headers: { etag: '"fixture"' },
                body: Readable.from([]),
              },
            };
          }
          return {
            response: {
              statusCode: saved ? 200 : 404,
              headers: saved ?? {},
              body: Readable.from([]),
            },
          };
        },
      },
    });
    try {
      const storage = createS3Storage(config, client);
      await storage.putImmutable(document, body);
      await storage.putImmutable(document, body);
      assert.equal(puts, 1);
      const link = await storage.download({
        ...document,
        status: "stored",
        storedAt: new Date().toISOString(),
      });
      const address = new URL(link.url);
      assert.equal(address.hostname, `s3.${region}.amazonaws.com`);
      assert.equal(address.searchParams.get("X-Amz-Expires"), "60");
      assert.match(
        address.searchParams.get("response-content-disposition")!,
        /^attachment/,
      );
      await assert.rejects(
        storage.putImmutable(
          { ...document, organizationId: "different" },
          body,
        ),
        /configuration does not match/,
      );
    } finally {
      client.destroy();
    }
  });
  it("does not invent a bucket or region when settings are absent", async () => {
    const storage = createS3Storage(loadConfig({}));
    assert.equal(storage.configured, false);
    await assert.rejects(
      storage.putImmutable(document, body),
      /not configured/,
    );
  });
});

describe("original document input validation", () => {
  it("checks size, checksum and format without treating upload as verification", () => {
    validateDocument(document, body);
    assert.throws(
      () => validateDocument(document, Buffer.from("changed")),
      /checksum/,
    );
    const fake = Buffer.from("not a pdf");
    assert.throws(
      () =>
        validateDocument(
          {
            ...document,
            byteSize: fake.length,
            sha256: createHash("sha256").update(fake).digest("hex"),
          },
          fake,
        ),
      /declared document format/,
    );
  });
  it("rejects arbitrary storage paths, tenant fields and oversized documents", () => {
    const valid = {
      kind: "policy",
      documentType: "policy",
      title: "Policy",
      policyKey: "SME",
      policyVersion: "1",
      productCode: "SME",
      fileName: "policy.pdf",
      mediaType: "application/pdf",
      byteSize: body.length,
      sha256: document.sha256,
    };
    assert.equal(documentSchema.safeParse(valid).success, true);
    for (const patch of [
      { objectKey: "foreign/file" },
      { organizationId: "foreign" },
      { byteSize: 21 * 1024 * 1024 },
      { fileName: "../policy.pdf" },
    ])
      assert.equal(
        documentSchema.safeParse({ ...valid, ...patch }).success,
        false,
      );
  });
});
