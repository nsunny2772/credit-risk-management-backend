# V1 local acceptance

The repeatable journey is: record an assessment for B-2084, run both investigations, inspect the unallocated transfer and missing August statement, request/upload the synthetic PNG, extract it locally, verify the reviewed values, and rerun the assessment. Compare the earlier and latest snapshots and open their original evidence. Review queue, policy configuration and recorded case activity support the same journey.

The complete automated regression is `tests/workbench-lifecycle.integration.test.ts`. It uses real local PostgreSQL, HTTP, LangGraph, MCP tools, policy retrieval and PaddleOCR. **Grok HTTP responses use the explicitly named `grok-transport-double.ts`; this does not prove hosted model acceptance.** The double chooses tools, then builds citations from actual returned records and exact retrieved policy versions. It cannot replace the deterministic engine or post a repayment.

For the full backend suite, provision four fresh isolated local databases, migrate/seed/load policies into each, and set these environment variables before `npm run check`:

| Variable                          | Required database prefix |
| --------------------------------- | ------------------------ |
| `TEST_DATABASE_URL`               | `credit_risk_day2`       |
| `INVESTIGATION_TEST_DATABASE_URL` | `credit_risk_day3`       |
| `EVIDENCE_TEST_DATABASE_URL`      | `credit_risk_day4`       |
| `WORKBENCH_TEST_DATABASE_URL`     | `credit_risk_v1`         |

Set `OCR_TEST_PYTHON` to the isolated Python environment containing `ocr/requirements.txt`. All database targets must be localhost. Do not use Neon production credentials. Keep test databases separate because the individual suites deliberately change different synthetic evidence states. Use a fresh database rather than deleting immutable history to reset a demonstrated case.

Verified on isolated PostgreSQL 17: 76 tests passed with none skipped; formatting, lint, strict types and production build passed. The complete regression covers two agent findings with real tool/source citations, one bounded follow-up, independent failure/retry preserving the successful result, actual local OCR, verification gating, history preservation and the updated review/portfolio state. Statement coverage and August inflow/outflow update after verification; overdue stays 96 days/₹24,000, Axis checks remain Not configured and the transfer remains unallocated.

Hosted Grok access/acceptance is deferred by the user. Main promotion, deployment, production identity, bank integrations and final-version approval routing remain outside this local V1 delivery.
