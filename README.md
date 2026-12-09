# Agentic Credit Risk Workbench — Backend

Multi-tenant pre-loan eligibility and credit-risk assessment for financial institutions. The primary business scope is [the revised product brief](docs/product-brief.md). The earlier post-loan monitoring implementation is preserved as an explicit legacy demo, not the new underwriting workflow.

## Implemented foundation

- Neon Auth-compatible signed identity verification (EdDSA, issuer, expiry and optional audience); organization roles come from database membership, never client/model claims.
- Organization registration and membership-aware application list/create/detail APIs.
- PostgreSQL row-level security, transaction-local tenant/user settings and rejection of superuser/BYPASSRLS runtime connections.
- Idempotent application creation, exact integer-paise amounts, audit events and cross-tenant denial.
- pgvector policy chunk schema with immutable evidence, BGE-M3 (1024 dimensions) embedding validation and approved tenant/product/version/date/revision-filtered semantic search.
- Four underwriting role contracts: cash flow, credit history, debt/repayment capacity and policy compliance. Execution is explicitly not configured yet; the old two-agent workflow is available only in legacy demo mode.
- Scores and eligibility recommendations remain unconfigured, rather than inventing a methodology or applying the old overdue rule to new loans.

## Local development

Use PostgreSQL with the pgvector extension and separate migration-owner/runtime logins. See [local database setup](docs/local-postgres.md). Credentials stay in ignored `.env`.

```sh
npm ci
npm run db:migrate
npm run dev
```

Set `APPLICATION_MODE=underwriting` (default). Configure `NEON_AUTH_BASE_URL`, the verified branch token `NEON_AUTH_ISSUER`, and `NEON_AUTH_JWKS_URL` to enable authenticated application calls. Set `NEON_AUTH_AUDIENCE` when the provider issues an audience. The frontend uses the matching public `VITE_NEON_AUTH_URL`. Managed identity is not provisioned by this feature, and no production Neon deployment is performed.

Embedding calls use a local Hugging Face TEI service at `EMBEDDING_URL`; pin `BAAI/bge-m3` to the same exact model commit on that service and in `EMBEDDING_REVISION`. Model identity, revision, finite dimensions and vector normalization are verified. Queries fail rather than falling back to keyword search. The small initial corpus uses exact filtered cosine ranking; an approximate index should be added only after corpus/recall tests justify it. No retrieval percentage is claimed.

Authenticated endpoints live under `/api/underwriting`:

- `GET/POST /organizations`
- `GET/POST /organizations/:organizationId/applications`
- `GET /organizations/:organizationId/applications/:applicationId`
- `POST /organizations/:organizationId/policies/search`

Application POSTs require a UUID `Idempotency-Key`. Lists return at most 50 applications and an optional `nextCursor`.

## Verification and remaining implementation

`npm run check` and `npm run format:check` cover types, lint, tests and production build. Opt-in `UNDERWRITING_TEST_DATABASE_URL` must name a dedicated local `/underwriting_test_...` database with a non-bypass role. Adding `UNDERWRITING_TEST_OWNER_DATABASE_URL` enables real pgvector filtering fixtures; these are clearly synthetic embeddings, not live model acceptance. Historical integration suites use explicit `APPLICATION_MODE=legacy_demo` and remain separate.

This is the tenant/application/retrieval foundation, not the complete expanded platform. Policy approval APIs, broad document extraction, BullMQ/Redis jobs, four Python/LangGraph agents and tenant-scoped MCP, query rewriting/reranking and relevance-driven retrieval, approved scoring/report generation and final lending-decision workflow still need implementation and live acceptance. See the primary brief; do not mark these complete from schemas or role cards alone.

## Private original document uploads

Organization owners/admins can upload policy PDFs; owners/admins/analysts can upload borrower PDF, PNG, JPEG and CSV originals. Tenant membership is checked before accepting bytes. Reservations and retries are idempotent, originals are immutable, and downloads use 60-second attachment links. Limits are 20 MiB per file and 500 documents / 1 GiB reserved per organization. Signature and checksum checks do not constitute antivirus scanning, extraction, verification or policy approval; stored originals remain unprocessed and unverified.

Set `S3_BUCKET` and `AWS_REGION` in backend `.env`. The AWS SDK uses its standard credential chain (IAM role, AWS profile or environment credentials). Use a private bucket with Block Public Access and default encryption, and limit the application IAM permissions to GetObject and PutObject under its organizations prefix. No AWS resources are provisioned by the app. Live S3 acceptance remains pending bucket/region/credentials; automated storage tests use an explicit transport double.

Document routes under `/organizations/:organizationId/documents` support capabilities, paginated listing, metadata reservation (UUID Idempotency-Key), raw `PUT /:documentId/content` as application/octet-stream, and `GET /:documentId/download`. Run migrations with the migration owner; the runtime role needs SELECT/INSERT on underwriting.documents and UPDATE only on status/stored_at, preserving RLS.
