import type {
  AgentMessage,
  AgentProcessStep,
  AgentSessionState,
  AgentTransportEvent,
  AuthConfig,
  CapabilitySnapshot,
  LocalToolDefinition,
  PluginConfig,
  PluginEvent,
  PluginEventType,
  UiAdapter
} from '@web-agent/plugin-contracts'
import { pluginConfigSchema } from '@web-agent/plugin-contracts'
import type { HostBridge } from '@web-agent/plugin-host-bridge'
import type { AgentTransport } from '../agent/transport'
import { EventBus } from '../events/event-bus'
import { LocalToolRegistry } from '../local-tools/local-tool-registry'
import { createRichTextTools } from '../local-tools/rich-text-tools'
import { createUiTools } from '../local-tools/ui-tools'

export interface CapabilityProvider {
  load(): Promise<CapabilitySnapshot>
}

export type RuntimeSnapshot = {
  status: AgentSessionState
  isOpen: boolean
  isDestroyed: boolean
  messages: AgentMessage[]
  activeRunId: string | undefined
  capabilityVersion: string | undefined
  degraded: boolean
  lastError: string | undefined
  progressMessage: string | undefined
}

export type PluginRuntimeOptions = {
  config: PluginConfig
  transport: AgentTransport
  hostBridge: HostBridge
  capabilityProvider?: CapabilityProvider
}

export class PluginRuntime {
  private readonly eventBus = new EventBus()
  private readonly tools = new LocalToolRegistry()
  private readonly listeners = new Set<() => void>()
  private config: PluginConfig
  private auth: AuthConfig
  private unsubscribeTransport?: () => void
  private snapshot: RuntimeSnapshot = {
    status: 'idle',
    isOpen: false,
    isDestroyed: false,
    messages: [],
    activeRunId: undefined,
    capabilityVersion: undefined,
    degraded: false,
    lastError: undefined,
    progressMessage: undefined
  }

  constructor(private readonly options: PluginRuntimeOptions) {
    const parsed = pluginConfigSchema.parse(options.config)
    this.config = { ...parsed, auth: options.config.auth }
    this.auth = options.config.auth
  }

