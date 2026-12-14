# Feature Specification: Web Agent Plugin Foundation

**Feature Branch**: `001-plugin-foundation`

**Created**: 2026-12-14

**Status**: Draft

**Input**: Build a framework-neutral Web Agent plugin with an embeddable
conversation surface, host-managed credentials and UI adapters, local and
remote tools, tenant-scoped skills, and dynamic application of Agent results to
registered UI targets.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Apply Agent Results to Host UI (Priority: P1)

A host application embeds the plugin, registers one or more writable UI targets,
and lets a user ask the Agent to generate or transform content. The Agent uses
the registered local tools to discover an allowed target and applies the result
to that target.

**Why this priority**: The product has no value unless generated output can be
applied to the host application's UI without relying on fragile selectors or
manual copy and paste.

**Independent Test**: Load the plugin in a host fixture with title, body, and
image targets. Send a request that selects one target, invoke the local
discovery and apply tools, and verify that only the registered target changes.

**Acceptance Scenarios**:

1. **Given** a host registers a writable text target, **When** the Agent invokes
   the local apply tool with a valid patch, **Then** the target receives the
   value and the host receives a success event.
2. **Given** a host registers no UI adapters, **When** the user sends a request,
   **Then** the plugin preserves the result in the conversation without
   attempting a DOM write.
3. **Given** the Agent supplies an unknown target or malformed value, **When**
   the patch is applied, **Then** the plugin rejects the operation and the host
   UI remains unchanged.
4. **Given** the host destroys the plugin, **When** any pending Agent event
   arrives, **Then** the plugin performs no further UI writes.

---

### User Story 2 - Load Tenant Capabilities Remotely (Priority: P2)

An administrator configures a tenant with skills, remote MCP servers, and tool
policy. A host user opens the plugin and receives the tenant's current
capability set, while later updates become available without rebuilding the
host application.

**Why this priority**: The same distributable must serve multiple customers with
different Agent capabilities and centrally managed updates.

**Independent Test**: Bootstrap two tenant manifests with different skills and
MCP allowlists. Verify each session exposes only its tenant's capabilities and
that a new immutable manifest version is used by a new session.

**Acceptance Scenarios**:

1. **Given** a valid tenant manifest, **When** the plugin starts a session,
   **Then** it exposes only the enabled skills and MCP tools allowed by that
   manifest.
2. **Given** a cached capability bundle and unavailable remote configuration,
   **When** the plugin starts, **Then** it uses a valid unexpired cache and
   reports degraded mode.
3. **Given** a manifest with an invalid checksum, **When** capability loading
   completes, **Then** the plugin rejects that version and does not expose its
   tools.
4. **Given** a newer valid manifest, **When** a new session begins, **Then** the
   new session uses the new capabilities without changing an in-progress
   session.

---

### User Story 3 - Embed in Any Modern Host Framework (Priority: P3)

A Vue, React, Angular, or plain JavaScript host adds the plugin without
depending on the plugin's rendering framework or importing its dependencies.
The plugin displays a single floating conversation surface and does not leak
styles or globals into the host.

**Why this priority**: Third-party adoption depends on predictable integration
across heterogeneous applications.

**Independent Test**: Load the same distribution in four host fixtures, open and
close the widget, register an adapter, and complete a value-returning prompt
without React/Vue/Angular version conflicts or host style changes.

**Acceptance Scenarios**:

1. **Given** a non-React host, **When** the plugin mounts, **Then** the floating
   widget works without exposing React as a host requirement.
2. **Given** a host with global CSS, **When** the widget renders, **Then** host
   styles do not alter plugin UI and plugin styles do not alter host UI.
3. **Given** repeated initialization attempts on one page, **When** a second
   initialization occurs, **Then** only one active Agent instance remains.
4. **Given** the host destroys the instance, **When** the page continues,
   **Then** the widget, listeners, timers, and network connections are removed.

---

### Edge Cases

- The remote Agent service is unavailable during mount or mid-conversation.
- A tenant credential expires while a tool call is in progress.
- A UI adapter unregisters while its patch is being applied.
- Two patches target the same UI location in one run.
- A remote MCP server returns an oversized, malformed, or untrusted result.
- A skill file or manifest changes between bootstrap and session creation.
- The host route changes after UI targets are discovered.
- Browser storage is unavailable or full.
- A session is destroyed while Agent streaming is active.
- A host attempts to register duplicate tool names or adapter target IDs.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The product MUST provide a floating conversation surface with
  open, close, streaming response, cancellation, error, and retry states.
