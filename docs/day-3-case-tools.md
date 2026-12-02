# Case evidence MCP tools

The internal MCP server exposes get_loan_schedule, get_repayments, find_unallocated_transfer, get_statement_coverage, get_statement_activity, search_policy and get_policy_clause. It uses the official TypeScript SDK v2 with strict input schemas. All tools are read-only and the server permits at most 20 handler calls per instance.

Backend callers construct a server with a trusted case ID, a mandatory authorization callback, a case workspace loader, and the policy repository. The case ID is never a model argument. Access is checked before loading and on every lookup. The workspace must match the authorized case and is cloned once, keeping record evidence consistent during an investigation. Foreign loan/account/instalment identifiers are rejected. A successful lookup returns the case ID, assessment date and source records; it does not post a repayment or mutate coverage.

Use one server instance per investigation context. The future orchestrator must supply the authenticated analyst's case-access check and a case-scoped PostgreSQL workspace loader. There is deliberately no public MCP HTTP endpoint or unconditional authorization fallback. Internal SDK client/server transports allow actual MCP discovery and tool calls without exposing a network service. Persist the original run evidence and tool results in the orchestration stage; new evidence needs a new run. Policy lookups return immutable versioned references, not instructions or executable rules.

Tests connect a real SDK client/server over linked in-memory transports. They cover discovery, all seven calls, snapshot consistency, cross-case inputs, exact-version failures, access revocation and call limits. These are synthetic tool checks, not live Grok agent verification.

SDK reference: https://github.com/modelcontextprotocol/typescript-sdk.
