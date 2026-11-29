# Day 1 demo

Use an isolated PostgreSQL database and a direct connection for setup. Keep credentials in the ignored `.env`. No production changes or deployment are automatic.

```sh
npm run db:migrate
npm run db:seed
npm run db:policies
npm run build
npm start
```

Open `/api/borrowers/B-2084`. Expected: two loans, nine posted repayments, an overdue balance of 2400000 paise, 96 days overdue, an unallocated transfer of 2400000 paise, and missing August 2026 coverage for account A-2084. The case date is 4 September 2026. The schedule intentionally contains a single unpaid May instalment while subsequent instalments have explicit verified allocations. Transfers do not participate in that ledger calculation.

`npm run db:seed` is repeatable and does not overwrite an existing case. For a fresh demo, run `RESET_DEMO=yes npm run db:reset-demo` outside production. Reset is limited to the synthetic B-2084 case and refuses to remove assessment or investigation history. Policy versions are not reset.

The frontend uses the matching response contracts in `src/models/borrower.model.ts`. Open the portfolio, select B-2084, inspect the Evidence tab, open the transfer record and compare its posted ledger entries, then inspect August statement coverage and the policy source drawer.

## Document and model prerequisites

`fixtures/statement-2026-08.png` is a synthetic, raster-only August statement with a matching expected extraction JSON. It has a masked account number, opening/closing balance, and three transactions. The expected JSON is a manual verification oracle, never a replacement for OCR output. The fixture is not loaded into evidence by seeding. Upload and analyst verification remain Day 4 work; it must not silently close the seeded evidence gap.

Run `npm run demo:prerequisites` to inspect local Python PaddleOCR/Paddle availability without printing credentials. PaddleOCR and Paddle are absent in the current environment. OCR extraction and parser versions remain unverified until a supported Python environment and model assets are installed. A readable fixture alone does not complete OCR readiness.

The user selected a hosted LLM and deferred configuration. No model credentials, endpoint or model name have been configured or called. Model access remains unverified. Exactly two agents are planned; no agent runtime is implemented on Day 1.

## Verified and deferred

Schema, repeatable seed, guarded reset, policy source seeding, strict build/lint, existing backend tests and real HTTP reads were verified on isolated PostgreSQL 17. Earlier assessment and investigation arrays remain empty. The RBI executable criterion, agent execution and evidence updates belong to later days. Axis checks stay Not configured.

The linked Neon production database and the running Northflank deployment have not been changed by this work. Apply reviewed migrations to a Neon development branch before production promotion. No automatic schema setup is added to the server startup.
