# Capability Manifest Contract

## Bootstrap

`GET {manifestEndpoint}?tenantId={tenantId}&appId={appId}`

The response is a JSON `CapabilityManifest` matching `data-model.md`.

## Integrity and Activation

- Manifest versions are immutable.
- Cache keys include tenant, application, and plugin contract version.
- A checksum failure rejects the candidate manifest.
- A session snapshots the active manifest and does not observe later changes.
- Invalid or unavailable remote configuration falls back only to a valid
  unexpired tenant cache.

## Remote MCP Policy

- Transport is `sse` or `streamableHttp`.
- An empty `toolAllowlist` exposes no tools.
- Remote JavaScript, remote DOM scripts, and arbitrary executable payloads are
  rejected.
- Each enabled MCP server and tool remains tenant-scoped.
