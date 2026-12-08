import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

import { v4 as uuid } from "uuid";

import { createApp } from "@src/app";
import { loadConfig } from "@config";
import { createDatabase } from "@connection/database";
import type { InvestigationRun } from "@models/investigation.model";
import { installGrokTransportDouble } from "@tests/grok-transport-double";
import { withServer } from "@tests/http-test-server";

const url = process.env.WORKBENCH_TEST_DATABASE_URL;
const python = process.env.OCR_TEST_PYTHON;
(url && python ? describe : describe.skip)(
  "complete synthetic V1 lifecycle with an explicit Grok transport double",
  function () {
    this.timeout(150000);
    it("runs both agents, one follow-up, failure/retry, real OCR and preserved reassessment", async () => {
      const target = new URL(url!);
      assert.ok(
        ["127.0.0.1", "localhost"].includes(target.hostname) &&
          target.pathname.startsWith("/credit_risk_v1"),
      );
      const database = createDatabase(url!);
      const control = { failCashFlow: false, followUp: true, delayMs: 20 };
      const model = installGrokTransportDouble(() => control);
      try {
        await withServer(
          createApp({
            database,
            config: loadConfig({
              APPLICATION_MODE: "legacy_demo",
              NODE_ENV: "test",
              EVIDENCE_ENABLED: "true",
              INVESTIGATIONS_ENABLED: "true",
              XAI_API_KEY: "synthetic-double-only",
              XAI_MODEL: "explicit-transport-double",
              OCR_PYTHON: python,
              OCR_CACHE_DIRECTORY:
                process.env.OCR_TEST_CACHE_DIRECTORY ??
                "/tmp/credit-risk-ocr-cache",
              LOG_LEVEL: "silent",
              RATE_LIMIT_MAX: "10000",
            }),
          }),
          async (base) => {
            const post = async (path: string, body: unknown = {}) => {
              const response = await fetch(base + path, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Idempotency-Key": uuid(),
                },
                body: JSON.stringify(body),
              });
              assert.ok(response.ok, `${path}: ${response.status}`);
              return response.json();
            };
            const settled = async (id: string): Promise<InvestigationRun> => {
              const end = Date.now() + 10000;
              while (Date.now() < end) {
                const run = await (
                  await fetch(`${base}/api/cases/C-2084/investigations/${id}`)
                ).json();
                if (run.completedAt) return run;
                await delay(50);
              }
              throw new Error("Investigation did not settle");
            };
            const earlier = await post("/api/cases/C-2084/assessments");
            const first = await settled(
              (await post("/api/cases/C-2084/investigations")).id,
            );
            assert.equal(first.agents.repayment.status, "completed");
            assert.equal(first.agents.cash_flow.status, "completed");
            assert.ok(first.followUp);
            assert.equal(first.agents.repayment.toolCalls, 5);
            assert.equal(first.agents.cash_flow.toolCalls, 4);
            assert.ok(
              first.agents.repayment.findings[0]!.citations.some(
                (row) => row.kind === "record" && row.recordId === "T-24000",
              ),
            );
            assert.ok(
              first.agents.cash_flow.findings[0]!.citations.some(
                (row) => row.kind === "record" && row.recordId === "S-2026-08",
              ),
            );
            assert.ok(
              first.agents.repayment.findings[0]!.citations.some(
                (row) => row.kind === "policy",
              ),
            );
            assert.equal(
              (
                await database.query(
                  "SELECT sequence FROM credit_risk.investigation_events WHERE run_id=$1 AND event->'detail'->>'type'='follow_up'",
                  [first.id],
                )
              ).rows.length,
              1,
            );
            control.failCashFlow = true;
            control.followUp = false;
            const partial = await settled(
              (await post("/api/cases/C-2084/investigations")).id,
            );
            assert.equal(partial.agents.repayment.status, "completed");
            assert.equal(partial.agents.cash_flow.status, "failed");
            const retained = structuredClone(partial.agents.repayment);
            control.failCashFlow = false;
            await post(`/api/cases/C-2084/investigations/${partial.id}/retry`, {
              agent: "cash_flow",
              failedAttemptId: partial.agents.cash_flow.id,
            });
            const recovered = await settled(partial.id);
            assert.equal(recovered.agents.cash_flow.status, "completed");
            assert.deepEqual(recovered.agents.repayment, retained);
            const request = await post("/api/cases/C-2084/evidence-requests", {
              statementId: "S-2026-08",
            });
            const bytes = await readFile(
              new URL("../fixtures/statement-2026-08.png", import.meta.url),
            );
            const response = await fetch(
              `${base}/api/cases/C-2084/evidence-requests/${request.id}/documents`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "image/png",
                  "Idempotency-Key": uuid(),
                },
                body: new Uint8Array(bytes),
              },
            );
            assert.equal(response.status, 201);
            const document = await response.json();
            const attempt = await post(
              `/api/cases/C-2084/documents/${document.id}/extractions`,
            );
            let extracted;
            const end = Date.now() + 100000;
            while (Date.now() < end) {
              const list = await (
                await fetch(
                  `${base}/api/cases/C-2084/documents/${document.id}/extractions`,
                )
              ).json();
              extracted = list.extractions.find(
                (row: { id: string }) => row.id === attempt.id,
              );
              if (extracted?.status !== "running") break;
              await delay(500);
            }
            assert.equal(
              extracted?.status,
              "succeeded",
              JSON.stringify(extracted?.error),
            );
            const parsed = extracted.result;
            const pending = await post("/api/cases/C-2084/assessments");
            assert.equal(
              pending.results.observations.find(
                (row: { statementId: string }) =>
                  row.statementId === "S-2026-08",
              ).inflowPaise,
              null,
            );
            await post(
              `/api/cases/C-2084/documents/${document.id}/verifications`,
              {
                extractionId: extracted.id,
                borrowerId: parsed.borrowerId.value,
                accountId: parsed.accountId.value,
                period: parsed.period.value,
                currency: parsed.currency.value,
                openingPaise: parsed.openingPaise.value,
                closingPaise: parsed.closingPaise.value,
                transactions: parsed.transactions.map(
                  (row: {
                    row: number;
                    bookedOn: { value: string };
                    description: { value: string };
                    amountPaise: { value: string };
                  }) => ({
                    row: row.row,
                    page: 1,
                    bookedOn: row.bookedOn.value,
                    description: row.description.value,
                    amountPaise: row.amountPaise.value,
                  }),
                ),
                confirmed: true,
              },
            );
            const current = await post("/api/cases/C-2084/assessments");
            assert.equal(current.results.daysOverdue, 96);
            assert.equal(current.results.overduePaise, "2400000");
            assert.equal(current.results.axisCheck, "not_configured");
            assert.equal(
              current.results.observations.find(
                (row: { statementId: string }) =>
                  row.statementId === "S-2026-08",
              ).inflowPaise,
              "11000000",
            );
            assert.deepEqual(
              await (
                await fetch(
                  `${base}/api/cases/C-2084/assessments/${earlier.id}`,
                )
              ).json(),
              earlier,
            );
            assert.equal(
              (await (await fetch(`${base}/api/portfolio`)).json()).borrowers[0]
                .missingStatementMonths,
              0,
            );
            const queue = await (
              await fetch(`${base}/api/review-queue`)
            ).json();
            assert.equal(queue.requests[0].status, "fulfilled");
            assert.equal(queue.cases[0].unallocatedTransferCount, 1);
            const after = await settled(
              (await post("/api/cases/C-2084/investigations")).id,
            );
            assert.equal(after.agents.cash_flow.status, "completed");
            assert.ok(
              after.agents.cash_flow.findings[0]!.summary.includes("Verified"),
            );
            const activity = await (await fetch(`${base}/api/activity`)).json();
            assert.ok(
              activity.events.some(
                (row: { kind: string }) => row.kind === "statement_verified",
              ),
            );
            assert.ok(
              activity.events.some(
                (row: { kind: string }) =>
                  row.kind === "investigation_follow_up",
              ),
            );
            assert.ok(model.calls.some((row) => row.name === "search_policy"));
            assert.ok(
              model.calls.some((row) => row.name === "get_policy_clause"),
            );
          },
        );
      } finally {
        model.restore();
        await database.close();
      }
    });
  },
);
