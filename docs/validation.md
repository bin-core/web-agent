# Validation Record

**Date**: 2026-12-15

## Automated Gates

`pnpm check` passed:

- Prettier formatting check
- ESLint with zero warnings
- Strict TypeScript check
- 11 Vitest files, 27 tests
- Workspace builds

## Build Artifacts

- ESM: `packages/plugin/dist/web-agent-plugin.js` — 1305.71 kB, 325.88 kB gzip
- UMD: `packages/plugin/dist/web-agent-plugin.umd.js` — 1041.91 kB, 288.97 kB gzip
- Playground: `apps/playground/dist/`

The UMD bundle was executed in jsdom and verified to:

- expose `WebAgentPlugin` and `init`;
- mount a host with a Shadow Root;
- return the same instance on duplicate initialization;
- remove the host after `destroy`.

## Validated Scenarios

- Contract defaults and malformed data rejection.
- Patch size, adapter, target, and read-only enforcement.
- Local target discovery and patch execution.
- Fixture Agent to host title mapping.
- Tenant manifest fetch, cache fallback, and cross-tenant rejection.
- Single-instance and teardown behavior.
- OpenTiny WebMCP initialization, WebMcpClient connection, and local tool
  registration.
- Cloud Agent BFF session preparation, normalized SSE mapping, and teardown.
- NestJS health, runtime, and manifest endpoints.
- Real self-developed Cloud Agent API E2E: tenant creation, Agent/Environment/
  Session creation, task execution, Browser/Write tools, artifact download, and
  session continuation.
- Real BFF E2E: fixed-Agent Session preparation, `page_session_id` metadata,
  Session reuse, Session-only archive, and streamed response from
  `/api/v1/agent/chat/stream`.
- Self-hosted WebAgent E2E: local OpenTiny WebMcpClient obtained a page session
  and the full own-WebAgent/own-Cloud-Agent chat chain returned successfully.
- Assistant-stream E2E: Cloud Agent emitted multiple `text-delta` events before
  the final message, and the BFF forwarded them as incremental SSE deltas.
- Session-bound MCP resolver: `{{session.metadata.page_session_id}}` was safely
  expanded into the MCP query URL and unresolved templates were rejected.
- Local Cloud Agent integration: the fixed Agent kept its version/identity, the
  BFF created a Cloud Session with `page_session_id`, Agent count stayed
  unchanged, and closing the page archived only the Session.
- Two-page concurrent browser E2E: two headless Chrome pages each obtained a
  different OpenTiny `sessionId`; Cloud Agent created independent remoter MCP
  sessions mapped to those IDs, and the prompts wrote `西湖甲页` and `西湖乙页`
  to their own page without cross-page updates.
- Hybrid mode E2E (default): `page-agent-tool`, `ui.apply_patch`, and
  `ui.list_targets` were all exposed.
- Generic page-tool E2E: only `page-agent-tool` was exposed.
  `browserState` found the article title and body fields and `fill` updated both.
- Adapter mode E2E: only `ui.apply_patch` and `ui.list_targets` were exposed.

## Pending Production Integration

- Sync the Cloud Agent `session_binding` capability to every deployment target
  before pointing the BFF at that environment.
- Validate an authenticated private WebAgent endpoint if its deployment enables
  bearer authentication.
- Run browser E2E fixtures for actual Vue, React, and Angular hosts.
- Validate CSP behavior with the target hosting environments.
