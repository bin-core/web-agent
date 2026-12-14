# Tasks: Self-Developed Cloud Agent Core

- [x] T001 Replace Qoder configuration with self-developed Cloud Agent configuration in `apps/agent-server/src/server-config.ts`
- [x] T002 Replace ManagedClient with a native REST client in `apps/agent-server/src/cloud-agent-client.ts`
- [x] T003 Replace Qoder Agent/Session logic with page-specific Agent and Session creation in `apps/agent-server/src/agent.service.ts`
- [x] T004 Implement Cloud Agent SSE parsing and event mapping in `apps/agent-server/src/cloud-agent-sse.ts`
- [x] T005 Update BFF tests or add contract tests for Agent creation, Session binding, and SSE mapping
- [x] T006 Update root environment files and docs to use `CLOUD_AGENT_*`
- [x] T007 Run `pnpm check`, server endpoint smoke tests, and UMD smoke validation
