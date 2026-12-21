import type { ReactElement } from 'react'
import type { AgentProcessStep, JsonValue } from '@web-agent/plugin-contracts'

export type ProcessTimelineProps = {
  steps: AgentProcessStep[]
  streaming: boolean
}

export function ProcessTimeline({ steps, streaming }: ProcessTimelineProps) {
  if (steps.length === 0) return null

  return (
    <details className="wa-process" open={streaming}>
      <summary className="wa-process-summary">
        <span>执行过程</span>
        <span className="wa-process-count">{steps.length} 步</span>
      </summary>
      <ol className="wa-process-list">
        {steps.map((step) => (
          <ProcessStep key={step.id} step={step} />
        ))}
      </ol>
    </details>
  )
}

function ProcessStep({ step }: { step: AgentProcessStep }) {
  const label = kindLabel(step)
  const title = readableTitle(step)
  const inputPreview = step.input !== undefined ? compactPreview(step.input) : ''
  const outputPreview = step.output ? compactPreview(step.output) : ''
  return (
    <li
      className={`wa-process-step wa-process-${step.kind}${
        step.isError ? ' wa-process-error' : ''
      }`}
    >
      <ProcessIcon step={step} />
      <div className="wa-process-body">
        <div className="wa-process-heading">
          <span className="wa-process-kind">{label}</span>
          <p className="wa-process-title">{title}</p>
        </div>
        {step.content ? <p className="wa-process-content">{step.content}</p> : null}
        {step.input !== undefined ? (
          <details className="wa-process-payload">
            <summary>
              <span className="wa-process-disclosure-label">参数</span>
              {inputPreview ? (
                <span className="wa-process-preview">{inputPreview}</span>
              ) : null}
            </summary>
            <pre>{formatPayload(step.input)}</pre>
          </details>
        ) : null}
        {step.output ? (
          <details className="wa-process-output" open={Boolean(step.isError)}>
            <summary>
              <span className="wa-process-disclosure-label">
                {step.isError ? '错误' : '输出'}
              </span>
              {outputPreview ? (
                <span className="wa-process-preview">{outputPreview}</span>
              ) : null}
            </summary>
            <pre>{step.output}</pre>
          </details>
        ) : null}
      </div>
    </li>
  )
}

function readableTitle(step: AgentProcessStep): string {
  const title = step.title.trim()
  if (step.kind === 'tool_call') {
    return title.replace(/^调用工具[：:]\s*/, '') || title
  }
  if (step.kind === 'tool_result') {
    return title.replace(/^工具(?:完成|失败)[：:]\s*/, '') || title
  }
  return title
}

function kindLabel(step: AgentProcessStep): string {
  switch (step.kind) {
    case 'thinking':
      return '思考'
    case 'tool_call':
      return '工具'
    case 'tool_result':
      return step.isError ? '失败' : '完成'
    default:
      return '状态'
  }
}

function ProcessIcon({ step }: { step: AgentProcessStep }) {
  let path: ReactElement
  switch (step.kind) {
    case 'thinking':
      path = (
        <path d="M12 3.5l1.6 3.9 3.9 1.6-3.9 1.6L12 14.5l-1.6-3.9L6.5 9l3.9-1.6L12 3.5z" />
      )
      break
    case 'tool_call':
      path = (
        <>
          <path d="M5 7l4 3-4 3" />
          <path d="M11 14h7" />
        </>
      )
      break
    case 'tool_result':
      path = step.isError ? (
        <>
          <path d="M12 7v5" />
          <path d="M12 15.5h.01" />
        </>
      ) : (
        <path d="M5.5 12.5l4 4 9-9" />
      )
      break
    default:
      path = (
        <>
          <circle cx="12" cy="12" r="2.2" />
          <path d="M12 4v3M12 17v3M4 12h3M17 12h3" />
        </>
      )
  }
  return (
    <span className="wa-process-icon" aria-hidden="true">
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
    return text.length > 4_000 ? `${text.slice(0, 4_000)}\n…（内容已截断）` : text
  } catch {
    return String(value)
  }
}

function compactPreview(value: JsonValue): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.replace(/\s+/g, ' ').trim().slice(0, 70)
}
