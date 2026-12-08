import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

import { describe, it } from "mocha";
import { v4 as uuid } from "uuid";

import { createApp } from "@src/app";
import { loadConfig } from "@config";
import { createDatabase } from "@connection/database";
import type { RawOcr } from "@models/statement-extraction.model";
import createStatementExtractionRepository from "@repositories/statement-extraction.repository";
import createLocalOcr from "@services/local-ocr.service";
import { parseStatement } from "@services/statement-parser";
import createStatementExtractionService from "@services/statement-extraction.service";
import { withServer } from "@tests/http-test-server";

const fixture = async (): Promise<RawOcr> => ({
  engine: "paddleocr",
  version: "3.3.2",
  regions: JSON.parse(
    await readFile(
      new URL("../fixtures/statement-2026-08.ocr.json", import.meta.url),
      "utf8",
    ),
  ),
});

describe("local statement extraction", () => {
  it("parses captured real OCR regions with signed amounts and source confidence", async () => {
    const parsed = parseStatement(await fixture());
    assert.equal(parsed.accountId.value, "A-2084");
    assert.equal(parsed.borrowerId.value, "B-2084");
    assert.equal(parsed.period.value, "2026-08-01");
    assert.equal(parsed.openingPaise.value, "4000000");
    assert.equal(parsed.closingPaise.value, "6500000");
    assert.deepEqual(
      parsed.transactions.map((row) => row.amountPaise.value),
      ["8600000", "-8500000", "2400000"],
    );
    assert.equal(
      parsed.transactions[2]?.description.value,
      "Transfer SYN-UTR-24000",
    );
    assert.ok(
      parsed.transactions.every(
        (row) => row.page === 1 && row.amountPaise.regionIds.length > 0,
      ),
    );
    assert.ok(
      !parsed.warnings.some((warning) => warning.includes("reconcile")),
    );
  });

  it("retains missing and low-confidence fields without inventing approved values", async () => {
    const raw = await fixture();
    raw.regions.find((row) => row.text === "86,000.00")!.confidence = 0.4;
    raw.regions = raw.regions.filter(
      (row) => !row.text.includes("Account:") && row.text !== "Debit INR",
    );
    const parsed = parseStatement(raw);
    assert.ok(
      parsed.transactions.every((row) => row.amountPaise.value === null),
    );
    assert.ok(parsed.transactions.every((row) => row.amountPaise.uncertain));
    assert.ok(parsed.warnings.some((warning) => warning.includes("column")));
    assert.throws(() => parseStatement({ ...raw, regions: [] }), {
      code: "UNSUPPORTED_STATEMENT",
    });
    const uncertain = await fixture();
    uncertain.regions.find((row) => row.text === "86,000.00")!.confidence = 0.4;
    assert.equal(
      parseStatement(uncertain).transactions[0]?.amountPaise.uncertain,
      true,
    );
  });

  it("does not create work without a configured local runtime", async () => {
    const db = { configured: false, check: async () => false };
    const service = createStatementExtractionService(
      createStatementExtractionRepository(db),
      createLocalOcr("", ""),
      true,
      false,
    );
    await assert.rejects(service.create("C-2084", uuid(), uuid(), {}), {
      code: "OCR_UNAVAILABLE",
    });
  });
});

it("records a safe retryable failure without exposing worker errors", async () => {
  let finish!: () => void;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const extraction = {
    id: uuid(),
    caseId: "C-2084",
    documentId: uuid(),
    status: "running" as const,
    createdAt: new Date().toISOString(),
    completedAt: null,
    result: null,
    error: null,
  };
  let failure: unknown;
  const service = createStatementExtractionService(
    {
      list: async () => [],
      create: async () => ({
        extraction,
        replayed: false,
        content: Buffer.from("test"),
      }),
      finish: async (_caseId, _id, result, error) => {
        assert.equal(result, null);
        failure = error;
        finish();
      },
    },
    {
      extract: async () => {
        throw new Error("private worker diagnostic");
      },
    },
    true,
    true,
  );
  const response = await service.create(
    "C-2084",
    extraction.documentId,
    uuid(),
    {},
  );
  assert.equal(response.extraction.status, "running");
  await done;
  assert.equal((failure as { code: string }).code, "OCR_FAILED");
  assert.ok(!JSON.stringify(failure).includes("private worker"));
});

