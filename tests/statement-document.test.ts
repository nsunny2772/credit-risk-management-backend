import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { describe, it } from "mocha";
import { PNG } from "pngjs";
import { v4 as uuid } from "uuid";

import { createApp } from "@src/app";
import { loadConfig } from "@config";
import { createDatabase } from "@connection/database";
import { validateStatementImage } from "@services/statement-document.service";
import { withServer } from "@tests/http-test-server";

const fixture = () =>
  readFile(new URL("../fixtures/statement-2026-08.png", import.meta.url));

describe("statement image validation", () => {
  it("accepts the synthetic single-page PNG and rejects corrupt or unbounded image data", async () => {
    const content = await fixture();
    const image = validateStatementImage(content);
    assert.equal(image.width, 1654);
    assert.equal(image.height, 2339);
    assert.equal(image.sha256.length, 64);
    assert.throws(() => validateStatementImage("image.png"), {
      code: "INVALID_IMAGE",
    });
    assert.throws(() => validateStatementImage(Buffer.alloc(3145729)), {
      code: "INVALID_IMAGE",
    });
    const oversized = Buffer.from(content);
    oversized.writeUInt32BE(99999, 16);
    assert.throws(() => validateStatementImage(oversized), {
      code: "IMAGE_DIMENSIONS",
    });
    assert.throws(
      () => validateStatementImage(content.subarray(0, content.length - 20)),
      { code: "INVALID_IMAGE" },
    );
    const corrupt = Buffer.from(content);
    corrupt[100] = corrupt[100]! ^ 255;
    assert.throws(() => validateStatementImage(corrupt), {
      code: "INVALID_IMAGE",
    });
  });
});

const url = process.env.EVIDENCE_TEST_DATABASE_URL;
(url ? describe : describe.skip)(
  "statement document PostgreSQL and HTTP",
  function () {
    this.timeout(15000);
    it("preserves source bytes, scopes reads, replays uploads, and leaves financial records untouched", async () => {
      const target = new URL(url!);
      assert.ok(
        ["localhost", "127.0.0.1"].includes(target.hostname) &&
          target.pathname.startsWith("/credit_risk_day4"),
      );
      const db = createDatabase(url!);
      const bytes = await fixture();
      try {
        const before = (
          await db.query(
            "SELECT (SELECT count(*) FROM credit_risk.repayments)::int AS repayments, (SELECT count(*) FROM credit_risk.transactions)::int AS transactions, (SELECT count(*) FROM credit_risk.assessments)::int AS assessments, (SELECT status FROM credit_risk.transfers WHERE id='T-24000') AS transfer",
          )
        ).rows[0];
        await withServer(
          createApp({
            database: db,
            config: loadConfig({
              APPLICATION_MODE: "legacy_demo",
              EVIDENCE_ENABLED: "true",
              LOG_LEVEL: "silent",
            }),
          }),
          async (base) => {
            const request = await (
              await fetch(`${base}/api/cases/C-2084/evidence-requests`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Idempotency-Key": uuid(),
                },
                body: JSON.stringify({ statementId: "S-2026-08" }),
              })
            ).json();
            const endpoint = `${base}/api/cases/C-2084/evidence-requests/${request.id}/documents`;
            const key = uuid();
            const upload = (content: Buffer, requestKey = key) =>
              fetch(endpoint, {
                method: "POST",
                headers: {
                  "Content-Type": "image/png",
                  "Idempotency-Key": requestKey,
                },
                body: new Uint8Array(content),
              });
            assert.equal(
              (await upload(Buffer.from("not an image"))).status,
              415,
            );
            assert.equal(
              (
                await fetch(endpoint, {
                  method: "POST",
                  headers: {
                    "Content-Type": "image/png",
                    "Content-Encoding": "gzip",
                    "Idempotency-Key": uuid(),
                  },
                  body: new Uint8Array(bytes),
                })
              ).status,
              415,
            );
            const response = await upload(bytes);
            assert.equal(response.status, 201);
            const document = await response.json();
            const replay = await upload(bytes);
            assert.equal(replay.status, 200);
            assert.equal((await replay.json()).id, document.id);
            const otherImage = PNG.sync.write(new PNG({ width: 1, height: 1 }));
            assert.equal((await upload(otherImage)).status, 409);
            const source = await fetch(
              `${base}/api/cases/C-2084/documents/${document.id}/content`,
            );
            assert.equal(
              source.headers.get("cache-control"),
              "private, no-store",
            );
            assert.equal(source.headers.get("content-type"), "image/png");
            assert.deepEqual(Buffer.from(await source.arrayBuffer()), bytes);
            assert.equal(
              (
                await fetch(
                  `${base}/api/cases/C-9999/documents/${document.id}/content`,
                )
              ).status,
              404,
            );
            const listed = await (await fetch(endpoint)).json();
            assert.equal(listed.documents.length, 1);
            assert.equal(listed.documents[0].content, undefined);
            await assert.rejects(
              db.query(
                "UPDATE credit_risk.statement_documents SET sha256=repeat('0',64) WHERE id=$1",
                [document.id],
              ),
              /immutable/,
            );
            await assert.rejects(
              db.query(
                "DELETE FROM credit_risk.statement_documents WHERE id=$1",
                [document.id],
              ),
              /preserved/,
            );
          },
        );
        const after = (
          await db.query(
            "SELECT (SELECT count(*) FROM credit_risk.repayments)::int AS repayments, (SELECT count(*) FROM credit_risk.transactions)::int AS transactions, (SELECT count(*) FROM credit_risk.assessments)::int AS assessments, (SELECT status FROM credit_risk.transfers WHERE id='T-24000') AS transfer",
          )
        ).rows[0];
        assert.deepEqual(after, before);
        const period = (
          await db.query(
            "SELECT status,verified_at FROM credit_risk.statement_periods WHERE id='S-2026-08'",
          )
        ).rows[0];
        assert.ok(period);
        assert.equal(period.status, "pending_verification");
        assert.equal(period.verified_at, null);
      } finally {
        await db.close();
      }
    });
  },
);
