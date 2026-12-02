# Parallel investigations

LangGraph fans out to the repayment and cash-flow agents, persists each result independently, then joins for at most one cited cross-agent follow-up proposed by an agent. The coordinator is workflow code, not a third agent. A follow-up retains the target's prior attempt in the append-only audit. Failed attempts retain earlier findings and can be retried independently while the other agent continues.

Migration 004 adds saved runs and append-only investigation events. Run inputs preserve the original borrower/evidence snapshot; event records preserve state transitions, prior attempts and tool traces. New evidence requires a new run. Start requests use case-scoped UUID idempotency keys. Retry keys are bound to an agent and failed attempt, with at most twenty retries per run. Row locks serialize transitions and stale attempt completions cannot replace a newer attempt. The process permits at most four active workflow jobs, and the database prevents a second unfinished run for the same case.

The first demo deliberately grants access only to open synthetic C-2084 when INVESTIGATIONS_ENABLED=true. No model argument can expand that grant. The MCP service rechecks case access on every lookup and uses the original saved evidence. This demo gate is not analyst authentication or bank authorization; non-synthetic cases are denied. Keep the feature disabled in shared/production environments until real identity and case permissions are integrated.

Backend .env settings: INVESTIGATIONS_ENABLED=true for an isolated demo, XAI_API_KEY, XAI_MODEL and its development DATABASE_URL. Never supply model credentials through Vite. The capabilities endpoint reports only availability booleans. Existing health and deterministic assessment APIs do not need a model. Do not run migrations or demo seeds on the linked production database as part of local verification.

Endpoints:

- GET /api/investigations/capabilities returns enabled, configured and syntheticOnly.
- POST /api/cases/:caseId/investigations accepts an empty body and UUID Idempotency-Key; returns 202 with the saved run.
- GET /api/cases/:caseId/investigations returns {run}, the latest saved run or null.
- GET /api/cases/:caseId/investigations/:runId returns the current saved run, including partial findings.
- POST /api/cases/:caseId/investigations/:runId/retry accepts agent, failedAttemptId and UUID Idempotency-Key; returns 202 with the same run and new attempt.

Execution currently runs in the API process. Results survive restart, but in-flight computation does not automatically resume. An authorized status read marks unfinished attempts older than three minutes as interrupted and retryable. BullMQ/Redis and durable automatic resumption remain later work. Agent execution itself has bounded model turns, tool calls and cancellation; no financial ledger or policy result is changed by this workflow.

Validation includes real LangGraph parallel branches, partial results, one follow-up, independent idempotent retry and an optional PostgreSQL/HTTP integration test. Run that test only with INVESTIGATION_TEST_DATABASE_URL pointing to a migrated/seeded localhost database named credit_risk_day3*. It uses an explicitly mocked Grok HTTP transport with real API routes, MCP tools and PostgreSQL. It does not prove hosted Grok access. Live model verification remains pending credentials.

LangGraph reference: https://docs.langchain.com/oss/javascript/langgraph/graph-api.

Separate-origin browser requests use the Idempotency-Key header for assessments, investigation starts and agent retries. CORS explicitly allows that header alongside Content-Type and Authorization while preserving the configured origin restriction. Regression tests cover all three preflight paths and denial of unrelated origins. This header repair does not enable the synthetic demo or change model credentials.

Final validation adds regression checks for a retry/follow-up completion race, stale attempt results, closed-case access revocation and interrupted-work recovery without losing the successful agent. Queuing a follow-up explicitly clears the run completion time before the new attempt starts. Synthetic HTTP/MCP/PostgreSQL verification is separate from live Grok acceptance; do not treat transport doubles as a hosted-model result.
