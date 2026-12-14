# Tasks: Web Agent Plugin Foundation

**Input**: Design documents from `/specs/001-plugin-foundation/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

## Phase 1: Setup

**Purpose**: Create the monorepo and quality tooling.

- [x] T001 Create the pnpm/Turbo workspace structure and root scripts in `package.json`, `pnpm-workspace.yaml`, and `turbo.json`
- [x] T002 [P] Configure strict TypeScript, ESLint, Prettier, Vitest, and path aliases in `tsconfig.json`, `eslint.config.js`, `prettier.config.js`, and `vitest.config.ts`
- [x] T003 [P] Add foundational ignore rules and project environment declarations in `.gitignore`, `.npmrc`, and `.env.example`

---

## Phase 2: Foundational Contracts and State

**Purpose**: Establish blocking contracts and runtime infrastructure.

- [x] T004 Create the contracts package skeleton and exports in `packages/plugin-contracts/package.json` and `packages/plugin-contracts/src/index.ts`
- [x] T005 Implement runtime schemas and types for all entities, including `PluginConfig.tenantId`, `PluginConfig.appId`, `AuthConfig.apiKey`, `AuthConfig.tokenProvider`, `PluginLimits.maxPatchBytes`, `CapabilityManifest.version`, `RemoteMcpServer.toolAllowlist`, `LocalToolDefinition.name`, `UiTarget.id`, and `UiPatch.value` per `data-model.md` in `packages/plugin-contracts/src/`
- [x] T006 [P] Add contract tests for valid, malformed, oversized, and cross-tenant data in `packages/plugin-contracts/tests/contracts.test.ts`
- [x] T007 Implement the typed event bus and redaction helper in `packages/plugin-core/src/events/`
- [x] T008 Implement agent message/session state and transport ports in `packages/plugin-core/src/agent/`
- [x] T009 Implement the deterministic fixture Agent transport in `packages/plugin-core/src/agent/fixture-transport.ts`

**Checkpoint**: Shared contracts, event delivery, and transport port are ready.

---

## Phase 3: User Story 1 - Apply Agent Results to Host UI (Priority: P1) MVP

**Goal**: Register host UI adapters and apply validated Agent patches through
local tools.

**Independent Test**: Register one adapter, invoke `ui.list_targets`, apply a
valid patch, and verify invalid targets are rejected without mutation.

### Tests for User Story 1

- [x] T010 [P] [US1] Add adapter registry and patch-validation tests in `packages/plugin-host-bridge/tests/host-bridge.test.ts`
- [x] T011 [P] [US1] Add local-tool discovery and execution tests in `packages/plugin-core/tests/local-tools.test.ts`
- [x] T012 [P] [US1] Add runtime UI patch integration tests in `packages/plugin/tests/runtime-ui.test.ts`

### Implementation for User Story 1

- [x] T013 [P] [US1] Implement adapter registration, deterministic ordering, and cleanup in `packages/plugin-host-bridge/src/adapter-registry.ts`
- [x] T014 [P] [US1] Implement target listing, patch size/type/ownership validation, and sequential patch application in `packages/plugin-host-bridge/src/patch-engine.ts`
- [x] T015 [US1] Implement built-in `ui.list_targets` and `ui.apply_patch` local tools in `packages/plugin-core/src/local-tools/ui-tools.ts`
- [x] T016 [US1] Implement runtime message flow, tool execution, patch queue, cancellation, and teardown in `packages/plugin-core/src/runtime/plugin-runtime.ts`
- [x] T017 [US1] Implement the React floating launcher, conversation panel, message stream, status, and input in `packages/plugin-ui-react/src/`
- [x] T018 [US1] Compose the public instance API and Shadow DOM React mount lifecycle in `packages/plugin/src/index.ts`

**Checkpoint**: A host can apply Agent output to a registered UI target.

---

## Phase 4: User Story 2 - Load Tenant Capabilities Remotely (Priority: P2)

**Goal**: Fetch, validate, cache, and snapshot tenant manifests, skills, and
remote MCP metadata.

**Independent Test**: Load tenant A and B manifests, verify isolation, checksum
failure rejection, cache fallback, and immutable session snapshots.

### Tests for User Story 2

- [x] T019 [P] [US2] Add manifest, cache, and skill-loading tests in `packages/plugin-remote-runtime/tests/remote-runtime.test.ts`

### Implementation for User Story 2

- [x] T020 [US2] Implement tenant-scoped manifest fetching and validation in `packages/plugin-remote-runtime/src/manifest-loader.ts`
- [x] T021 [P] [US2] Implement storage abstraction, expiry, integrity checks, and fallback in `packages/plugin-remote-runtime/src/cache.ts`
- [x] T022 [P] [US2] Implement enabled skill and remote MCP policy resolution in `packages/plugin-remote-runtime/src/capability-resolver.ts`
- [x] T023 [US2] Integrate capability snapshots and degraded-mode events into `packages/plugin-core/src/runtime/plugin-runtime.ts`
- [x] T024 [US2] Add a valid tenant manifest fixture in `apps/playground/public/manifests/default.json`

**Checkpoint**: Tenant capabilities update without rebuilding the host bundle.

---

## Phase 5: User Story 3 - Embed in Any Modern Host Framework (Priority: P3)

**Goal**: Ship a self-contained UMD/ESM widget that does not conflict with host
frameworks or styles.

**Independent Test**: Load the built UMD bundle in plain JavaScript, mount it,
interact, then destroy it without globals, listeners, or visible UI remaining.

### Tests for User Story 3

- [x] T025 [P] [US3] Add single-instance, Shadow DOM, style-isolation, and destroy tests in `packages/plugin/tests/lifecycle.test.ts`

### Implementation for User Story 3

- [x] T026 [US3] Configure bundled UMD and ESM outputs with Tailwind CSS in `packages/plugin/vite.config.ts` and `packages/plugin/package.json`
- [x] T027 [US3] Create the plain-JavaScript playground with article title, body, and cover adapters in `apps/playground/`
- [x] T028 [US3] Add Vue, React, Angular, and plain-JavaScript integration guidance in `docs/integration-frameworks.md`

**Checkpoint**: The same distributable mounts without a host framework dependency.

---

## Phase 6: Polish and Cross-Cutting Concerns

**Purpose**: Complete docs, security, operations, and full validation.

- [x] T029 [P] Write architecture, security, and module ownership documentation in `docs/architecture.md` and `docs/security.md`
- [x] T030 [P] Write production integration guidance and API examples in `README.md` and `docs/integration.md`
- [x] T031 [P] Add local tool/skill extension templates in `examples/local-tool/` and `examples/skill/`
- [x] T032 Run `pnpm check`, `pnpm build`, and the quickstart validation, then record results in `docs/validation.md`

---

## Dependencies & Execution Order

- Phase 1 must complete before all code.
- Phase 2 contracts and transport ports block every feature story.
- US1 can proceed after Phase 2 and constitutes the MVP.
- US2 depends on Phase 2 contracts and integrates with the US1 runtime.
- US3 depends on US1 UI/runtime composition.
- Phase 6 depends on all selected user stories.

## Implementation Strategy

Deliver US1 first as a working host-to-Agent-to-UI loop using the fixture
transport. Add remote tenant capability loading next. Finish with UMD packaging,
framework integration documentation, and cross-cutting security validation.

## Phase 7: Convergence

- [x] T033 Implement the production Agent transport and protocol event mapping against the organization's Web Agent service per FR-004 (partial)
- [ ] T034 Implement authenticated remote MCP connection and tool routing through the Web Agent session per FR-009 and FR-010 (partial)
- [ ] T035 Add runnable Vue, React, and Angular browser host fixtures and execute interaction coverage per SC-002 (missing)
- [ ] T036 Validate live tenant manifest publication, cache fallback, and session snapshot activation against the production control plane per FR-012 and FR-013 (partial)
