# Browser Transport Contract

```ts
type QoderTransportOptions = {
  bffBaseUrl: string
  webAgentEndpoint: string
  webAgentToken?: string
}
```

Startup:

1. Initialize OpenTiny WebMCP.
2. Register local tools.
3. Connect `WebMcpClient` to WebAgent with `agent: true` and `builtin: true`.
4. Read `pageSessionId`.
5. Call BFF `POST /sessions`.
6. Open BFF SSE stream.

Teardown closes the SSE reader, WebMcpClient, and WebMCP tool registrations.
