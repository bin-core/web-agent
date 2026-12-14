# Implementation Plan: Qoder Agent with WebAgent Page Tools

**Branch**: `002-qoder-webagent` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-qoder-webagent/spec.md`

## Summary

Keep the React plugin and UI adapter architecture. Replace browser-side
`AgentModelProvider` with a Qoder BFF transport. Connect OpenTiny WebMCP to
WebAgent to obtain a page session ID, register local UI tools, and bind that page
session to a Qoder Session through the BFF. Qoder invokes page tools through its
MCP Toolset configured with the WebAgent Streamable HTTP URL.

## Technical Context

**Language/Version**: TypeScript 5.9+, Node.js 22+

**Primary Dependencies**: `@opentiny/next-sdk/core` 0.4.12, React 19, Tailwind
CSS 4, Vite, Zod, pnpm, Turbo

**Storage**: In-memory credentials, tenant manifest cache, BFF-owned Qoder
Session state

**Testing**: Vitest/jsdom with mocked OpenTiny WebMcpClient and BFF SSE

**Target Platform**: Modern browsers and Qoder Cloud BFF

**Project Type**: Framework-neutral UMD/ESM browser plugin plus BFF contract

**Constraints**: Qoder PAT/SAT only on BFF; one page session; WebAgent is
required; page tools are MCP tools, not Qoder browser custom tools

## Constitution Check

- Framework-neutral host contract: PASS.
- Explicit ownership: PASS; Qoder reasons, WebAgent routes, OpenTiny executes.
- Secure credentials: PASS; Qoder credentials stay in BFF.
- Versioned contracts: PASS; BFF event contract is normalized and tested.
- Verifiable delivery: PASS; adapter tests cover bind, stream, cancel, and
  teardown without production credentials.

## Source Structure

```text
packages/
├── plugin-opentiny-adapter/
│   └── src/
│       ├── page-bridge.ts
│       └── index.ts
├── plugin-qoder-adapter/
│   ├── src/
│   │   ├── qoder-transport.ts
│   │   ├── sse.ts
│   │   └── index.ts
│   └── tests/
└── plugin/
    └── src/index.tsx
```

The old browser-side `AgentModelProvider` transport is removed from the
production composition. Fixture transport remains test-only.
