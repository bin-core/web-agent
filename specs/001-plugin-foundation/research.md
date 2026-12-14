# Phase 0 Research

## Distribution and Framework Isolation

- **Decision**: Bundle React and the complete widget into both UMD and ESM
  outputs; mount into a host-created element whose content lives in a Shadow
  Root.
- **Rationale**: Hosts may use incompatible React versions, use another
  framework, or have global CSS. Shadow DOM blocks style leakage while a bundled
  runtime removes peer-dependency requirements.
- **Alternatives considered**: External React peer dependency; iframe-only
  widget. External React violates framework neutrality. An iframe adds
  cross-frame state and adapter complexity and remains a fallback for strict CSP
  deployments.

## Local UI Tool Bridge

- **Decision**: Register `ui.list_targets` and `ui.apply_patch` as local tools
  with validated contracts. The Agent selects an adapter target but never
  supplies CSS selectors or DOM operations.
- **Rationale**: The host knows its editors and state stores; the Agent knows the
  user intent. This split preserves dynamic behavior without brittle or unsafe
  DOM automation.
- **Alternatives considered**: Agent-provided CSS selectors; direct page-agent
  automation. Selectors are unsafe and fragile. Generic DOM automation is
  retained as a future fallback, not the primary integration path.

## UI Patch Contract

- **Decision**: Use semantic operations `replace`, `append`, `insert`, and
  `patch`, each associated with a registered adapter and target.
- **Rationale**: A small operation set covers form, rich-text, image, table, and
  structured-data adapters while keeping validation deterministic.
- **Alternatives considered**: Arbitrary JSON Patch, HTML fragments, or method
  names supplied by the Agent. These either expose implementation details or
  require dangerous host-side reflection.

## Agent Transport

- **Decision**: Use `@opentiny/next-sdk` core through a dedicated
  `OpenTinyAgentTransport` adapter. It owns WebMCP initialization, local tool
  registration, `AgentModelProvider`, and MCP client lifecycle.
- **Rationale**: The product requirement is to base the implementation on
  OpenTiny technology rather than reimplement its Agent/MCP behavior.
- **Alternatives considered**: A fully custom Agent runtime. It duplicates the
  core technology and was rejected. A deterministic fixture transport remains
  available for tests and the isolated Playground only.

## Remote Capability Loading

- **Decision**: Load immutable, tenant-scoped manifests and skill bundles,
  validate them with Zod, cache by tenant/app/version, and activate a snapshot at
  session creation.
- **Rationale**: Online updates remain independent from the host bundle and an
  in-progress conversation keeps a consistent tool set.
- **Alternatives considered**: Mutable configuration fetched per request. It can
  change tools midway through a run and allows inconsistent tenant state.

## Credentials

- **Decision**: Accept either an in-memory API key for controlled deployments or
  an asynchronous token provider for production. Never persist credentials.
- **Rationale**: The host requirement includes API-key registration while secure
  deployment usually requires short-lived credentials.
- **Alternatives considered**: LocalStorage persistence. It exposes credentials
  to any same-origin script and violates the constitution.

## Build Tooling

- **Decision**: Use pnpm workspaces, Turbo, TypeScript project builds, Vite
  library mode, Vitest, and jsdom.
- **Rationale**: This matches the requested stack, supports deterministic UMD
  composition, and keeps tests browser-like without a full E2E dependency in the
  first increment.
- **Alternatives considered**: Webpack UMD build. Vite provides the required
  library outputs with less custom configuration for React and CSS.
