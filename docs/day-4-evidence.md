# Evidence requests

Migration 005 adds persisted requests against an existing review case. The synthetic demo is enabled only with `EVIDENCE_ENABLED=true`; it accepts the open C-2084 synthetic case. Production analyst identity and permissions are not implemented by this demo gate.

- `GET /api/cases/C-2084/evidence-requests` returns `{ requests: [...] }`.
- `POST /api/cases/C-2084/evidence-requests` accepts only `{ "statementId": "S-2026-08" }` and a UUID `Idempotency-Key`. A new request returns 201; a repeated key or existing open request returns 200 and the original record. Reusing a stored key for another period returns 409.

A foreign period is rejected, as are verified or pending-verification statements. Case locking serializes concurrent requests, and the database prevents duplicate open requests. Requests stay open until a subsequent analyst-verification feature fulfils them. Creating a request does not alter coverage, repayments, transfers, policy checks or assessment history. Responses expose server-recorded creation time.

For isolated integration verification, use `EVIDENCE_TEST_DATABASE_URL` pointing to a local database named `credit_risk_day4...`, after migrations, synthetic seed and policies. Tests reject other database targets. No production connection is required.

Upload, PaddleOCR extraction, document review, verification and assessment comparison are separate Day 4 work still in progress.
