import type {
  AgentConnectConfig,
  AgentMessageInput,
  AgentProcessStep,
  AgentTransportEvent,
  LocalToolDefinition,
  PageToolsMode
} from '@web-agent/plugin-contracts'
import { DEFAULT_CLOUD_AGENT_BFF_BASE_URL } from '@web-agent/plugin-contracts'
import type { AgentTransport } from '@web-agent/plugin-core'
import { OpenTinyPageBridge } from '@web-agent/plugin-opentiny-adapter'
import { parseSseFrames } from './sse'

export type CloudAgentTransportOptions = {
  bffBaseUrl?: string
  webAgentToken?: string
  fetch?: typeof fetch
}

export class CloudAgentTransport implements AgentTransport {
  private readonly listeners = new Set<(event: AgentTransportEvent) => void>()
  private readonly fetchImpl: typeof fetch
  private bridge: OpenTinyPageBridge | undefined
  private pageSessionId: string | undefined
  private bffToken: string | undefined
  private activeRun: AbortController | undefined
  private pendingTools: LocalToolDefinition[] = []
  private pageToolsMode: PageToolsMode = 'hybrid'

  constructor(private readonly options: CloudAgentTransportOptions) {
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  }

  async connect(config: AgentConnectConfig): Promise<void> {
    this.bffToken = config.credential
    this.pageToolsMode = config.pageToolsMode ?? 'hybrid'
    this.bridge = new OpenTinyPageBridge({
      endpoint: config.endpoint,
      genericPageTool: this.pageToolsMode !== 'adapter',
      ...(this.options.webAgentToken ? { token: this.options.webAgentToken } : {})
    })
    this.bridge.updateLocalTools(this.pendingTools)

    try {
      this.pageSessionId = await this.bridge.connect()
      const response = await this.request(
        `/sessions/${encodeURIComponent(this.pageSessionId)}/prepare`,
        {
          method: 'POST',
          body: JSON.stringify({ pageToolsMode: this.pageToolsMode })
        }
      )
      if (!response.ok) {
        throw new Error(await responseError(response, 'Cloud Agent Session 准备失败'))
      }
    } catch (error) {
      await this.bridge.close().catch(() => undefined)
      this.bridge = undefined
      this.pageSessionId = undefined
      throw error
    }
  }

  updateLocalTools(tools: LocalToolDefinition[]): void {
    this.pendingTools = tools
    this.bridge?.updateLocalTools(tools)
  }

  async sendMessage(input: AgentMessageInput): Promise<void> {
    this.assertConnected()
    this.activeRun = new AbortController()
    this.emit({ type: 'run.started', runId: input.runId })

    try {
      const response = await this.request('/chat/stream', {
        method: 'POST',
        signal: this.activeRun.signal,
        body: JSON.stringify({
          message: input.text,
          sessionId: this.pageSessionId,
          pageToolsMode: this.pageToolsMode
        })
      })

      if (!response.ok || !response.body) {
        throw new Error(await responseError(response, 'Cloud Agent 对话失败'))
      }

      let content = ''
      for await (const frame of parseSseFrames(response.body)) {
        const payload = JSON.parse(frame.data) as Record<string, unknown>
        if (frame.event === 'delta' && typeof payload.text === 'string') {
          content += payload.text
          this.emit({
            type: 'assistant.delta',
            runId: input.runId,
            delta: payload.text
          })
        } else if (frame.event === 'status' && typeof payload.message === 'string') {
          this.emit({
            type: 'status',
            runId: input.runId,
            message: payload.message
          })
        } else if (frame.event === 'process' && isProcessStep(payload)) {
          this.emit({
            type: 'process',
            runId: input.runId,
            step: payload
          })
        } else if (frame.event === 'done') {
          content = typeof payload.content === 'string' ? payload.content : content
        } else if (frame.event === 'error') {
          throw new Error(
            typeof payload.message === 'string' ? payload.message : 'Cloud Agent 执行失败'
          )
        }
      }

      this.emit({
        type: 'assistant.completed',
        runId: input.runId,
        content
      })
    } catch (error) {
      if (!this.activeRun.signal.aborted) {
        this.emit({
          type: 'run.failed',
          runId: input.runId,
          message: error instanceof Error ? error.message : 'Cloud Agent 执行失败'
        })
      }
    } finally {
      this.activeRun = undefined
    }
  }

  async cancel(): Promise<void> {
    this.activeRun?.abort()
  }

  subscribe(listener: (event: AgentTransportEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  async disconnect(): Promise<void> {
    this.activeRun?.abort()
    this.activeRun = undefined
    const pageSessionId = this.pageSessionId
    this.pageSessionId = undefined
    if (pageSessionId) {
      await this.request(`/sessions/${encodeURIComponent(pageSessionId)}/close`, {
        method: 'POST'
      }).catch(() => undefined)
    }
    await this.bridge?.close().catch(() => undefined)
    this.bridge = undefined
    this.listeners.clear()
  }

  private request(path: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers)
    if (init.body) headers.set('Content-Type', 'application/json')
    if (this.bffToken) headers.set('X-Agent-Key', this.bffToken)
    const baseUrl =
      this.options.bffBaseUrl?.trim().replace(/\/$/, '') ||
      DEFAULT_CLOUD_AGENT_BFF_BASE_URL
    return this.fetchImpl(`${baseUrl}${path}`, {
      ...init,
      headers
    })
  }

  private assertConnected(): void {
    if (!this.pageSessionId) throw new Error('WebAgent 页面会话尚未连接')
  }

  private emit(event: AgentTransportEvent): void {
    for (const listener of this.listeners) listener(event)
  }
}

async function responseError(response: Response, prefix: string): Promise<string> {
  try {
    const body = (await response.json()) as {
      message?: string | string[]
    }
    const detail = Array.isArray(body.message) ? body.message.join('; ') : body.message
    return detail ? `${prefix}：${detail}` : `${prefix}：HTTP ${response.status}`
  } catch {
    return `${prefix}：HTTP ${response.status}`
  }
}

function isProcessStep(value: unknown): value is AgentProcessStep {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    typeof record.title === 'string' &&
    typeof record.createdAt === 'string' &&
    ['thinking', 'status', 'tool_call', 'tool_result'].includes(String(record.kind))
  )
}
