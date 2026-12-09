# Reusable direct-to-S3 document storage

The object-storage interface only handles keys, metadata, presigning, HEAD and deletion. It has no policy, borrower or assessment dependencies. Domain key builders generate tenant-prefixed policy-version, application-document and report keys. Filenames never determine paths. Only policy PDF upload initialization is connected in this phase; existing borrower originals remain listable/downloadable.

## Request flow

All API routes use the existing verified identity and organization-membership authorization. An organization route parameter is a selector, not proof of tenant membership. No authentication bypass is introduced.

1. POST `/api/underwriting/organizations/:organizationId/documents` with a UUID `Idempotency-Key` and policy metadata (`kind`, `documentType`, `title`, `policyKey`, `policyVersion`, `productCode`, `fileName`, `mediaType`, `byteSize`, `sha256`). Only PDFs up to 20 MiB are accepted. The browser computes SHA-256.
2. The response includes document metadata, `policyVersionId`, `status: UPLOAD_PENDING`, and `upload: {url, headers, expiresIn}`. Treat the URL as a temporary secret; do not persist it or log it. PUT the File directly to that URL using the returned headers. Do not use the authenticated API HTTP client for S3.
3. Only after S3 success, POST `.../documents/:documentId/complete`. Backend HEAD verifies actual size, MIME, S3-validated SHA-256 checksum and signed tenant/document metadata. It marks the original UPLOADED and registers a draft in the existing policy_versions table in one transaction. It does not approve or process the policy.
4. A successful repeat completion returns the same document. A retry of initialization with the same key refreshes an expired URL. If a previous PUT succeeded but its response or completion was lost, initialization verifies the existing object and recovers completion without overwriting it. Different bytes/metadata need a new policy version.
5. GET `.../documents/:documentId/download` checks membership and object metadata and returns a short-lived attachment link.

API states map the existing immutable database values `awaiting_upload` and `stored` to `UPLOAD_PENDING` and `UPLOADED`. Existing rows and migration checksums are preserved. Pending reservations remain retryable; URL expiry does not expire or delete the reservation. Abandoned reservations count towards the existing quota (500 documents / 1 GiB per organization). Cleanup/retention policy is a later business operation; there is no delete API.

## AWS configuration

Set `AWS_REGION`, `S3_DOCUMENT_BUCKET` (existing `S3_BUCKET` is a fallback), `S3_PRESIGNED_UPLOAD_EXPIRY_SECONDS` (60–900, default 600), and `S3_PRESIGNED_DOWNLOAD_EXPIRY_SECONDS` (30–300, default 60). Credentials come from the standard AWS SDK chain: role, profile or environment. Never place them in frontend variables.

Use a private bucket, Block Public Access, default encryption and least-privilege GetObject/PutObject on `tenants/*`. Preserve GetObject access on legacy `organizations/*` if existing originals use that prefix. The generic delete operation requires DeleteObject permission only when an authorized future domain flow uses it; it is not exposed over HTTP. SSE-KMS requires the relevant KMS permissions, including those needed to retrieve checksums with HEAD. No bucket listing or public ACL is required.

Configure bucket CORS for the exact frontend origin, PUT method and these request headers: `content-type`, `if-none-match`, `x-amz-checksum-sha256`, `x-amz-meta-documentid`, `x-amz-meta-organizationid`, `x-amz-meta-sha256`. Permit GET only if a browser fetch preview needs it. A browser sets Content-Length automatically. The signature binds content length/type, checksum, ownership metadata and If-None-Match; the conditional write prevents replacing a stored object. Consider a bucket policy enforcing conditional writes for the application prefix.

The runtime role additionally needs `INSERT ON underwriting.policy_versions` for draft registration; it already needs SELECT there, and SELECT/INSERT plus column-restricted UPDATE(status,stored_at) on documents. Apply grants as the migration owner; do not grant BYPASSRLS or ownership to the runtime role. No new table is needed.

SHA-256 proves object integrity, not that a file is safe or semantically valid. PDF extension/MIME and size are checked before signing; the object checksum and metadata are verified after PUT. PDF parsing, malware scanning, OCR, workers, embeddings and RAG are deliberately outside this feature. Originals remain unprocessed and unverified. Live AWS acceptance awaits bucket/region/credentials and CORS configuration.
