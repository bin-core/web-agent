# Validation Record

**Date**: 2026-12-23

## Automated Gates

`pnpm check` passed:

- Prettier formatting check
- ESLint with zero warnings
- Strict TypeScript check
- 18 Vitest files, 54 tests
- Workspace builds

## Build Artifacts

- ESM: `packages/plugin/dist/web-agent-plugin.js` — 1573.87 kB, 389.25 kB gzip
- UMD: `packages/plugin/dist/web-agent-plugin.umd.js` — 1242.00 kB, 344.38 kB gzip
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
- Qoder-style Session update: BFF loads the fixed Agent version, creates one
  Session, then submits complete session-specific `mcp_servers` and `tools`
  arrays with a concrete WebAgent `sessionId`.
- Latest Cloud Agent E2E: two browser pages created independent Sessions,
  Session MCP snapshots resolved to different page IDs, and the prompts wrote
  “更新甲” and “更新乙” to their own pages.
- Assistant messages render GitHub-flavored Markdown including headings,
  lists, tables, code blocks, links and images; raw HTML is skipped.
- Assistant process timeline shows thinking markers, tool calls, permission
  policy, tool input and tool output; the timeline expands during streaming
  and remains available after completion.
- Message list follows streamed output automatically; scrolling away pauses
  following and displays a resume button that returns to the latest message.
- Intranet HTTPS check passed: `window.isSecureContext` is true, the browser
  connects through the same-origin `/api` proxy, and the plugin reaches the
  ready state without console exceptions.
- Session update failure archives the newly created Session.
- Existing MCP servers and tool groups are preserved while the `web_agent`
  entry is replaced.
- Generic mode E2E: `page-agent-tool` and `rich_text.*` were exposed.
  `browserState` found the article title and body fields, `fill` updated whole
  content, and `rich_text.select_text` / `rich_text.format` selected and
  formatted a text range without mouse dragging.
- Hybrid mode E2E: `page-agent-tool`, `rich_text.*`, `ui.apply_patch`, and
  `ui.list_targets` were all exposed.
- Adapter mode unit coverage verifies cursor/target feedback through
  `resolveElement`, OpenTiny SimulatorMask reuse, and the fallback overlay.
- Assistant state tests verify collapsing keeps the panel mounted and preserves
  expanded process, scroll position, and follow state; cancellation terminates
  the streaming assistant message and clears progress state.
- Contextual rich-text tools are generic DOM implementations: browser Range
  selection plus editing commands, with DOM Range wrapping fallback when
  `execCommand` is unavailable.

## Pending Production Integration

- Validate an authenticated private WebAgent endpoint if its deployment enables
  bearer authentication.
- Run browser E2E fixtures for actual Vue, React, and Angular hosts.
- Validate CSP behavior with the target hosting environments.
