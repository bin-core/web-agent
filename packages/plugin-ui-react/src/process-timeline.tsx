import type { ReactElement } from 'react'
import type { AgentProcessStep, JsonValue } from '@web-agent/plugin-contracts'

export type ProcessTimelineProps = {
  steps: AgentProcessStep[]
  streaming: boolean
}

type ToolTrace = {
  type: 'tool'
  key: string
  call?: AgentProcessStep
  result?: AgentProcessStep
}

type ThinkingTrace = {
  type: 'thinking'
  key: string
  step: AgentProcessStep
}

type TraceItem = ToolTrace | ThinkingTrace

export function ProcessTimeline({ steps, streaming }: ProcessTimelineProps) {
  const items = buildTraceItems(steps)
  if (items.length === 0) return null

  return (
    <div className="wa-traces" aria-label="执行过程">
      {items.map((item) =>
        item.type === 'thinking' ? (
          <ThinkingStep key={item.key} step={item.step} />
        ) : (
          <ToolStep key={item.key} trace={item} streaming={streaming} />
        )
      )}
    </div>
  )
}

function ThinkingStep({ step }: { step: AgentProcessStep }) {
  const preview = step.content ? compactPreview(step.content, 64) : ''
  return (
    <details className="wa-trace wa-trace-thinking">
      <summary className="wa-trace-summary">
        <ProcessIcon kind="thinking" />
        <span className="wa-trace-title">{readableTitle(step.title) || '思考过程'}</span>
        {preview ? <span className="wa-trace-preview">{preview}</span> : null}
      </summary>
      {step.content ? <pre className="wa-trace-code">{step.content}</pre> : null}
    </details>
  )
}

function ToolStep({ trace, streaming }: { trace: ToolTrace; streaming: boolean }) {
  const { call, result } = trace
  const source = call ?? result
  if (!source) return null

  const name = toolName(source)
  const description = describeTool(call)
  const title = description || name
  const subtitle = description ? name : ''
  const active = streaming && Boolean(call) && !result
  const isError = Boolean(result?.isError)
  const permission = permissionText(call)
  const output = result?.output

  return (
    <details
      className={`wa-trace wa-trace-tool${isError ? ' is-error' : ''}${
        active ? ' is-active' : ''
      }`}
      open={isError}
    >
      <summary className="wa-trace-summary">
        <ProcessIcon
          kind="tool"
          active={active}
          isError={isError}
          hasResult={Boolean(result)}
        />
        <span className="wa-trace-title">{title}</span>
        {subtitle ? <small className="wa-trace-tool-name">{subtitle}</small> : null}
        {active ? <small className="wa-trace-state">执行中</small> : null}
        {isError ? <small className="wa-trace-state is-error">执行出错</small> : null}
      </summary>

      <div className="wa-trace-body">
        {call ? (
          <section>
            <strong className="wa-trace-label">
              调用参数 · {name}
              {permission ? <span>{permission}</span> : null}
            </strong>
            <pre className="wa-trace-code">{formatPayload(call.input ?? {})}</pre>
          </section>
        ) : null}

        {result ? (
          <section>
            <strong className="wa-trace-label">
              {isError ? '错误信息' : '执行结果'}
            </strong>
            <pre className="wa-trace-code">
              {output?.trim()
                ? output
                : isError
                  ? '工具执行失败'
                  : '执行成功（无返回内容）'}
            </pre>
          </section>
        ) : null}
      </div>
    </details>
  )
}

function buildTraceItems(steps: AgentProcessStep[]): TraceItem[] {
  const toolItems = new Map<string, ToolTrace>()
  const items: TraceItem[] = []

  for (const step of steps) {
    if (step.kind === 'status') continue

    if (step.kind === 'thinking') {
      items.push({ type: 'thinking', key: `thinking-${step.id}`, step })
      continue
    }

    const callId = extractCallId(step.id)
    const key = callId ? `tool-${callId}` : `tool-${step.id}`

    if (step.kind === 'tool_call') {
      const existing = toolItems.get(key)
      if (existing) {
        existing.call = step
      } else {
        const trace: ToolTrace = { type: 'tool', key, call: step }
        toolItems.set(key, trace)
        items.push(trace)
      }
      continue
    }

    const existing = toolItems.get(key)
    if (existing) {
      existing.result = step
    } else {
      const unmatched = callId
        ? undefined
        : [...items]
            .reverse()
            .find(
              (item): item is ToolTrace =>
                item.type === 'tool' &&
                !item.result &&
                item.call !== undefined &&
                toolName(item.call) === toolName(step)
            )
      if (unmatched) {
        unmatched.result = step
      } else {
        const trace: ToolTrace = { type: 'tool', key, result: step }
        toolItems.set(key, trace)
        items.push(trace)
      }
    }
  }

  return items
}

