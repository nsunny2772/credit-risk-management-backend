# Evidence requests

Migration 005 adds persisted requests against an existing review case. The synthetic demo is enabled only with `EVIDENCE_ENABLED=true`; it accepts the open C-2084 synthetic case. Production analyst identity and permissions are not implemented by this demo gate.

- `GET /api/cases/C-2084/evidence-requests` returns `{ requests: [...] }`.
- `POST /api/cases/C-2084/evidence-requests` accepts only `{ "statementId": "S-2026-08" }` and a UUID `Idempotency-Key`. A new request returns 201; a repeated key or existing open request returns 200 and the original record. Reusing a stored key for another period returns 409.

A foreign period is rejected, as are verified or pending-verification statements. Case locking serializes concurrent requests, and the database prevents duplicate open requests. Requests stay open until a subsequent analyst-verification feature fulfils them. Creating a request does not alter coverage, repayments, transfers, policy checks or assessment history. Responses expose server-recorded creation time.

For isolated integration verification, use `EVIDENCE_TEST_DATABASE_URL` pointing to a local database named `credit_risk_day4...`, after migrations, synthetic seed and policies. Tests reject other database targets. No production connection is required.

Upload, PaddleOCR extraction, document review, verification and assessment comparison are separate Day 4 work still in progress.

## Statement source upload

Migration 006 preserves original document bytes in PostgreSQL for this bounded synthetic demo. `POST /api/cases/C-2084/evidence-requests/:requestId/documents` accepts a raw `image/png` body and UUID `Idempotency-Key`. The image must be a valid single-page PNG, at most 3 MB and 2500 × 3500 pixels. PNG CRC and decoding are checked; compressed HTTP request bodies are unsupported. Each synthetic case is limited to ten uploaded documents.

A new upload returns 201 and metadata `{ id, caseId, requestId, sha256, width, height, createdAt }`. Repeating the same key and image returns the original record with 200; changing the image or request under that key returns 409. The request must belong to the open synthetic case.

`GET /api/cases/C-2084/evidence-requests/:requestId/documents` lists metadata. `GET /api/cases/C-2084/documents/:documentId/content` returns original PNG bytes with a private, no-store cache policy. The frontend should fetch the source as a blob using the configured API client, then display a local object URL, so separate API origins work without weakening resource isolation headers.

Original source bytes and provenance are immutable. Upload changes the statement to pending verification, without adding any transaction, fulfilling its evidence request, running an assessment or changing the repayment ledger. Extraction and analyst verification are subsequent features.
