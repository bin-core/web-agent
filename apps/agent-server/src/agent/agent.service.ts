import { Injectable } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import {
  CloudAgentApiError,
  CloudAgentClient
} from '../cloud-agent/cloud-agent-client.js'
import {
  isCloudAgentConfigured,
  type AgentServerConfig,
  loadServerConfig
} from '../config/server-config.js'
import {
  buildSessionAgentUpdate,
  normalizePageToolsMode,
  type CloudAgentConfigSnapshot,
  type PageToolsMode
} from './session-mcp.js'

export type StreamAgentRequest = {
  message: string
  sessionId: string
  tenantId?: string
  appId?: string
  locale?: string
  pageToolsMode?: PageToolsMode
}

export type AgentProcessStep = {
  id: string
  kind: 'thinking' | 'status' | 'tool_call' | 'tool_result'
  title: string
  content?: string
  input?: unknown
  output?: string
  isError?: boolean
  createdAt: string
}

type CloudSession = {
  id: string
  session_id?: string
  status: string
  requires_action?: boolean
  pending_tools?: Array<{
    tool_use_id: string
    kind?: 'tool' | 'custom'
    name: string
    input?: unknown
  }>
}

type Binding = {
  sessionId: string
  pageToolsMode: PageToolsMode
}

@Injectable()
export class AgentService {
  private readonly config: AgentServerConfig = loadServerConfig()
  private readonly client = this.config.cloudAgent.token
    ? new CloudAgentClient(this.config.cloudAgent.baseURL, this.config.cloudAgent.token)
    : undefined
  private readonly bindings = new Map<string, Promise<Binding>>()
  private environmentPromise: Promise<string> | undefined

  getRuntimeInfo() {
    return {
      configured: this.isConfigured(),
      runtime: 'cloud-agent',
      cloudAgentEndpoint: this.config.cloudAgent.baseURL,
      cloudAgentId: this.config.cloudAgent.agentId ?? null,
      cloudAgentVersion: this.config.cloudAgent.agentVersion ?? null,
      environmentId: this.config.cloudAgent.environmentId ?? null,
      mcpBindingMode: 'session-agent-update',
      sessionIdMetadataKey: 'page_session_id',
      remoteMcpServerCount: this.config.remoteMcpServers.length
    }
  }

  isConfigured(): boolean {
    return isCloudAgentConfigured(this.config)
  }

  getConfig(): AgentServerConfig {
    return this.config
  }

  async preparePageSession(
    pageSessionId: string,
    pageToolsMode: PageToolsMode = 'hybrid'
  ): Promise<string> {
    this.assertConfigured()
    const binding = await this.getOrCreateBinding(pageSessionId, pageToolsMode)
    return binding.sessionId
  }

  async stream(
    request: StreamAgentRequest,
    onDelta: (delta: string) => void,
    onStatus: (message: string) => void,
    signal: AbortSignal,
    onProcess: (step: AgentProcessStep) => void = () => undefined
  ): Promise<string> {
    this.assertConfigured()
    const client = this.requireClient()
    const binding = await this.getOrCreateBinding(
      request.sessionId,
      normalizePageToolsMode(request.pageToolsMode)
    )
    const streamAbort = new AbortController()
    const combinedSignal = AbortSignal.any([signal, streamAbort.signal])
    let content = ''
    let streamedContent = ''
    const toolNames = new Map<string, string>()

    try {
      const events = await client.streamEvents(binding.sessionId, combinedSignal)
      await this.sendEvents(binding.sessionId, [
        {
          type: 'user.message',
          content: [{ type: 'text', text: request.message }]
        }
      ])

      for await (const frame of events) {
        if (combinedSignal.aborted) break
        const event = JSON.parse(frame.data) as CloudEvent

        const delta = extractAssistantDelta(event)
        if (delta) {
          streamedContent += delta
          content = streamedContent
          onDelta(delta)
        }

        if (event.type === 'assistant-stream') {
          const frameType = (event as any).frame?.type
          if (frameType === 'start') {
            onStatus('模型正在生成')
            onProcess({
              id: `assistant-stream-${randomUUID()}`,
              kind: 'status',
              title: '开始生成回复',
              content: '模型正在组织最终输出',
              createdAt: new Date().toISOString()
            })
          } else if (frameType === 'end') onStatus('正在整理最终结果')
        } else if (event.type === 'session.status_running') {
          onStatus('云端 Agent 正在分析')
        } else if (event.type === 'agent.thinking') {
          onStatus('模型正在思考')
          onProcess({
            id: event.id ?? randomUUID(),
            kind: 'thinking',
            title: '模型思考',
            content: extractThinkingContent(event) || '模型开始分析任务',
            createdAt: new Date().toISOString()
          })
        } else if (
          event.type === 'agent.tool_use' ||
          event.type === 'agent.mcp_tool_use' ||
          event.type === 'agent.custom_tool_use'
        ) {
          onStatus(`正在调用工具：${event.name ?? '未知工具'}`)
          const callId = event.tool_use_id ?? event.id ?? randomUUID()
          const name = toolDisplayName(event)
          toolNames.set(callId, name)
          onProcess({
            id: `tool-call-${callId}`,
            kind: 'tool_call',
            title: `调用工具：${name}`,
            ...(event.evaluated_permission
              ? { content: `权限策略：${event.evaluated_permission}` }
              : {}),
            ...(event.input !== undefined ? { input: event.input } : {}),
            createdAt: new Date().toISOString()
          })
        } else if (
          event.type === 'agent.tool_result' ||
          event.type === 'agent.mcp_tool_result'
        ) {
          onStatus('工具执行完成，正在生成结果')
          const callId = event.tool_use_id ?? event.id ?? randomUUID()
          const name = toolNames.get(callId) ?? event.name ?? '工具'
          onProcess({
            id: `tool-result-${callId}`,
            kind: 'tool_result',
            title: event.is_error ? `工具失败：${name}` : `工具完成：${name}`,
            output: truncateProcessText(
              formatProcessValue(event.output ?? event.content ?? '')
            ),
            isError: Boolean(event.is_error),
            createdAt: new Date().toISOString()
          })
        } else if (event.type === 'agent.message') {
          onStatus('正在返回结果')
          const text = collectText(event.content)
          if (text) {
            content = text
            if (!streamedContent) onDelta(text)
          }
        } else if (event.type === 'session.error') {
          throw new Error(extractErrorMessage(event))
        } else if (event.type === 'session.status_terminated') {
          break
        } else if (event.type === 'session.status_idle') {
          const stopReason = event.stop_reason?.type
          if (stopReason === 'requires_action') {
            if (!this.config.cloudAgent.autoApprove) {
              throw new Error('Cloud Agent 正在等待工具审批')
            }
            await this.resolvePendingTools(binding.sessionId)
            continue
          }
          if (
            stopReason === 'cancelled' ||
            stopReason === 'interrupted' ||
            stopReason === 'error'
          ) {
            if (stopReason === 'error') throw new Error('Cloud Agent 执行失败')
          }
          break
        }
      }
      return content
    } finally {
      streamAbort.abort()
      if (signal.aborted) {
        await client
          .post(
            `/api/v1/cloud/sessions/${encodeURIComponent(binding.sessionId)}/cancel`,
            {}
          )
          .catch(() => undefined)
      }
    }
  }