  async initialize(): Promise<void> {
    this.updateSnapshot({ status: 'connecting' })
    this.unsubscribeTransport = this.options.transport.subscribe((event) =>
      this.handleTransportEvent(event)
    )

    for (const tool of createRichTextTools()) this.tools.register(tool)

    if (this.config.pageToolsMode !== 'generic') {
      const uiTools = createUiTools({
        hostBridge: this.options.hostBridge,
        maxPatchBytes: this.config.limits.maxPatchBytes
      })
      for (const tool of uiTools) this.tools.register(tool)
    }

    let capability: CapabilitySnapshot = {
      version: 'none',
      skills: [],
      mcpServers: [],
      source: 'empty'
    }
    if (this.options.capabilityProvider) {
      try {
        capability = await this.options.capabilityProvider.load()
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Capability load failed'
        this.emit('degraded', { message })
        this.updateSnapshot({ degraded: true })
      }
    }

    const credential = await this.resolveCredential()
    this.options.transport.updateLocalTools(this.tools.list())
    try {
      await this.options.transport.connect({
        tenantId: this.config.tenantId,
        appId: this.config.appId,
        endpoint: this.config.agentEndpoint,
        locale: this.config.locale,
        pageToolsMode: this.config.pageToolsMode,
        ...(credential ? { credential } : {}),
        capabilityVersion: capability.version,
        mcpServers: capability.mcpServers
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Agent 会话连接失败'
      this.updateSnapshot({ status: 'error', lastError: message })
      this.emit('error', { message })
      throw error
    }
    this.options.transport.updateLocalTools(this.tools.list())

    this.updateSnapshot({
      status:
        capability.source === 'cache' || this.snapshot.degraded ? 'degraded' : 'ready',
      capabilityVersion: capability.version
    })
    this.emit('ready', {
      capabilityVersion: capability.version,
      capabilitySource: capability.source
    })
  }

  getSnapshot = (): RuntimeSnapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  on(type: PluginEventType | '*', listener: (event: PluginEvent) => void): () => void {
    return this.eventBus.on(type, listener)
  }

  open(): void {
    if (this.snapshot.isDestroyed) return
    this.updateSnapshot({ isOpen: true })
    this.emit('opened', {})
  }

  close(): void {
    if (this.snapshot.isDestroyed) return
    this.updateSnapshot({ isOpen: false })
    this.emit('closed', {})
  }

  registerUiAdapter(adapter: UiAdapter): () => void {
    if (this.config.pageToolsMode === 'generic') {
      throw new Error(
        '当前 pageToolsMode=generic，ui.list_targets/ui.apply_patch 未启用。请改用 adapter 或 hybrid 模式。'
      )
    }
    return this.options.hostBridge.registerAdapter(adapter)
  }

  registerLocalTool(tool: LocalToolDefinition): () => void {
    const cleanup = this.tools.register(tool)
    this.options.transport.updateLocalTools(this.tools.list())
    return () => {
      cleanup()
      this.options.transport.updateLocalTools(this.tools.list())
    }
  }

  updateAuth(auth: AuthConfig): void {
    this.auth = auth
  }

  async sendMessage(text: string): Promise<void> {
    this.assertActive()
    const normalized = text.trim()
    if (!normalized) throw new Error('Message text is required')
    if (normalized.length > this.config.limits.maxMessageChars) {
      throw new Error('Message exceeds the configured character limit')
    }

    const runId = createId('run')
    const userMessage: AgentMessage = {
      id: createId('user'),
      role: 'user',
      content: normalized,
      status: 'complete'
    }
    const assistantMessage: AgentMessage = {
      id: createId('assistant'),
      runId,
      role: 'assistant',
      content: '',
      status: 'streaming',
      process: []
    }
    this.updateSnapshot({
      messages: [...this.snapshot.messages, userMessage, assistantMessage],
      activeRunId: runId,
      progressMessage: 'Cloud Agent 正在处理',
      lastError: undefined
    })
    this.emit('message', { role: 'user', content: normalized }, runId)

    try {
      await this.options.transport.sendMessage({ text: normalized, runId })
    } catch (error) {
      if (this.snapshot.activeRunId === runId) {
        this.handleTransportEvent({
          type: 'run.failed',
          runId,
          message: error instanceof Error ? error.message : 'Cloud Agent 执行失败'
        })
      }
    }
  }

  async cancel(): Promise<void> {
    if (this.snapshot.isDestroyed) return
    const runId = this.snapshot.activeRunId
    if (!runId) return

    try {
      await this.options.transport.cancel(runId)
    } finally {
      const assistant = this.snapshot.messages.find(
        (message) => message.role === 'assistant' && message.runId === runId
      )
      this.completeAssistant(
        runId,
        assistant?.content.trim() ? assistant.content : '已停止生成',
        'complete'
      )
      this.updateSnapshot({
        activeRunId: undefined,
        progressMessage: undefined
      })
    }
  }

  async destroy(): Promise<void> {
    if (this.snapshot.isDestroyed) return
    await this.options.transport.disconnect()
    this.unsubscribeTransport?.()
    this.tools.clear()
    this.options.hostBridge.clear()
    this.eventBus.emit({
      type: 'destroyed',
      timestamp: new Date().toISOString(),
      data: {}
    })
    this.updateSnapshot({
      status: 'closed',
      isDestroyed: true,
      isOpen: false,
      activeRunId: undefined
    })
    this.eventBus.clear()
    this.listeners.clear()
  }

  private handleTransportEvent(event: AgentTransportEvent): void {
    if (this.snapshot.isDestroyed) return
    switch (event.type) {
      case 'run.started':
        this.updateSnapshot({ activeRunId: event.runId })
        break
      case 'assistant.delta':
        this.updateStreamingAssistant(event.runId, event.delta)
        break
      case 'assistant.completed':
        this.completeAssistant(event.runId, event.content, 'complete')
        this.updateSnapshot({ activeRunId: undefined, progressMessage: undefined })
        break
      case 'status':
        if (this.snapshot.activeRunId) {
          this.updateSnapshot({ progressMessage: event.message })
        }
        break
      case 'process':
        this.appendProcessStep(event.runId, event.step)
        break
      case 'run.failed':
        this.appendProcessStep(event.runId, {
          id: createId('process'),
          kind: 'status',
          title: '执行失败',
          content: event.message,
          isError: true,
          createdAt: new Date().toISOString()
        })
        this.completeAssistant(event.runId, event.message, 'error')
        this.updateSnapshot({
          activeRunId: undefined,
          lastError: event.message,
          progressMessage: undefined
        })
        this.emit('error', { message: event.message }, event.runId)
        break
      case 'local-tool.call':
        void this.executeLocalTool(event)
        break
      case 'degraded':
        this.updateSnapshot({
          degraded: true,
          status: 'degraded',
          lastError: event.message
        })
        this.emit('degraded', { message: event.message })
        break
    }
  }

  private async executeLocalTool(
    event: Extract<AgentTransportEvent, { type: 'local-tool.call' }>
  ): Promise<void> {
    this.appendProcessStep(event.runId, {
      id: `local-tool-call-${event.callId}`,
      kind: 'tool_call',
      title: `调用工具：${event.name}`,
      input: event.arguments,
      createdAt: new Date().toISOString()
    })
    this.emit(
      'tool',
      { phase: 'start', name: event.name, callId: event.callId },
      event.runId
    )
    const result = await this.tools.execute(
      event.name,
      event.arguments,
      this.config.limits.toolTimeoutMs
    )
    this.appendProcessStep(event.runId, {
      id: `local-tool-result-${event.callId}`,
      kind: 'tool_result',
      title: result.ok ? `工具完成：${event.name}` : `工具失败：${event.name}`,
      ...(result.ok
        ? { output: formatToolResult(result) }
        : { output: result.error ?? '工具执行失败' }),
      isError: !result.ok,
      createdAt: new Date().toISOString()
    })
    this.emit(
      'tool',
      { phase: 'complete', name: event.name, callId: event.callId, ok: result.ok },
      event.runId
    )
    if (event.name === 'ui.apply_patch') {
      this.emit(
        'ui-patch',
        {
          ok: result.ok,
          error: result.ok ? undefined : result.error
        },
        event.runId
      )
    }
    event.complete(result)
  }

  private updateStreamingAssistant(runId: string, delta: string): void {
    const messages = [...this.snapshot.messages]
    const index = findAssistantIndex(messages, runId)
    if (index < 0) return
    const current = messages[index]
    if (!current) return
    messages[index] = {
      ...current,
      content: `${current.content}${delta}`,
      status: 'streaming'
    }
    this.updateSnapshot({ messages, activeRunId: runId })
  }

  private completeAssistant(
    runId: string,
    content: string,
    status: 'complete' | 'error'
  ): void {
    const messages = [...this.snapshot.messages]
    const index = findAssistantIndex(messages, runId)
    if (index >= 0) {
      const current = messages[index]
      if (current) messages[index] = { ...current, content, status }
    }
    this.updateSnapshot({ messages })
    this.emit('message', { role: 'assistant', content, status }, runId)
  }

  private appendProcessStep(runId: string, step: AgentProcessStep): void {
    const messages = [...this.snapshot.messages]
    const index = findAssistantIndex(messages, runId)
    if (index < 0) return
    const current = messages[index]
    if (!current) return
    const process = [...(current.process ?? [])]
    const existing = process.findIndex((item) => item.id === step.id)
    if (existing >= 0) process[existing] = step
    else process.push(step)
    messages[index] = {
      ...current,
      process
    }
    this.updateSnapshot({ messages })
  }

  private async resolveCredential(): Promise<string | undefined> {
    if (this.auth.apiKey) return this.auth.apiKey
    if (this.auth.tokenProvider) {
      const value = await this.auth.tokenProvider()
      if (!value) throw new Error('Credential provider returned an empty token')
      return value
    }
    if (this.auth.mode === 'none') return undefined
    throw new Error('A credential source is required')
  }

  private updateSnapshot(patch: Partial<RuntimeSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }

  private emit(
    type: PluginEventType,
    data: Record<string, unknown>,
    runId?: string
  ): void {
    const event: PluginEvent = {
      type,
      timestamp: new Date().toISOString(),
      data
    }
    if (runId) event.runId = runId
    this.eventBus.emit(event)
  }

  private assertActive(): void {
    if (this.snapshot.isDestroyed) throw new Error('Plugin instance is destroyed')
    if (this.snapshot.status !== 'ready' && this.snapshot.status !== 'degraded') {
      throw new Error('Agent session is not ready')
    }
  }
}

function findLastAssistantIndex(messages: AgentMessage[]): number {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'assistant') return index
  }
  return -1
}

function findAssistantIndex(messages: AgentMessage[], runId: string): number {
  const index = messages.findIndex(
    (message) => message.role === 'assistant' && message.runId === runId
  )
  return index >= 0 ? index : findLastAssistantIndex(messages)
}

function formatToolResult(result: {
  ok: boolean
  content?: unknown
  error?: string
}): string {
  if (typeof result.content === 'string') return result.content
  try {
    return JSON.stringify(result.content ?? null)
  } catch {
    return String(result.content ?? '')
  }
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}
