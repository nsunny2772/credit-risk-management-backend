# Credit Risk Backend

Independent TypeScript Node.js and Express API. Requires Node.js 24 and npm 11.

Day 3 progress: policy retrieval, both MCP-backed agent definitions and parallel LangGraph investigation APIs are implemented. Saved runs support per-agent progress, one cross-agent follow-up and independent retries with append-only audit events. The synthetic demo is disabled by default; live Grok verification is pending model credentials. See [investigation setup and limits](docs/day-3-orchestration.md).

Final backend validation covers retry/follow-up races, stale completions, closed-case access revocation, interrupted-work recovery and append-only audit records. The full local HTTP/MCP/PostgreSQL checks use a mocked Grok transport; hosted-agent acceptance remains pending and must be recorded separately.

From this folder:

```sh
npm ci
# Only create this file if Neon has not already populated it.
test -f .env || cp .env.example .env
npm run dev
```

The API listens at http://127.0.0.1:3001. Run `npm run build` before `npm start` to compile and run the production API. `npm run dev` uses tsx with file watching. `npm run check` runs lint, strict type checks, tests, and build; `npm run format` formats source files.

PostgreSQL is optional. Set DATABASE_URL in .env to connect to an existing database. Borrower APIs require the Day 1 schema and seed described below. No schema changes run during API startup.

## Source imports

Use backend aliases without file extensions, such as `@connection/database`, `@services/health.service`, `@controllers/health.controller`, and `@config`. Root source files use `@src/app`; test helpers use `@tests/http-test-server`. The paths are defined in tsconfig.json. tsx resolves them in development and tests; the production build uses tsc-alias to rewrite them to relative `.js` imports, so plain Node can run dist/server.js.

## Tests

Backend tests use Mocha, `node:assert/strict`, and Node's built-in `fetch`. TypeScript tests run through the existing tsx loader. Run `npm test` or `npm run check` from this folder. The test-server helper binds an available local port and closes the server and connections after each check, including failures. Database checks use injected fakes and need no live Neon connection.

## HTTP middleware

The app uses Helmet security headers, an explicit CORS origin list, response compression, API rate limiting, Winston JSON logs, request IDs, and Yup environment validation. JSON request bodies remain limited to 64 kB; Express already supplies the parser.

Set `CORS_ORIGIN` to the frontend origin. The default is `http://127.0.0.1:5173`; same-origin requests do not require CORS headers. Unlisted origins receive no CORS permission. CORS does not authenticate callers or stop non-browser clients, and cookie credentials are not enabled.

`RATE_LIMIT_MAX` defaults to 100 requests per 15 minutes (`RATE_LIMIT_WINDOW_MS=900000`) for `/api` routes. Health probes are outside the limiter. Its store is per-process memory; multiple API instances will need a shared store when we add that deployment topology.

`TRUST_PROXY_HOPS` defaults to zero. Change it only to match a controlled reverse-proxy topology so client IPs and HTTPS detection are reliable. HSTS and insecure-request upgrading apply to HTTPS requests; local HTTP still receives the other Helmet protections. `LOG_LEVEL` accepts error, warn, info, debug, or silent. Logs omit bodies, headers, query strings, and environment values; responses carry `X-Request-Id` for correlation.

## Neon configuration

`neon.ts`, the ignored `.neon` project link, and the ignored `.env` credentials file live in this backend folder. Run Neon commands here:

```sh
neon deploy
```

The existing link targets project `dawn-math-96002560`, branch `production`, in organization `org-holy-mouse-98363424`. Deploy reconciles the existing configuration and refreshes `.env`; it does not host the Express application. Only Postgres is configured. Auth, Functions, Storage, Realtime, and AI Gateway have not been enabled for the app.