- **FR-002**: Hosts MUST be able to initialize one plugin instance and destroy it
  without leaving active listeners, timers, sockets, or visible UI.
- **FR-003**: Hosts MUST be able to supply authentication through an API key or
  an asynchronous short-lived credential provider.
- **FR-004**: The plugin MUST connect conversations to the organization's remote
  Web Agent service and route user messages, Agent events, and cancellation.
- **FR-005**: Hosts MUST be able to register UI adapters that expose allowed
  writable targets and apply structured patches.
- **FR-006**: The plugin MUST expose local tools that let the Agent list allowed
  UI targets and request a validated UI patch.
- **FR-007**: The plugin MUST reject UI writes for unknown adapters, unknown
  targets, unsupported value types, oversized values, or read-only targets.
- **FR-008**: Agent or tool output MUST never provide a CSS selector, executable
  code, raw HTML, or arbitrary DOM mutation instruction.
- **FR-009**: The plugin MUST discover remote MCP servers and tools only from an
  authorized tenant capability manifest.
- **FR-010**: The plugin MUST support Streamable HTTP and SSE remote MCP
  transports.
- **FR-011**: The plugin MUST load tenant-scoped skills and reference material
  remotely and expose only skills enabled by the manifest.
- **FR-012**: Remote capability updates MUST use immutable versions and become
  active only for a new session.
- **FR-013**: Cached capabilities MUST be tenant-isolated, versioned, integrity
  checked, and safely replaceable.
- **FR-014**: The plugin MUST expose typed events for lifecycle, messages, tool
  state, UI patch outcomes, degraded mode, and errors.
- **FR-015**: Credentials MUST never be written to plugin storage or logs.
- **FR-016**: The widget MUST be self-contained for Vue, React, Angular, and
  plain JavaScript hosts and MUST isolate its own styles and runtime.
- **FR-017**: The plugin MUST enforce a single active instance per page and
  provide deterministic behavior for duplicate initialization.
- **FR-018**: Tool calls and UI patch requests MUST have configurable timeouts
  and cancellation.
- **FR-019**: The plugin MUST sanitize rendered markdown and untrusted text.
- **FR-020**: The product MUST provide a local demonstration host and automated
  contract tests without requiring a production Web Agent service.

### Key Entities

- **Plugin Configuration**: Tenant, application, locale, theme, credentials,
  Web Agent endpoint, and feature limits.
- **Agent Session**: One active conversation channel with lifecycle, capability
  snapshot, cancellation, and reconnect state.
- **Capability Manifest**: Immutable tenant configuration containing remote MCP
  servers, skills, tool policy, limits, and integrity metadata.
- **Remote MCP Server**: Enabled remote tool provider with transport, endpoint,
  authentication, and allowed tool names.
- **Skill Bundle**: Tenant-scoped instruction entry and optional reference files.
- **Local Tool**: Browser-owned capability exposed to the Agent, including input
  contract, timeout, policy, and execution result.
- **UI Adapter**: Host-owned integration that lists targets and applies approved
  patches.
- **UI Target**: Writable host destination with a stable identifier, semantic
  description, supported value kinds, and access mode.
- **UI Patch**: Validated request to replace, append, insert, or patch one UI
  target.
- **Plugin Event**: Structured lifecycle or execution record delivered to the
  host.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A new host developer can mount the conversation surface and
  complete a local-tool UI patch in under 15 minutes using the quickstart.
- **SC-002**: The same plugin build passes mounting and interaction tests in four
  modern host fixtures: Vue, React, Angular, and plain JavaScript.
- **SC-003**: 100% of unauthorized, unknown, malformed, or oversized UI patches
  in the acceptance suite leave host UI unchanged.
- **SC-004**: A tenant manifest update is reflected in the next session within 30
  seconds when the configuration service is available.
- **SC-005**: With a valid cached manifest, a returning user can open the plugin
  in under 3 seconds when the configuration service is unavailable.
- **SC-006**: 95% of plugin-created resources are released within 1 second of
  destroy in automated browser tests.
- **SC-007**: No credential value appears in emitted events, local storage, or
  captured test logs.

## Assumptions

- The organization operates a remote Web Agent service that supports local tool
  registration and MCP tool routing.
- A tenant configuration service can publish immutable manifests and
  tenant-scoped skill assets.
- Supported browsers are current evergreen Chrome, Edge, Firefox, and Safari;
  Internet Explorer is out of scope.
- User confirmation before UI writes and undo are not required for the first
  foundation release.
- One Agent instance exists per browser page.
- A production control-plane service can follow after the client-side contract
  is stable; the first implementation uses contract-compatible local fixtures.
