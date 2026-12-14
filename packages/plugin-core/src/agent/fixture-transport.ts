import type {
  AgentMessageInput,
  AgentTransportEvent,
  JsonValue,
  LocalToolDefinition,
  LocalToolResult
} from '@web-agent/plugin-contracts'
import type { AgentTransport } from './transport'

type PendingRun = {
  timer: ReturnType<typeof setTimeout>
}

export class FixtureAgentTransport implements AgentTransport {
  private readonly listeners = new Set<(event: AgentTransportEvent) => void>()
  private readonly pending = new Map<string, PendingRun>()
  private localTools: LocalToolDefinition[] = []

  async connect(): Promise<void> {}

  updateLocalTools(tools: LocalToolDefinition[]): void {
    this.localTools = tools
  }

  async sendMessage(input: AgentMessageInput): Promise<void> {
    this.emit({ type: 'run.started', runId: input.runId })
    this.emit({
      type: 'assistant.delta',
      runId: input.runId,
      delta: '正在准备界面更新……'
    })

    const timer = setTimeout(() => {
      this.pending.delete(input.runId)
      const parsed = parseFixturePrompt(input.text)
      if (!parsed) {
        this.emit({
          type: 'assistant.completed',
          runId: input.runId,
          content:
            '当前为演示模式，请使用“把标题设置为……”“把正文设置为……”或“把封面设置为……”。'
        })
        return
      }

      const tool = this.localTools.find((item) => item.name === 'ui.apply_patch')
      if (!tool) {
        this.emit({
          type: 'run.failed',
          runId: input.runId,
          message: '本地界面写入工具不可用'
        })
        return
      }

      this.emit({
        type: 'local-tool.call',
        runId: input.runId,
        callId: `call-${input.runId}`,
        name: tool.name,
        arguments: parsed as JsonValue,
        complete: (result) => this.completeRun(input.runId, result)
      })
    }, 20)

    this.pending.set(input.runId, { timer })
  }

  async cancel(runId?: string): Promise<void> {
    if (!runId) {
      for (const item of this.pending.values()) {
        clearTimeout(item.timer)
      }
      this.pending.clear()
      return
    }

    const pending = this.pending.get(runId)
    if (pending) {
      clearTimeout(pending.timer)
      this.pending.delete(runId)
    }
  }

  subscribe(listener: (event: AgentTransportEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async disconnect(): Promise<void> {
    await this.cancel()
    this.listeners.clear()
    this.localTools = []
  }

  private completeRun(runId: string, result: LocalToolResult): void {
    this.emit({
      type: 'assistant.completed',
      runId,
      content: result.ok
        ? '已将结果写入宿主页面。'
        : `宿主页面拒绝了本次更新：${result.error ?? '未知错误'}`
    })
  }

  private emit(event: AgentTransportEvent): void {
    for (const listener of this.listeners) {
      listener(event)
    }
  }
}

function parseFixturePrompt(text: string): {
  adapterId: string
  targetId: string
  operation: 'replace' | 'append'
  value: JsonValue
} | null {
  const match =
    /^(?:请)?(?:把|将)\s*(标题|正文|封面)\s*(设置|修改|追加|填充)为?\s*([\s\S]+)$/u.exec(
      text.trim()
    )
  if (!match) return null

  const target = match[1]
  const action = match[2]
  const value = match[3]?.trim()
  if (!target || !action || !value) return null

  const targetId =
    target === '标题'
      ? 'article.title'
      : target === '正文'
        ? 'article.body'
        : 'article.cover'

  return {
    adapterId: 'article-editor',
    targetId,
    operation: action === '追加' ? 'append' : 'replace',
    value
  }
}