  async chat(request: StreamAgentRequest): Promise<string> {
    return this.stream(
      request,
      () => undefined,
      () => undefined,
      new AbortController().signal
    )
  }

  async closePageSession(pageSessionId: string): Promise<void> {
    const pending = this.bindings.get(pageSessionId)
    if (!pending) return
    this.bindings.delete(pageSessionId)
    const binding = await pending.catch(() => undefined)
    if (!binding) return

    const client = this.requireClient()
    await client
      .post(`/api/v1/cloud/sessions/${encodeURIComponent(binding.sessionId)}/archive`, {})
      .catch(() => undefined)
  }

  private getOrCreateBinding(
    pageSessionId: string,
    pageToolsMode: PageToolsMode = 'hybrid'
  ): Promise<Binding> {
    const existing = this.bindings.get(pageSessionId)
    if (existing) return existing

    const pending = this.createBinding(pageSessionId, pageToolsMode).catch((error) => {
      this.bindings.delete(pageSessionId)
      throw error
    })
    this.bindings.set(pageSessionId, pending)
    return pending
  }

  private async createBinding(
    pageSessionId: string,
    pageToolsMode: PageToolsMode
  ): Promise<Binding> {
    const client = this.requireClient()
    const agentId = this.config.cloudAgent.agentId
    if (!agentId) throw new Error('Cloud Agent 未配置 CLOUD_AGENT_AGENT_ID')
    const baseAgent = await this.loadBaseAgent(agentId)
    const sessionAgentUpdate = buildSessionAgentUpdate(
      baseAgent,
      pageSessionId,
      this.config.webAgent.url,
      pageToolsMode
    )
    const environmentId = await this.getOrCreateEnvironment()
    const session = await client.post<CloudSession>(
      '/api/v1/cloud/sessions',
      {
        agent: {
          id: baseAgent.id,
          type: 'agent',
          version: baseAgent.version ?? this.config.cloudAgent.agentVersion ?? 'latest'
        },
        environment_id: environmentId,
        title: `WebAgent 页面 ${pageSessionId.slice(-12)}`,
        ...(this.config.cloudAgent.vaultIds.length > 0
          ? { vault_ids: this.config.cloudAgent.vaultIds }
          : {}),
        metadata: {
          page_session_id: pageSessionId,
          source: 'web-agent-plugin'
        }
      },
      { idempotencyKey: `web-agent-session-${pageSessionId}` }
    )

    const sessionId = session.id ?? session.session_id
    if (!sessionId) throw new Error('Cloud Agent 创建 Session 后未返回 id')
    try {
      await client.post(`/api/v1/cloud/sessions/${encodeURIComponent(sessionId)}`, {
        agent: sessionAgentUpdate
      })
    } catch (error) {
      await client
        .post(`/api/v1/cloud/sessions/${encodeURIComponent(sessionId)}/archive`, {})
        .catch(() => undefined)
      throw new Error(
        `Cloud Agent Session MCP 配置更新失败：${
          error instanceof Error ? error.message : '未知错误'
        }`,
        { cause: error }
      )
    }
    return { sessionId, pageToolsMode }
  }

