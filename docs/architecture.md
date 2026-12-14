# Architecture

## Runtime Layers

```text
Host application
  ├── UI adapters and target catalog
  ├── plugin BFF token
  └── lifecycle and events
          │
@web-agent/plugin
  ├── Shadow DOM React widget
  ├── runtime and local tool registry
  └── UI patch router
          │
@web-agent/plugin-cloud-agent-adapter
  ├── Cloud Agent BFF Session bridge
  ├── normalized SSE consumption
  └── OpenTiny PageBridge
          │
Cloud Agent BFF (NestJS)
  ├── Cloud Agent bearer token
  ├── REST and SSE client
  ├── Agent + Environment + Session
  └── Cloud-Agent-to-plugin SSE normalization
          │
Self-developed Cloud Agent
  ├── model and Agent Loop
  ├── Skills and MCP Toolset
  └── MCP tool decisions
          │
Self-hosted WebAgent in NestJS BFF
  ├── page session routing
  ├── Streamable HTTP MCP proxy
  ├── SSE proxy
  └── tools/list and tools/call forwarding
          │
OpenTiny WebMCP
  ├── initializeBuiltinWebMCP()
  ├── WebMcpClient
  └── document.modelContext
```

## Responsibilities

Cloud Agent owns model interaction, reasoning, Agent Loop, and tool selection. It does
not receive browser credentials from the plugin.

The BFF owns the Cloud Agent token, direct REST client, Session creation,
WebAgent MCP configuration, and Cloud Agent SSE normalization.

The NestJS BFF owns the WebAgent MCP endpoint. It uses `@opentiny/agent`
`useProxyHandles()` locally and routes MCP tools by page session ID. No external
WebAgent service is contacted.

OpenTiny owns browser WebMCP initialization, WebMcpClient connectivity, local
tool registration, and page-side execution.

The self-developed plugin owns React UI, UI adapters, validated patch routing,
tenant capability manifests, and browser lifecycle.

## Session Startup

```text
1. Plugin registers ui.list_targets and ui.apply_patch locally.
2. OpenTinyPageBridge connects WebMcpClient to WebAgent.
3. WebAgent returns pageSessionId.
4. Plugin calls BFF POST /sessions/{pageSessionId}/prepare.
5. BFF creates a page-specific Cloud Agent and Session.
6. The Cloud Agent receives mcp_servers:
   web_agent = WebAgent URL + ?sessionId={pageSessionId}
7. The Cloud Agent receives an MCP Toolset for that server.
```

## Chat Flow

```text
User message
  → plugin POST BFF /chat/stream
  → BFF sends user.message to the Cloud Agent
  → Cloud Agent decides to call ui.list_targets/ui.apply_patch
  → Cloud Agent calls WebAgent through MCP
  → WebAgent forwards to OpenTiny WebMCP
  → local tool executes Host UI Adapter
  → MCP result returns to the Cloud Agent
  → BFF normalizes Cloud Agent SSE
  → plugin renders deltas and completion
```

## Credentials

- Cloud Agent bearer token: BFF only.
- Plugin BFF token: browser to BFF only.
- WebAgent token: OpenTinyPageBridge to WebAgent only; short-lived.
- Model credentials: never present in the browser.
