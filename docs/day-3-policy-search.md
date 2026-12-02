# Policy retrieval foundation

Migration 003 indexes the curated policy titles and passages using PostgreSQL English full-text search with a GIN index. Existing immutable policy rows and earlier migrations remain unchanged.

The policy repository exposes bounded, parameterized search and separate exact ID/version lookup. Results preserve issuer, source URL, clause, version, content hash, scope and configuration status. Search ranking never approves a rule. The Axis public reference includes a curated summary rather than a verbatim regulatory clause and remains Not configured.

This is the retrieval foundation for the case-scoped investigation tools; no public search endpoint or agent execution is enabled by this change. Apply migrations only to an isolated development database during verification. Hosted model configuration remains pending.

References: https://www.postgresql.org/docs/current/textsearch-tables.html and https://www.postgresql.org/docs/current/textsearch-controls.html.
