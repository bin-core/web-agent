# Feature Specification: Qoder Agent with WebAgent Page Tools

**Feature Branch**: `002-qoder-webagent`

**Created**: 2026-12-14

**Status**: Draft

**Input**: Use Qoder Cloud Agent for model reasoning and Agent Loop, WebAgent as
the remote MCP gateway to the active browser page, and OpenTiny WebMCP core for
page-side tool registration and execution.

## User Scenarios & Testing

### User Story 1 - Bind a Qoder Session to the Active Page (Priority: P1)

A user opens the plugin on a business page. The plugin registers local UI tools
through OpenTiny WebMCP, connects them to WebAgent, and asks the self-developed
BFF to create a Qoder Session bound to that page MCP endpoint.

**Acceptance Scenarios**:

1. **Given** WebAgent returns a page session ID, **When** plugin startup
   completes, **Then** the BFF has bound that page session to a Qoder Session.
2. **Given** WebAgent is unavailable, **When** plugin startup occurs, **Then**
   the widget reports a connection failure and does not create a Qoder Session.
3. **Given** Qoder binding fails, **When** startup occurs, **Then** the
   WebAgent connection is closed and the plugin reports the error.

---

### User Story 2 - Chat Through Qoder and Modify Page UI (Priority: P2)

The user sends a message to the plugin. Qoder performs model reasoning and calls
page tools through WebAgent. OpenTiny WebMCP executes the page tool and the
result returns to Qoder.

**Acceptance Scenarios**:

1. **Given** a ready Qoder Session, **When** a user message is sent, **Then**
   the BFF sends it to Qoder and the plugin streams assistant deltas.
2. **Given** Qoder invokes `ui.apply_patch` through WebAgent, **When** the page
   executes it, **Then** only the registered UI target changes.
3. **Given** the user cancels, **When** cancellation succeeds, **Then** the
   active run stops without closing the reusable Qoder Session.

## Requirements

- **FR-001**: The plugin MUST use `@opentiny/next-sdk/core` WebMCP APIs and MUST
  NOT create a browser-side `AgentModelProvider`.
- **FR-002**: The plugin MUST connect OpenTiny WebMCP to WebAgent and retain the
  returned page session ID.
- **FR-003**: The plugin MUST pass the page session ID to the self-developed BFF
  when creating a Qoder Session binding.
- **FR-004**: Qoder PAT/SAT credentials MUST remain in the BFF and MUST NOT be
  exposed to the browser bundle.
- **FR-005**: The BFF MUST normalize Qoder SSE events into the plugin transport
  event contract.
- **FR-006**: The plugin MUST support sending messages, streaming deltas,
  completion, failure, and cancellation through the BFF.
- **FR-007**: The BFF MUST configure Qoder with a WebAgent Streamable HTTP MCP
  URL containing the active page session ID.
- **FR-008**: Qoder page tool access MUST be exposed through MCP Toolset rather
  than browser-side custom tools.
- **FR-009**: Plugin teardown MUST close the WebAgent connection and BFF event
  stream.
- **FR-010**: The plugin MUST provide a BFF contract document and local adapter
  tests that do not require production Qoder credentials.

## Success Criteria

- **SC-001**: A configured integration can bind an active page to Qoder and
  exchange one streamed conversation turn.
- **SC-002**: 100% of accepted UI patches remain limited to registered targets.
- **SC-003**: Qoder credentials are absent from generated UMD/ESM bundles and
  browser environment values.
- **SC-004**: The test suite covers successful binding, event mapping, failure,
  cancellation, and teardown without a live Qoder account.

## Assumptions

- The BFF provides `/sessions`, `/sessions/{id}/messages`,
  `/sessions/{id}/events`, and `/sessions/{id}/cancel`.
- The BFF owns Qoder Agent, Environment, Session, MCP configuration, PAT/SAT,
  and token refresh.
- WebAgent is reachable from Qoder Cloud through a secured public endpoint.
- Page tool results return through WebAgent to Qoder; no browser UI is required
  to forward MCP results manually.
