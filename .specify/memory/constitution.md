<!--
Sync Impact Report
Version change: template -> 1.0.0
Modified principles: all placeholders replaced with project-specific principles
Added sections: Platform Constraints; Development Workflow
Removed sections: none
Follow-up TODOs: none
-->

# Web Agent Plugin Constitution

## Core Principles

### I. Framework-Neutral Host Contract

The plugin MUST run without requiring a host application to use React, Vue,
Angular, or a specific state-management library. Public integration MUST happen
through versioned JavaScript contracts, DOM-safe mounting, and explicit host
adapters. UI styles and runtime dependencies MUST remain isolated from the host.

Rationale: third-party hosts have unknown runtime versions and global state.
Framework neutrality is a product requirement, not an optional compatibility
mode.

### II. Ports, Capabilities, and Explicit Ownership

Agent transport, remote capability loading, local tools, UI adapters, storage,
and telemetry MUST be separate modules with typed ports. Remote services own
tenant configuration, MCP endpoints, skills, and execution policy. The host owns
UI targets and write behavior. The plugin MUST NOT use selectors supplied by an
Agent or write arbitrary DOM content.

Rationale: clear ownership makes the plugin extensible, testable, and safe to
embed in unrelated applications.

### III. Secure-by-Default Capability Execution

Credentials MUST remain in memory and MUST NOT be logged or persisted by the
plugin. Short-lived tokens are preferred over long-lived API keys. Tenant data,
remote assets, caches, and sessions MUST be isolated. Every downloaded
capability MUST be validated against a versioned manifest, and every local or
remote tool invocation MUST be bounded by an allowlist, timeout, and validated
input/output schema.

Rationale: a browser plugin executes with the user's authenticated privileges.
Convenience MUST NOT bypass least privilege or tenant isolation.

### IV. Contract-First and Versioned Evolution

Public host APIs, local tool contracts, UI target contracts, capability
manifests, and agent events MUST have runtime schemas and documented versioning.
Breaking public API changes require a major version. Remote capability updates
MUST be immutable, cacheable, and atomically activated per session.

Rationale: hosts upgrade independently from the plugin and from tenant-managed
capabilities. Unversioned contracts would create silent breakage.

### V. Verifiable Delivery and Observable Failure

Every module MUST have type checks and automated tests for its public contract.
Integration tests MUST cover host mounting, local tool discovery, remote
manifest loading, Agent routing, UI patch application, failure recovery, and
teardown. Tool and UI operations MUST emit structured, redacted events for
diagnostics. A feature is incomplete until its documented acceptance scenarios
and quality gates pass.

Rationale: distributed browser, Agent, and MCP failures are otherwise difficult
to reproduce and diagnose.

## Platform Constraints

- The distributable MUST include a bundled UMD build and an ESM build.
- The floating conversation UI MUST use React bundled inside the plugin.
- Host CSS and plugin CSS MUST be isolated; Shadow DOM is the default isolation
  mechanism for modern browsers.
- Supported hosts include Vue, React, Angular, and plain JavaScript. Internet
  Explorer is out of scope.
- Remote MCP transports are Streamable HTTP and SSE. Remote JavaScript execution
  is not permitted.
- Skills and capability manifests are loaded remotely by tenant and MUST support
  online updates, integrity checks, caching, and rollback.
- The monorepo uses pnpm, TypeScript, React, Tailwind CSS, and optional NestJS
  control-plane services.
- One plugin instance is allowed per page unless a future specification
  explicitly changes this constraint.

## Development Workflow

- Specifications, plans, contracts, and tasks MUST precede feature
  implementation.
- Public contracts MUST be defined in the contracts package before consumers are
  implemented.
- Pull requests MUST run formatting, linting, type checking, tests, and builds.
- Git commits, tags, and pushes are user-controlled unless explicitly requested.
- Complexity requires a documented simpler alternative and a reason it cannot
  satisfy the requirement.
- Security-sensitive changes MUST document credential handling, tenant
  boundaries, and the trust boundary for remote content.

## Governance

This constitution supersedes conflicting implementation guidance. Amendments
require a reviewed specification change, an explicit version increment, and a
migration note for public contracts. Compliance is reviewed in each feature
plan and again before release. Version changes use semantic versioning: major for
incompatible governance changes, minor for new principles or material expansion,
and patch for non-semantic clarification.

**Version**: 1.0.0 | **Ratified**: 2026-12-14 | **Last Amended**: 2026-12-14
