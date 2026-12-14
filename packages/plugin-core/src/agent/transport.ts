import type {
  AgentConnectConfig,
  AgentMessageInput,
  AgentTransportEvent,
  LocalToolDefinition
} from '@web-agent/plugin-contracts'

export interface AgentTransport {
  connect(config: AgentConnectConfig): Promise<void>
  updateLocalTools(tools: LocalToolDefinition[]): void
  sendMessage(input: AgentMessageInput): Promise<void>
  cancel(runId?: string): Promise<void>
  subscribe(listener: (event: AgentTransportEvent) => void): () => void
  disconnect(): Promise<void>
}
