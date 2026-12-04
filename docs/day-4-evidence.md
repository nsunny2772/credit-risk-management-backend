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

## Local OCR extraction

Migration 007 stores extraction attempts separately from source images. Install the CPU OCR runtime in a separate Python environment using `ocr/requirements.txt`, then set `OCR_PYTHON` to that environment's Python executable. `OCR_CACHE_DIRECTORY` optionally selects the model cache. The runtime follows the [official PaddleOCR quick start](https://www.paddleocr.ai/v3.3.0/en/quick_start.html). Model weights are downloaded when first used; inference reads the saved image locally. Python dependencies and model weights are not committed.

`POST /api/cases/C-2084/documents/:documentId/extractions` accepts `{}` and a UUID `Idempotency-Key`, returning 202 with a running attempt. Source bytes are loaded by the server from the authorized case. `GET` at the same path lists up to twenty most recent attempts, including their status, result or safe failure reason. Repeating a key replays the attempt; retrying a failed extraction needs a new key. Previous completed attempts cannot be changed or deleted.

The synthetic format parser retains recognized text, page 1 regions, bounding boxes, per-field source region IDs and confidence. Missing or uncertain fields remain explicit. The parser preserves signed credits/debits, reconciliation warnings and the statement's unallocated-transfer text; it does not post any repayment. All fields still require analyst review. No extracted transaction or coverage becomes verified at this stage.

One extraction runs per synthetic case, with a 90-second worker timeout and thirty-attempt limit. Interrupted work becomes a retryable failure after 180 seconds. Processing is tied to the API process; background queue/resumption is later work. Original image bytes are copied to a private temporary file for inference and removed afterwards.

Real local acceptance can be exercised with `OCR_TEST_PYTHON` and `EVIDENCE_TEST_DATABASE_URL` on a fresh isolated local Day 4 database. The committed OCR region fixture was captured from an actual PaddleOCR 3.3.2/Paddle 3.2.0 run; parser tests using it are separate from that real-runtime integration.

## Analyst verification and reassessment

Migration 008 preserves immutable verification records linked to the source document, extraction attempt and statement period. `GET /api/cases/C-2084/documents/:documentId/verifications` returns `{ verifications: [...] }`. `POST` at the same path requires a UUID `Idempotency-Key` and reviewed fields:

```json
{
  "extractionId": "a-completed-extraction-uuid",
  "borrowerId": "B-2084",
  "accountId": "A-2084",
  "period": "2026-08-01",
  "currency": "INR",
  "openingPaise": "4000000",
  "closingPaise": "6500000",
  "transactions": [
    {
      "bookedOn": "2026-08-10",
      "amountPaise": "8600000",
      "description": "Customer receipts",
      "page": 1,
      "row": 1
    },
    {
      "bookedOn": "2026-08-20",
      "amountPaise": "-8500000",
      "description": "Supplier payment",
      "page": 1,
      "row": 2
    },
    {
      "bookedOn": "2026-08-28",
      "amountPaise": "2400000",
      "description": "Transfer SYN-UTR-24000",
      "page": 1,
      "row": 3
    }
  ],
  "confirmed": true
}
```

All amounts are integer-paise strings, with nonzero signed transactions, unique source rows, valid dates within the requested month and reconciled balances. The server checks borrower/account/period ownership and a completed extraction from this source. It does not accept a caller-provided verification time, actor or repayment allocation. This remains an explicitly enabled synthetic demo; its server-recorded `synthetic-demo-review` actor is not bank authentication.

Verification atomically records reviewed values and the actual verification timestamp, creates source-linked account transactions, marks statement coverage verified and fulfils the evidence request. It does not post any loan repayment or alter an existing assessment. Repeating the same request key and values returns the original verification; changing values under that key is rejected. A verified period is immutable in V1; consequential corrections belong to the later approval workflow.

Run the existing assessment endpoint again to save new observations. Financial assessment date stays 4 September 2026 under the verified archived RBI scope. A new server-owned `inputs.evidenceRecordedAt` records when the refreshed statement evidence was known, allowing a statement reviewed later to update historical cash-flow observations without backdating its audit timestamp. Older snapshots retain their inputs, evidence, policy and results. Repayment date/verification filtering and the deterministic overdue calculation are unchanged. Axis checks remain **Not configured**.
