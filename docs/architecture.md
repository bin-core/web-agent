# Architecture

## Runtime Layers

```text
Host application
  ├── optional semantic UI adapters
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
  ├── page_session_id metadata
  └── Cloud-Agent-to-plugin SSE normalization
          │
Self-developed Cloud Agent
  ├── model and Agent Loop
  ├── Skills and MCP Toolset
  ├── Session-scoped MCP URL binding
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
  ├── registerPageAgentTool() in generic/hybrid mode
  ├── WebMcpClient
  └── document.modelContext
```

## Responsibilities

Cloud Agent owns model interaction, reasoning, Agent Loop, and tool selection. It does
not receive browser credentials from the plugin.

The BFF owns the Cloud Agent token, direct REST client, Session creation,
`page_session_id` metadata, Session-level MCP configuration update, and Cloud
Agent SSE normalization. The BFF does not clone Agents.

Cloud Agent owns a generic Session update API. For WebAgent, the BFF reads the
base Agent configuration, builds complete session-specific `mcp_servers` and
`tools` arrays, and updates the current Session with a concrete
`?sessionId={pageSessionId}` WebAgent URL.

The NestJS BFF owns the WebAgent MCP endpoint. It uses `@opentiny/agent`
`useProxyHandles()` locally and routes MCP tools by page session ID. No external
WebAgent service is contacted.

OpenTiny owns browser WebMCP initialization, WebMcpClient connectivity, local
tool registration, and page-side execution.

The self-developed plugin owns React UI, page interaction mode, optional UI
adapters, validated patch routing, tenant capability manifests, and browser
lifecycle.

## Session Startup

```text
1. Plugin selects pageToolsMode. All modes register editor-independent
   `rich_text.list_editors`, `rich_text.select_text`, and `rich_text.format`.
   Hybrid registers OpenTiny `page-agent-tool` plus `ui.list_targets` and
   `ui.apply_patch`. Generic registers `page-agent-tool` plus the rich-text
   tools. Adapter registers the UI tools plus the rich-text tools.
2. OpenTinyPageBridge connects WebMcpClient to WebAgent.
3. WebAgent returns pageSessionId.
4. Plugin calls BFF POST /sessions/{pageSessionId}/prepare without routing
   parameters in the body.
5. BFF creates one Cloud Session from CLOUD_AGENT_AGENT_ID and writes
   metadata.page_session_id = pageSessionId.
6. BFF builds the complete Session mcp_servers/tools arrays, preserving other
   Agent capabilities and setting web_agent = WebAgent URL +
   ?sessionId={pageSessionId}.
7. BFF calls POST /api/v1/cloud/sessions/{cloudSessionId} with
   agent.mcp_servers and agent.tools. Cloud Agent stores the update in the
   current Session snapshot.
```

## Chat Flow

```text
User message
  → plugin POST BFF /chat/stream
  → BFF sends user.message to the Cloud Agent
  → Cloud Agent calls page-agent-tool, rich_text.*, or ui.list_targets/ui.apply_patch
  → Cloud Agent calls WebAgent through MCP
  → WebAgent forwards to OpenTiny WebMCP
  → generic tool operates DOM, rich_text.* selects a DOM Range and formats text,
    or semantic tools execute a Host UI Adapter with optional target feedback
  → MCP result returns to the Cloud Agent
  → BFF normalizes Cloud Agent SSE
  → plugin renders deltas and completion
```

## Credentials

- Cloud Agent bearer token: BFF only.
- Plugin BFF token: browser to BFF only.
- WebAgent token: OpenTinyPageBridge to WebAgent only; short-lived.
- Model credentials: never present in the browser.