  private async loadBaseAgent(agentId: string): Promise<CloudAgentConfigSnapshot> {
    const client = this.requireClient()
    const version = this.config.cloudAgent.agentVersion
    try {
      return await client.get<CloudAgentConfigSnapshot>(
        `/api/v1/cloud/agents/${encodeURIComponent(agentId)}${
          version ? `?version=${version}` : ''
        }`
      )
    } catch (error) {
      if (error instanceof CloudAgentApiError && error.status === 404) {
        throw new Error(`配置的 CLOUD_AGENT_AGENT_ID 不存在：${agentId}`, {
          cause: error
        })
      }
      throw error
    }
  }

  private getOrCreateEnvironment(): Promise<string> {
    if (this.config.cloudAgent.environmentId) {
      return Promise.resolve(this.config.cloudAgent.environmentId)
    }
    if (this.environmentPromise) return this.environmentPromise

    const client = this.requireClient()
    this.environmentPromise = client
      .post<{ id: string }>(
        '/api/v1/cloud/environments',
        {
          name: 'web-agent-plugin',
          description: 'WebAgent 页面工具集成环境',
          config: {
            type: 'cloud',
            sandbox: { isolation_scope: 'session' }
          }
        },
        { idempotencyKey: 'web-agent-environment' }
      )
      .then((environment) => environment.id)
      .catch((error) => {
        this.environmentPromise = undefined
        throw error
      })
    return this.environmentPromise
  }

  private async resolvePendingTools(sessionId: string): Promise<void> {
    const client = this.requireClient()
    const session = await client.get<CloudSession>(
      `/api/v1/cloud/sessions/${encodeURIComponent(sessionId)}`
    )
    const pending = session.pending_tools ?? []
    if (pending.length === 0) {
      throw new Error('Cloud Agent 请求动作，但未返回 pending_tools')
    }

    const events = pending.map((tool) =>
      tool.kind === 'custom'
        ? {
            type: 'user.custom_tool_result',
            custom_tool_use_id: tool.tool_use_id,
            content: [
              {
                type: 'text',
                text: '该工具必须通过 WebAgent MCP 执行，当前不能由客户端直接处理。'
              }
            ]
          }
        : {
            type: 'user.tool_confirmation',
            tool_use_id: tool.tool_use_id,
            result: 'allow'
          }
    )
    await this.sendEvents(sessionId, events)
  }

  private async sendEvents(sessionId: string, events: unknown[]): Promise<void> {
    await this.requireClient().post(
      `/api/v1/cloud/sessions/${encodeURIComponent(sessionId)}/events`,
      { events }
    )
  }

  private requireClient(): CloudAgentClient {
    if (!this.client) {
      throw new Error('Cloud Agent 未配置，请设置 CLOUD_AGENT_TOKEN')
    }
    return this.client
  }

  private assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new Error(
        'Cloud Agent 未配置，请设置 CLOUD_AGENT_TOKEN、CLOUD_AGENT_AGENT_ID 和 WEB_AGENT_URL'
      )
    }
  }
}

type CloudEvent = {
  id?: string
  type?: string
  content?: unknown
  stop_reason?: { type?: string }
  error?: { message?: string }
  name?: string
  tool_use_id?: string
  input?: unknown
  output?: unknown
  is_error?: boolean
  evaluated_permission?: string
  mcp_server_name?: string
  mcp_tool_name?: string
  summary?: unknown
  frame?: {
    type?: string
    chunk?: {
      type?: string
      text?: string
    }
  }
}

function collectText(content: unknown): string {
  if (!Array.isArray(content)) return ''
  return content
    .map((block) => {
      const record = block as { type?: string; text?: string }
      return record.type === 'text' && typeof record.text === 'string' ? record.text : ''
    })
    .join('')
}

function extractErrorMessage(event: CloudEvent): string {
  return event.error?.message ?? 'Cloud Agent 执行失败'
}

function extractAssistantDelta(event: CloudEvent): string {
  if (event.type !== 'assistant-stream') return ''
  const chunk = event.frame?.chunk
  return chunk?.type === 'text-delta' && typeof chunk.text === 'string' ? chunk.text : ''
}

function extractThinkingContent(event: CloudEvent): string {
  const content = collectText(event.content).trim()
  if (content) return truncateProcessText(content)
  return typeof event.summary === 'string'
    ? truncateProcessText(event.summary.trim())
    : ''
}

function toolDisplayName(event: CloudEvent): string {
  if (event.mcp_server_name || event.mcp_tool_name) {
    return [event.mcp_server_name, event.mcp_tool_name].filter(Boolean).join(' / ')
  }
  return event.name || '未知工具'
}

function formatProcessValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === undefined || value === null) return ''
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function truncateProcessText(value: string, maxChars = 4_000): string {
  if (value.length <= maxChars) return value
  return `${value.slice(0, maxChars)}\n…（内容已截断）`
}