function extractCallId(id: string): string | undefined {
  const match = id.match(/^(?:local-)?tool-(?:call|result)-(.+)$/)
  return match?.[1]
}

function toolName(step: AgentProcessStep): string {
  return readableTitle(step.title) || '工具'
}

function readableTitle(title: string): string {
  const normalized = title.trim()
  if (!normalized) return ''
  return (
    normalized
      .replace(/^调用工具[：:]\s*/, '')
      .replace(/^工具(?:完成|失败)[：:]\s*/, '') || normalized
  )
}

function permissionText(step: AgentProcessStep | undefined): string {
  if (!step?.content) return ''
  return step.content.replace(/^权限策略[：:]\s*/, '').trim()
}

function describeTool(step: AgentProcessStep | undefined): string {
  if (!step?.input || typeof step.input !== 'object' || Array.isArray(step.input)) {
    return ''
  }
  const input = step.input as Record<string, JsonValue>
  const description = stringValue(input.description)
  if (description) return description

  const action = stringValue(input.action)
  if (action) {
    const label = pageActionLabel(action)
    if (label) return label
  }

  const command = stringValue(input.command)
  if (command) return `执行命令：${command}`

  const target = stringValue(input.targetId) || stringValue(input.selector)
  if (target) return `操作目标：${target}`

  const query = stringValue(input.query)
  if (query) return `搜索：${query}`

  const path = stringValue(input.path)
  if (path) return `读取文件：${path}`

  const url = stringValue(input.url)
  if (url) return `访问地址：${url}`

  return ''
}

function pageActionLabel(action: string): string {
  const labels: Record<string, string> = {
    browserState: '读取页面状态',
    click: '点击页面元素',
    fill: '填写页面内容',
    select: '选择页面选项',
    scroll: '滚动页面',
    executeJavascript: '执行页面脚本',
    searchTree: '搜索页面元素',
    hover: '悬停页面元素',
    clipboard: '操作剪贴板'
  }
  return labels[action] ?? ''
}

function stringValue(value: JsonValue | undefined): string {
  return typeof value === 'string' ? value.trim() : ''
}

function ProcessIcon({
  kind,
  active = false,
  isError = false,
  hasResult = false
}: {
  kind: 'thinking' | 'tool'
  active?: boolean
  isError?: boolean
  hasResult?: boolean
}) {
  let path: ReactElement
  if (kind === 'thinking') {
    path = (
      <path d="M12 3.5l1.6 3.9 3.9 1.6-3.9 1.6L12 14.5l-1.6-3.9L6.5 9l3.9-1.6L12 3.5z" />
    )
  } else if (isError) {
    path = (
      <>
        <path d="M12 7v5" />
        <path d="M12 15.5h.01" />
      </>
    )
  } else if (active) {
    path = (
      <>
        <circle cx="12" cy="12" r="7" opacity="0.25" />
        <path d="M19 12a7 7 0 0 0-7-7" />
      </>
    )
  } else if (hasResult) {
    path = <path d="M5.5 12.5l4 4 9-9" />
  } else {
    path = (
      <>
        <path d="M5 7l4 3-4 3" />
        <path d="M11 14h7" />
      </>
    )
  }

  return (
    <span className={`wa-trace-icon${active ? ' is-spinning' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        {path}
      </svg>
    </span>
  )
}

function formatPayload(value: JsonValue): string {
  if (typeof value === 'string') return value
  try {
    const text = JSON.stringify(value, null, 2)
    return text.length > 6_000 ? `${text.slice(0, 6_000)}\n…（内容已截断）` : text
  } catch {
    return String(value)
  }
}

function compactPreview(value: string, limit: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, limit)
}
