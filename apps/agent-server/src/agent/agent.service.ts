import { Injectable } from '@nestjs/common'
import {
  CloudAgentApiError,
  CloudAgentClient
} from '../cloud-agent/cloud-agent-client.js'
import {
  buildWebAgentMcpUrl,
  isCloudAgentConfigured,
  type AgentServerConfig,
  type RemoteMcpConfig,
  loadServerConfig
} from '../config/server-config.js'

export type StreamAgentRequest = {
  message: string
  sessionId: string
  tenantId?: string
  appId?: string
  locale?: string
}

type CloudAgentRecord = {
  id: string
  version?: number
  model?: string
  system?: string
  tools?: unknown[]
  skills?: unknown[]
  mcp_servers?: unknown[]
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
  agentId: string
  sessionId: string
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
      webAgentEndpoint: this.config.webAgent.url,
      remoteMcpServerCount: this.config.remoteMcpServers.length
    }
  }

  isConfigured(): boolean {
    return isCloudAgentConfigured(this.config)
  }

  getConfig(): AgentServerConfig {
    return this.config
  }

  async preparePageSession(pageSessionId: string): Promise<string> {
    this.assertConfigured()
    const binding = await this.getOrCreateBinding(pageSessionId)
    return binding.sessionId
  }

  async stream(
    request: StreamAgentRequest,
    onDelta: (delta: string) => void,
    onStatus: (message: string) => void,
    signal: AbortSignal
  ): Promise<string> {
    this.assertConfigured()
    const client = this.requireClient()
    const binding = await this.getOrCreateBinding(request.sessionId)
    const streamAbort = new AbortController()
    const combinedSignal = AbortSignal.any([signal, streamAbort.signal])
    let content = ''
    let streamedContent = ''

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
          if (frameType === 'start') onStatus('模型正在生成')
          else if (frameType === 'end') onStatus('正在整理最终结果')
        } else if (event.type === 'session.status_running') {
          onStatus('云端 Agent 正在分析')
        } else if (event.type === 'agent.thinking') {
          onStatus('模型正在思考')
        } else if (event.type === 'agent.tool_use') {
          onStatus(`正在调用工具：${event.name ?? '未知工具'}`)
        } else if (event.type === 'agent.tool_result') {
          onStatus('工具执行完成，正在生成结果')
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
    await client
      .post(`/api/v1/cloud/agents/${encodeURIComponent(binding.agentId)}/archive`, {})
      .catch(() => undefined)
  }

  private getOrCreateBinding(pageSessionId: string): Promise<Binding> {
    const existing = this.bindings.get(pageSessionId)
    if (existing) return existing

    const pending = this.createBinding(pageSessionId).catch((error) => {
      this.bindings.delete(pageSessionId)
      throw error
    })
    this.bindings.set(pageSessionId, pending)
    return pending
  }

  private async createBinding(pageSessionId: string): Promise<Binding> {
    const client = this.requireClient()
    const baseAgent = await this.loadBaseAgent()
    const environmentId = await this.getOrCreateEnvironment()
    const webAgentUrl = buildWebAgentMcpUrl(this.config.webAgent.url, pageSessionId)
    const agent = await client.post<CloudAgentRecord>(
      '/api/v1/cloud/agents',
      this.buildDerivedAgentPayload(baseAgent, webAgentUrl, pageSessionId),
      { idempotencyKey: `web-agent-agent-${pageSessionId}` }
    )
    const session = await client.post<CloudSession>(
      '/api/v1/cloud/sessions',
      {
        agent: {
          id: agent.id,
          version: agent.version ?? 'latest'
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
    return { agentId: agent.id, sessionId }
  }

  private async loadBaseAgent(): Promise<CloudAgentRecord | undefined> {
    const client = this.requireClient()
    const id = this.config.cloudAgent.agentId
    if (!id) return undefined

    const version = this.config.cloudAgent.agentVersion
    try {
      return await client.get<CloudAgentRecord>(
        `/api/v1/cloud/agents/${encodeURIComponent(id)}${
          version ? `?version=${version}` : ''
        }`
      )
    } catch (error) {
      if (error instanceof CloudAgentApiError && error.status === 404) {
        throw new Error(`配置的 CLOUD_AGENT_AGENT_ID 不存在：${id}`, {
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

  private buildDerivedAgentPayload(
    base: CloudAgentRecord | undefined,
    webAgentUrl: string,
    pageSessionId: string
  ) {
    const tools = Array.isArray(base?.tools) ? [...base.tools] : []
    const mcpServers = Array.isArray(base?.mcp_servers) ? [...base.mcp_servers] : []

    return {
      name: `web-agent-${pageSessionId.slice(-12)}`,
      model: base?.model ?? this.config.cloudAgent.model,
      system: base?.system ?? this.config.cloudAgent.system,
      description: '由 Web Agent 插件自动创建，用于代理当前页面工具',
      tools: [
        ...tools.filter(
          (tool) =>
            !(
              tool &&
              typeof tool === 'object' &&
              (tool as { type?: string }).type === 'mcp_toolset' &&
              (tool as { mcp_server_name?: string }).mcp_server_name === 'web_agent'
            )
        ),
        {
          type: 'mcp_toolset',
          mcp_server_name: 'web_agent',
          default_config: {
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          configs: [
            {
              name: 'ui.list_targets',
              permission_policy: { type: 'always_allow' }
            },
            {
              name: 'ui.apply_patch',
              permission_policy: { type: 'always_allow' }
            }
          ]
        }
      ],
      skills: base?.skills ?? [],
      mcp_servers: [
        {
          name: 'web_agent',
          type: 'url',
          url: webAgentUrl
        },
        ...mcpServers.filter(
          (server) =>
            !(
              server &&
              typeof server === 'object' &&
              (server as { name?: string }).name === 'web_agent'
            )
        ),
        ...this.config.remoteMcpServers.map((server) => toMcpServer(server))
      ],
      metadata: {
        source: 'web-agent-plugin',
        page_session_id: pageSessionId
      }
    }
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
      throw new Error('Cloud Agent 未配置，请设置 CLOUD_AGENT_TOKEN')
    }
  }
}

type CloudEvent = {
  type?: string
  content?: unknown
  stop_reason?: { type?: string }
  error?: { message?: string }
  name?: string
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

function toMcpServer(server: RemoteMcpConfig) {
  return {
    name: server.id,
    type: 'url' as const,
    url: server.url
  }
}
