# 自研 Cloud Agent + WebAgent

## Fixed Responsibilities

- Self-developed Cloud Agent: model inference, Agent Loop, Skills, tool
  selection.
- WebAgent: remote MCP proxy for the active browser page.
- OpenTiny WebMCP: local page tool registration and execution.
- Plugin: React UI, UI Adapter, tenant configuration, and BFF transport.
- BFF: Cloud Agent token, Agent/Session, MCP Toolset, and SSE normalization.

## Cloud Agent Session Configuration

The BFF first reads a configured base Agent when `CLOUD_AGENT_AGENT_ID` is set.
It then creates a page-specific Agent containing:

```json
{
  "mcp_servers": [
    {
      "name": "web_agent",
      "type": "url",
      "url": "https://web-agent.example.com/api/v1/webmcp/mcp?sessionId=PAGE_SESSION"
    }
  ],
  "tools": [
    {
      "type": "mcp_toolset",
      "mcp_server_name": "web_agent",
      "default_config": {
        "enabled": true,
        "permission_policy": { "type": "always_allow" }
      }
    }
  ]
}
```

The BFF then creates a Session using this page-specific Agent and archives both
resources when the plugin shuts down.

## Stream Timing

The BFF opens the Session SSE stream before sending `user.message`, so page-tool
calls and Agent output cannot be missed. The turn ends on
`session.status_idle`; `requires_action` is automatically resolved when
`CLOUD_AGENT_AUTO_APPROVE=true`.
