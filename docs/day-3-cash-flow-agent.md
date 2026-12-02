# Cash-flow agent

The second investigation agent selects read-only coverage, verified activity, candidate transfer and policy lookups through MCP. It identifies account-specific missing periods and reports cash-flow changes as observations. Missing periods remain unknown, not zero, and Axis checks remain Not configured. Only verified statement transactions are exposed through the activity tool.

Both agents share a bounded tool-loop implementation; that shared service is ordinary workflow code, not a third agent. Each definition has its own role, tool allowlist and mandatory evidence lookups. Repayment still requires schedule and ledger evidence. Cash-flow requires coverage before supported findings. The shared runner retains citation matching, transfer verification gating, eight model turns, twelve tool calls, abort handling and connection cleanup. It can receive a focused follow-up question from the later orchestrator.

Tests use explicit model doubles with actual MCP execution. They verify missing-period citations, exclusion of unverified transactions, role-specific tool restrictions, mandatory coverage and inconclusive output. Existing repayment tests remain regression checks after extracting the shared runner. Live Grok execution and parallel LangGraph/API wiring remain pending; no hosted model result is fabricated.
