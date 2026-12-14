# Agent Transport Contract

```ts
interface AgentTransport {
  connect(config: AgentConnectConfig): Promise<void>
  updateLocalTools(tools: LocalToolDefinition[]): void
  sendMessage(input: AgentMessageInput): Promise<void>
  cancel(runId?: string): Promise<void>
  subscribe(listener: (event: AgentTransportEvent) => void): () => void
  disconnect(): Promise<void>
}
```

## Transport Events

- `assistant.delta`: incremental assistant text
- `assistant.completed`: final assistant message
- `run.started`: run identifier assigned
- `run.failed`: classified Agent failure
- `local-tool.call`: request to execute one registered local tool
- `degraded`: optional remote configuration unavailable

The production adapter is responsible for mapping the organization's Web Agent
protocol to this port. The fixture transport provides deterministic local
development and contract tests.
