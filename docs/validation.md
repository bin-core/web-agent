# Validation Record

**Date**: 2026-12-14

## Automated Gates

`pnpm check` passed:

- Prettier formatting check
- ESLint with zero warnings
- Strict TypeScript check
- 9 Vitest files, 22 tests
- Workspace builds

## Build Artifacts

- ESM: `packages/plugin/dist/web-agent-plugin.js` — 866.29 kB, 220.97 kB gzip
- UMD: `packages/plugin/dist/web-agent-plugin.umd.js` — 665.43 kB, 197.36 kB gzip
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
- Real BFF E2E: page-specific Agent/Session preparation and streamed response
  from `/api/v1/agent/chat/stream`.
- Self-hosted WebAgent E2E: local OpenTiny WebMcpClient obtained a page session
  and the full own-WebAgent/own-Cloud-Agent chat chain returned successfully.
- Assistant-stream E2E: Cloud Agent emitted multiple `text-delta` events before
  the final message, and the BFF forwarded them as incremental SSE deltas.

## Pending Production Integration

- Validate an authenticated private WebAgent endpoint if its deployment enables
  bearer authentication.
- Run browser E2E fixtures for actual Vue, React, and Angular hosts.
- Validate CSP behavior with the target hosting environments.
