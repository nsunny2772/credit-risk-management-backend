# Synthetic workbench read APIs

These read models are limited to the seeded B-2084/C-2084 synthetic demo. They do not implement production identity, assignments or approval routing.

- `GET /api/portfolio` returns borrowers with verified-ledger overdue balance/days, current statement gaps, open case/request counts and the last saved assessment status. A missing assessment is not reported as an approved policy result.
- `GET /api/review-queue` returns basic cases and evidence requests, including fulfilment and uploaded-document counts. Unallocated transfers remain flagged after a statement is verified.
- `GET /api/activity` and `/api/cases/C-2084/activity` return the latest 200 recorded events, newest first: case opening, assessment, evidence request, source upload, extraction start/completion, verification and agent workflow changes. Source bytes and provider credentials are not included.
- `GET /api/cases/C-2084/investigation-events/:sequence` returns the exact saved investigation snapshot for an audit event, rather than substituting a later retry or mutable current run. Event sequence is a decimal string.
- `GET /api/policies/configuration` distinguishes the configured, dated RBI demo criterion from reference-only documents and unconfigured Axis thresholds. Source/version/hash checks are shared with the deterministic policy engine; retrieval alone does not configure a rule.

Full audit pagination, user/case access control and approval workflow remain final-version work. Original assessment, policy, source-document, extraction, verification and investigation-event records are retained by their existing immutability guards.
