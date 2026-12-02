# Repayment agent

The repayment agent uses a hosted Grok Responses adapter and a real internal MCP client/server connection. The model selects schedule, repayment, transfer and policy lookups; there is no scripted production finding. It must use tools before submitting structured findings. The loop allows eight model turns, twelve evidence calls and a 60-second abort signal, with individual MCP calls limited to ten seconds. Caller cancellation is propagated. The SDK connections close after completion or failure.

Each supported finding requires schedule and repayment lookups plus citations matching records or policy versions actually returned by successful tool calls. A transfer citation requires needs_verification. Inconclusive results require open questions. These checks verify provenance and output structure; they do not prove every generated narrative claim correct, and analyst review is still required. The agent cannot post repayments, allocate transfers or alter deterministic policy results.

Configure XAI_API_KEY and XAI_MODEL in ignored backend .env. The adapter calls https://api.x.ai/v1/responses, sends store=false, and preserves returned encrypted reasoning items across model turns. It never returns credentials or raw provider error bodies to callers. A model is not silently selected when configuration is absent. This stage exports the agent factory; orchestration/API mounting and durable run storage are later Day 3 stages.

Local tests use an explicitly scripted model double and actual MCP calls to verify tool selection handling, citation rejection, transfer verification, limits, cancellation and inconclusive output. They do not prove live Grok access. The user's backend .env currently lacks XAI_API_KEY and XAI_MODEL, so hosted execution remains unverified.

References: https://docs.x.ai/developers/tools/function-calling and https://docs.x.ai/developers/model-capabilities/text/best-practices.