The backend loads `.env` relative to its own folder regardless of the working directory. Explicit runtime environment variables take precedence. `DATABASE_URL` is the pooled application connection; retain `DATABASE_URL_UNPOOLED` for future migrations. Both stay on the server. The existing `pg` driver is appropriate for our long-running Express/Docker process, following [Neon's connection guidance](https://neon.com/docs/connect/choose-connection).

The installed user-level Neon plugin supplies the skills and MCP server across projects; no duplicate project-local MCP configuration is required.

- GET /health and /health/live report API liveness.
- GET /health/ready reports 200 with database=not_configured when omitted, 200 with database=connected when reachable, or 503 when configured but unavailable.

Request flow: routes → controllers → services → repositories → PostgreSQL. app.ts builds the testable Express application; server.ts handles startup and graceful shutdown. Borrower queries live in repositories and use parameters. Reserved source folders contain .gitkeep placeholders.

Dependencies are intentionally absent from the source tree. The UI lives in the separate [frontend repository](https://github.com/nsunny2772/credit-risk-management-frontend). This repository starts the API independently; set CORS_ORIGIN to the deployed frontend origin.

## Project scope

This app is part of the Agentic Credit Risk Workbench for monitoring existing small-business loans. Version one uses synthetic records, deterministic sourced policy checks, exactly two investigation agents, and analyst-verified evidence. Day 1 includes synthetic borrower records, read-only evidence APIs, dated policy provenance and a scanned statement fixture. Executable policy checks, agents and verified uploads remain later-day work.

GitHub Actions checks formatting, lint, types, tests, and the production build for this repository.

## Branch workflow

Use task branches → pull request into dev → pull request into main. Day 1 implementation is on `task/day-1`.

## Day 1 database foundation

Run `npm run db:migrate`, then `npm run db:seed`. Both use the direct `DATABASE_URL_UNPOOLED` from the ignored `.env`. The application retains pooled `DATABASE_URL`. Migrations are transactional, locked, and checksummed. Test on an isolated database before applying to the linked production database. No startup command migrates or seeds automatically.

The repeatable synthetic case is B-2084, dated 4 September 2026. It has two term loans, a verified repayment ledger, a separate unallocated ₹24,000 transfer, and missing August statement coverage. Amounts are integer paise. Seed is a no-op once the borrower exists. `RESET_DEMO=yes npm run db:reset-demo` restores only this synthetic borrower outside production and refuses to delete existing assessment or investigation history.

Verified on isolated PostgreSQL 17: migration, seed twice, guarded reset, production build, and lint. Production data has not been changed.

## Day 1 outcome and prerequisites

Read [the demo walkthrough](docs/day-1-demo.md), [API contracts](docs/api-contracts.md) and [policy provenance](docs/policy-sources.md). Run `npm run db:policies` after migrating/seeding to load the RBI clause and reference-only Axis document. `/api/borrowers/B-2084` returns the complete case, including source records and empty assessment/investigation histories. `/api/cases/C-2084/evidence` scopes evidence to the case. No mutation endpoints are exposed.

Verified with the compiled API on isolated PostgreSQL 17: ₹24,000 overdue, 96 days, two loans, nine verified repayments, one unallocated transfer, one missing August statement, source lookup, and safe 400/404 responses. Migration and policy seeding were repeated. Reset refuses missing confirmation and existing assessment history. Existing lint, strict types, 12 tests and build pass. Dependencies and build output were kept in temporary verification copies.

The synthetic scanned August statement and expected extraction values are in `fixtures/`. `npm run demo:prerequisites` reports that hosted model access is deferred by the user and local PaddleOCR/Paddle are unavailable; OCR extraction is unverified. The Day 1 daily outcome remains partially complete until those prerequisites are resolved. No model calls, production migration, deployment or pushes were performed. Four backend commits record this work.

## Day 2 progress

The deterministic overdue criterion, case-scoped assessment APIs, idempotent runs and append-only history are implemented. Read [Day 2 setup, API and verification](docs/day-2-assessments.md). The seeded case produces Criterion met, ₹24,000 unpaid and 96 days overdue. Saved runs retain original calculation inputs, policy text/version and evidence; later evidence changes require a fresh run. The frontend can select earlier snapshots and open their calculation/source records. Axis checks remain Not configured.

Verified locally with isolated PostgreSQL 17: 30 backend tests (including three database integration checks), lint, strict types and production build. Day 2 features are delivered through feature-named task branches, with one commit per PR into dev. Each PR passes CI and merges before the next feature commit is created. The earlier hourly batch schedule was removed at the user’s request. Promotion from dev to main and deployment remain separate actions.

## Day 4 progress

Missing-statement requests can now be recorded against the existing open synthetic review case. Apply migration 005 and explicitly set `EVIDENCE_ENABLED=true` for the local synthetic demo. This gate is separate from Grok access, disabled by default, and is not production authentication. Requests do not verify statements or change financial records. Upload, OCR, analyst verification and reassessment integration remain in progress. See [the evidence-request API](docs/day-4-evidence.md).

Statement source uploads are now implemented for the synthetic PNG fixture. Migration 006 preserves source bytes and checksums with case-scoped access, validation, bounded storage and idempotent retry. Upload sets coverage to pending verification; it does not approve extracted values or update repayments. Local OCR and analyst verification remain pending.

Local statement OCR now runs through an explicit Python CPU runtime configured with `OCR_PYTHON` and `ocr/requirements.txt`. Extraction attempts and source regions/confidence are retained for analyst review; failed or interrupted work can be retried. Results remain unverified and do not enter cash-flow observations until the verification feature is complete.

Analyst verification now saves reviewed statement values atomically, updates coverage, and fulfils the evidence request. A fresh assessment records updated cash-flow observations using a server-recorded evidence timestamp while preserving the fixed financial assessment date and earlier snapshots. Statement transfers remain account evidence; they are never posted as loan repayments. Axis checks remain Not configured. The source-linked frontend review action is enabled when this API is available.

## Supporting workbench APIs

Portfolio flags, the review queue, recorded case activity and exact historical investigation-event snapshots now have bounded read APIs. Policy configuration is reported separately from source retrieval using the same dated source/hash validation as the deterministic engine. See [workbench API contracts](docs/workbench-api.md). These endpoints remain scoped to the seeded synthetic demo; production identity and approvals are later work.

## Final backend acceptance

All 76 backend checks pass with four isolated local PostgreSQL databases and real local PaddleOCR, including the complete two-agent → evidence → verification → reassessment lifecycle. No tests were skipped in that run; formatting, lint, strict types and production build passed. Grok uses an explicit transport double for repeatable acceptance; hosted execution remains deferred. Read [V1 acceptance setup and boundaries](docs/v1-acceptance.md). The original ₹24,000/96-day result and immutable earlier snapshot are preserved after statement verification.
