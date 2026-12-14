# BFF Contract

All browser requests use a user or short-lived plugin token. The BFF owns Qoder
PAT/SAT.

## Bind Session

`POST /sessions`

```json
{
  "tenantId": "tenant-a",
  "appId": "editor",
  "pageSessionId": "page-session-id",
  "metadata": {}
}
```

Response:

```json
{
  "sessionId": "qoder-session-id"
}
```

The BFF creates or updates a Qoder Session with an MCP server:

```json
{
  "name": "web_agent",
  "type": "url",
  "url": "https://web-agent.example.com/api/v1/webmcp/mcp?sessionId=PAGE_SESSION"
}
```

## Send Message

`POST /sessions/{sessionId}/messages`

```json
{ "text": "把正文改成西湖旅行指南" }
```

## Stream Events

`GET /sessions/{sessionId}/events`

SSE `data` payload:

```json
{
  "type": "assistant.delta",
  "runId": "run-1",
  "text": "正在生成"
}
```

## Cancel

`POST /sessions/{sessionId}/cancel`
