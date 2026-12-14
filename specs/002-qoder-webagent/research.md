# Phase 0 Research

## Qoder Integration Boundary

**Decision**: Keep Qoder PAT/SAT and ManagedClient usage in the BFF. The browser
adapter consumes a normalized BFF session protocol.

**Rationale**: Qoder documentation requires trusted server-side credentials and
explicitly recommends a business service between frontend applications and QCA.

**Alternative rejected**: Direct browser calls to `api.qoder.com`. This exposes
credentials and creates endpoint/CORS coupling.

## Page Tool Exposure

**Decision**: Configure Qoder MCP Toolset with a WebAgent Streamable HTTP URL
containing the active `sessionId`.

**Rationale**: Qoder supports remote MCP servers, while WebAgent maps each URL to
a specific browser page. OpenTiny `builtin` mode exposes `document.modelContext`
through that page session.

**Alternative rejected**: Browser custom tools. They can execute local code but
do not preserve the stated WebAgent routing architecture.

## Event Protocol

**Decision**: BFF normalizes Qoder SSE into the plugin's existing
`AgentTransportEvent` messages.

**Rationale**: Qoder has many internal event types and may evolve. A small stable
adapter contract isolates the plugin UI from provider-specific event schemas.

**Alternative rejected**: Parse all Qoder events in the UMD bundle. This increases
bundle size and couples browser code to Qoder internal event changes.