const url = process.env.EVIDENCE_TEST_DATABASE_URL;
const python = process.env.OCR_TEST_PYTHON;
(url && python ? describe : describe.skip)(
  "real local OCR through PostgreSQL and HTTP",
  function () {
    this.timeout(120000);
    it("extracts only a saved case document, preserves attempts and never approves values", async () => {
      const target = new URL(url!);
      assert.ok(
        ["127.0.0.1", "localhost"].includes(target.hostname) &&
          target.pathname.startsWith("/credit_risk_day4"),
      );
      const db = createDatabase(url!);
      try {
        await withServer(
          createApp({
            database: db,
            config: loadConfig({
              APPLICATION_MODE: "legacy_demo",
              EVIDENCE_ENABLED: "true",
              OCR_PYTHON: python,
              OCR_CACHE_DIRECTORY: "/tmp/credit-risk-ocr-cache",
              LOG_LEVEL: "silent",
              RATE_LIMIT_MAX: "1000",
            }),
          }),
          async (base) => {
            const document = (
              await db.query<{ id: string }>(
                "SELECT id::text FROM credit_risk.statement_documents ORDER BY created_at DESC LIMIT 1",
              )
            ).rows[0];
            assert.ok(
              document,
              "Run the document upload integration first on this isolated database",
            );
            const endpoint = `${base}/api/cases/C-2084/documents/${document.id}/extractions`;
            const key = uuid();
            const start = () =>
              fetch(endpoint, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Idempotency-Key": key,
                },
                body: "{}",
              });
            const response = await start();
            assert.equal(response.status, 202);
            const created = await response.json();
            const busy = await fetch(endpoint, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Idempotency-Key": uuid(),
              },
              body: "{}",
            });
            assert.equal(busy.status, 409);
            const override = await fetch(endpoint, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Idempotency-Key": uuid(),
              },
              body: JSON.stringify({ content: "caller-owned bytes" }),
            });
            assert.equal(override.status, 400);
            const replay = await start();
            assert.equal(replay.status, 200);
            assert.equal((await replay.json()).id, created.id);
            let finished;
            const deadline = Date.now() + 100000;
            while (Date.now() < deadline) {
              const list = await (await fetch(endpoint)).json();
              finished = list.extractions.find(
                (row: { id: string }) => row.id === created.id,
              );
              if (finished && finished.status !== "running") break;
              await delay(500);
            }
            assert.equal(
              finished?.status,
              "succeeded",
              JSON.stringify(finished?.error),
            );
            assert.equal(finished.result.accountId.value, "A-2084");
            assert.equal(finished.result.period.value, "2026-08-01");
            assert.deepEqual(
              finished.result.transactions.map(
                (row: { amountPaise: { value: string } }) =>
                  row.amountPaise.value,
              ),
              ["8600000", "-8500000", "2400000"],
            );
            assert.equal(
              (
                await fetch(
                  `${base}/api/cases/C-9999/documents/${document.id}/extractions`,
                )
              ).status,
              404,
            );
            const period = (
              await db.query(
                "SELECT status,verified_at FROM credit_risk.statement_periods WHERE id='S-2026-08'",
              )
            ).rows[0];
            assert.ok(period);
            assert.equal(period.status, "pending_verification");
            assert.equal(period.verified_at, null);
            await assert.rejects(
              db.query(
                "UPDATE credit_risk.statement_extractions SET result='{}'::jsonb WHERE id=$1",
                [created.id],
              ),
              /immutable/,
            );
          },
        );
      } finally {
        await db.close();
      }
    });
  },
);
