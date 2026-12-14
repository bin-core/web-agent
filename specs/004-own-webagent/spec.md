# Feature Specification: Self-Hosted WebAgent

**Feature Branch**: `004-own-webagent`

**Created**: 2026-12-14

**Input**: Implement the WebAgent MCP proxy inside the existing NestJS BFF. No
runtime request may target an OpenTiny-hosted or other third-party WebAgent.

## Requirements

- **FR-001**: The NestJS BFF MUST expose `/api/v1/webmcp/mcp`.
- **FR-002**: The BFF MUST expose SSE proxy and message endpoints.
- **FR-003**: Browser OpenTiny WebMcpClient MUST obtain a page session from the
  self-hosted WebAgent.
- **FR-004**: Cloud Agent MUST call the self-hosted WebAgent using the configured
  host-reachable URL.
- **FR-005**: The BFF MUST proxy `tools/list` and `tools/call` between the
  browser and Cloud Agent.
- **FR-006**: The service MUST provide ping, list, client, tools, and reset
  diagnostics.
- **FR-007**: There MUST be no fallback to `agent.opentiny.design` or another
  third-party WebAgent.
- **FR-008**: Browser teardown MUST release the page session.

## Success Criteria

- **SC-001**: No third-party WebAgent URL exists in source or env examples.
- **SC-002**: A local OpenTiny WebMcpClient connects and receives a page session.
- **SC-003**: The full chain `WebMcpClient → own WebAgent → BFF → own Cloud
Agent → response` succeeds.
- **SC-004**: `pnpm check` and the UMD build pass.
