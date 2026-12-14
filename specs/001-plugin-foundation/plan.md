# Implementation Plan: Web Agent Plugin Foundation

**Branch**: `001-plugin-foundation` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-plugin-foundation/spec.md`

## Summary

Build a framework-neutral browser plugin that mounts one floating React
conversation widget inside a Shadow DOM. A React-free core owns runtime state,
Agent transport, local tools, capability loading, and UI patch routing. Hosts
register UI adapters; two built-in local tools let the Agent list targets and
request validated writes. The distributable includes UMD and ESM outputs and
bundles all runtime dependencies.

## Technical Context

**Language/Version**: TypeScript 5.9+, Node.js 22+

**Primary Dependencies**: `@opentiny/next-sdk` 0.4.12, React 19, Tailwind CSS 4,
Vite, Zod, pnpm, Turbo

**Storage**: Browser localStorage for tenant-scoped manifest cache; in-memory
credentials and session state

**Testing**: Vitest with jsdom for contracts, core, host bridge, runtime, and UI
state; Playwright-compatible fixtures are documented for later browser E2E

**Target Platform**: Modern evergreen browsers; Vue, React, Angular, and plain
JavaScript hosts; no IE support

**Project Type**: TypeScript library and browser widget monorepo

**Performance Goals**: Mount under 300 ms after bundle load in a warm browser;
UI patch validation under 50 ms for payloads up to 256 KiB; cache-backed startup
under 3 seconds without configuration service

**Constraints**: One instance per page; bundled React; Shadow DOM CSS isolation;
UMD and ESM outputs; remote Streamable HTTP/SSE MCP only; no remote JavaScript;
no CSS selectors from Agent; no mandatory confirmation or undo

**Scale/Scope**: One conversation session per page; multiple UI adapters and
targets; tenant-scoped manifests; hundreds of remote tools represented without
DOM impact

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

- Framework-neutral host contract: PASS. Core is React-free; UI is isolated in
  a Shadow DOM; hosts receive only typed JavaScript APIs.
- Ports and explicit ownership: PASS. Agent transport, remote capabilities,
  local tools, UI adapters, and UI application are separate packages/modules.
- Secure-by-default execution: PASS. Credentials stay in memory; patches are
  allowlisted and schema-validated; remote manifests are immutable.
- Contract-first evolution: PASS. Zod-backed contracts and versioned manifests
  are delivered in `plugin-contracts`.
- Verifiable delivery: PASS. Unit and integration tests cover the acceptance
  scenarios in the spec.

No constitution violations require justification.

## Project Structure

### Documentation (this feature)

```text
specs/001-plugin-foundation/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── public-api.md
│   ├── ui-adapter.md
│   ├── agent-transport.md
│   └── capability-manifest.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/
└── playground/
    ├── index.html
    └── src/

packages/
├── plugin-contracts/
│   ├── src/
│   └── tests/
├── plugin-core/
│   ├── src/
│   │   ├── agent/
│   │   ├── events/
│   │   ├── local-tools/
│   │   └── runtime/
│   └── tests/
├── plugin-host-bridge/
│   ├── src/
│   └── tests/
├── plugin-remote-runtime/
│   ├── src/
│   └── tests/
├── plugin-opentiny-adapter/
│   ├── src/
│   └── tests/
├── plugin-ui-react/
│   └── src/
└── plugin/
    ├── src/
    └── tests/
```

**Structure Decision**: Separate browser contracts, core, host bridge, remote
runtime, React UI, and composition package. This keeps React and transport
implementations out of the contract/core layers.

## Complexity Tracking

No constitution violations or exceptional complexity are required.
