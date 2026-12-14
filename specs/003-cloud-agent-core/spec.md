# Feature Specification: Self-Developed Cloud Agent Core

**Feature Branch**: `003-cloud-agent-core`

**Created**: 2026-12-14

**Input**: Replace Qoder and `qca-sdk` with direct REST/SSE calls to the
self-developed Cloud Agent platform at `http://127.0.0.1:8090`.

## User Scenarios & Testing

### User Story 1 - Bind a Page to a Cloud Agent Session

When a plugin page connects to WebAgent, the BFF creates a page-specific Cloud
Agent with a WebAgent MCP Server URL and a Session using that Agent.

### User Story 2 - Stream a Cloud Agent Turn

The user sends a message. The BFF opens the Cloud Agent SSE stream, sends a
`user.message`, forwards normalized deltas to the plugin, and completes when the
Session becomes idle.

### User Story 3 - Clean Up Resources

Cancellation interrupts the active Cloud Agent turn. Plugin teardown archives
the page Session and its derived Agent.

## Requirements

- **FR-001**: Remove `qca-sdk`, Qoder PAT, Qoder Session, and Qoder client code.
- **FR-002**: Use only native HTTP to call the self-developed Cloud Agent API.
- **FR-003**: Use the configured base URL `http://127.0.0.1:8090`.
- **FR-004**: Create a page-specific Agent carrying the WebAgent MCP URL with the
  current WebAgent `sessionId`.
- **FR-005**: Configure an MCP Toolset for `ui.list_targets` and
  `ui.apply_patch`.
- **FR-006**: Create an environment automatically if no Environment ID is set.
- **FR-007**: Open SSE before sending `user.message` and forward Agent output.
- **FR-008**: Handle `session.status_idle`, `requires_action`, `session.error`,
  cancellation, and archive semantics.
- **FR-009**: Keep Cloud Agent credentials only in the BFF.
- **FR-010**: Use document-contracted response/error formats and request IDs for
  diagnostics.

## Success Criteria

- **SC-001**: No `qca-sdk` or Qoder-specific code remains.
- **SC-002**: BFF health/runtime endpoints report `runtime: cloud-agent`.
- **SC-003**: Unit tests cover Agent creation, Session binding, SSE parsing,
  completion, cancellation, and teardown without a live credentialed model.
- **SC-004**: `pnpm check` passes and UMD remains loadable.
