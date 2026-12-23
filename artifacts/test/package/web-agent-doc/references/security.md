# Security Model

## Trust Boundaries

The host page is trusted only for targets it explicitly registers. Remote
manifests and skill content are trusted only after tenant, application, schema,
expiry, and optional checksum validation. Agent output is untrusted input.

## UI Writes

- The Agent cannot provide a CSS selector, HTML fragment, script, or DOM method.
- Writes require a registered adapter and a writable registered target.
- Adapters receive a typed semantic patch.
- Patch values are JSON-only and limited by `maxPatchBytes`.
- Host adapters own all state mutation and rendering.
- Unknown, read-only, malformed, and oversized writes are rejected.

## Credentials

- `apiKey` is held only in memory for controlled integrations.
- Production integrations should use a short-lived `tokenProvider`.
- Credentials are excluded from runtime snapshots and event payloads.
- The event bus recursively redacts token-like keys.
- The Cloud Agent bearer token exists only in the NestJS BFF and is never sent to
  the browser.
- Cloud Agent vault IDs are referenced by `CLOUD_AGENT_VAULT_IDS`.

## Tenant Isolation

- Cache keys include contract version, tenant, and application.
- A remote manifest cannot claim a different tenant or application.
- Skill and remote MCP exposure follows the enabled manifest.
- An empty MCP tool allowlist exposes no tools.

## Remote Content

- Remote JavaScript is disallowed.
- Remote MCP transports are limited to SSE and Streamable HTTP.
- Skill Markdown is an instruction asset, not executable code.
- The UI must render untrusted text as text, not unsanitized HTML.
- Asset URLs should be tenant-scoped and short-lived in production.

## Residual Risks

- A compromised trusted host can still misuse its adapters.
- A malicious trusted manifest can expose dangerous tools unless the control
  plane enforces review and least privilege.
- Prompt injection remains possible in user or document content. The plugin
  limits capability execution but cannot guarantee semantic correctness.
