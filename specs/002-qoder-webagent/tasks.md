# Tasks: Qoder Agent with WebAgent Page Tools

## Phase 1: OpenTiny Page Bridge

- [x] T001 Replace browser-side AgentModelProvider with an OpenTiny page bridge in `packages/plugin-opentiny-adapter/src/page-bridge.ts`
- [x] T002 Update OpenTiny adapter tests for WebMCP initialization, WebMcpClient connection, tool registration, and teardown in `packages/plugin-opentiny-adapter/tests/opentiny-page-bridge.test.ts`

## Phase 2: Qoder BFF Transport

- [x] T003 Create `@web-agent/plugin-qoder-adapter` with session bind, message, event stream, and cancel support in `packages/plugin-qoder-adapter/`
- [x] T004 Implement normalized SSE parsing and mapping in `packages/plugin-qoder-adapter/src/sse.ts`
- [x] T005 Add Qoder transport tests for bind, streaming, failure, cancellation, and cleanup in `packages/plugin-qoder-adapter/tests/qoder-transport.test.ts`

## Phase 3: Plugin Composition

- [x] T006 Replace `openTiny` model configuration with Qoder transport composition in `packages/plugin/src/index.tsx`
- [x] T007 Remove client LLM environment variables and add BFF/WebAgent configuration in `apps/playground/src/main.ts` and `.env.example`
- [x] T008 Keep Fixture only as an explicit test/playground option

## Phase 4: Documentation and Validation

- [x] T009 Document Qoder + WebAgent architecture and BFF responsibilities in `docs/qoder-webagent.md`
- [x] T010 Run `pnpm check` and UMD smoke validation, then update `docs/validation.md`
