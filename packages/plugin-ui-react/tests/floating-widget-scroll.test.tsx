import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import type { PluginRuntime } from '@web-agent/plugin-core'
import type { RuntimeSnapshot } from '@web-agent/plugin-core'
import { FloatingWidget } from '../src'

function createRuntime(initial: RuntimeSnapshot) {
  let snapshot = initial
  const listeners = new Set<() => void>()
  const runtime = {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    close: vi.fn(),
    open: vi.fn(),
    sendMessage: vi.fn(),
    cancel: vi.fn()
  } as unknown as PluginRuntime

  return {
    runtime,
    publish(patch: Partial<RuntimeSnapshot>) {
      snapshot = { ...snapshot, ...patch }
      for (const listener of listeners) listener()
    }
  }
}

describe('FloatingWidget message following', () => {
  it('follows streaming output and offers resume after the user scrolls up', async () => {
    const initial: RuntimeSnapshot = {
      status: 'ready',
      isOpen: true,
      isDestroyed: false,
      messages: [
        {
          id: 'assistant-1',
          runId: 'run-1',
          role: 'assistant',
          content: '正在输出',
          status: 'streaming',
          process: []
        }
      ],
      activeRunId: 'run-1',
      capabilityVersion: '1',
      degraded: false,
      lastError: undefined,
      progressMessage: '模型正在生成'
    }
    const { runtime, publish } = createRuntime(initial)
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<FloatingWidget runtime={runtime} />)
    })

    const messages = container.querySelector<HTMLElement>('.wa-messages')
    expect(messages).not.toBeNull()
    if (!messages) return
    Object.defineProperty(messages, 'scrollHeight', {
      configurable: true,
      value: 600
    })
    Object.defineProperty(messages, 'clientHeight', {
      configurable: true,
      value: 200
    })
    messages.scrollTo = vi.fn(({ top }: ScrollToOptions) => {
      messages.scrollTop = Number(top)
    }) as typeof messages.scrollTo

    await act(async () => {
      publish({
        messages: [
          {
            ...initial.messages[0]!,
            content: '正在输出更多内容'
          }
        ]
      })
    })
    expect(messages.scrollTop).toBe(600)

    await act(async () => {
      messages.scrollTop = 100
      messages.dispatchEvent(new Event('scroll'))
    })
    const followButton = container.querySelector<HTMLButtonElement>('.wa-follow-button')
    expect(followButton?.textContent).toContain('恢复跟随')

    await act(async () => {
      publish({
        messages: [
          {
            ...initial.messages[0]!,
            content: '用户查看历史时继续输出'
          }
        ]
      })
    })
    expect(messages.scrollTop).toBe(100)
    expect(container.querySelector('.wa-follow-button')).not.toBeNull()

    await act(async () => {
      followButton?.click()
    })
    expect(messages.scrollTop).toBe(600)
    expect(container.querySelector('.wa-follow-button')).toBeNull()

    await act(async () => root.unmount())
  })

  it('keeps the panel mounted and preserves expanded and scroll state when collapsed', async () => {
    const initial: RuntimeSnapshot = {
      status: 'ready',
      isOpen: true,
      isDestroyed: false,
      messages: [
        {
          id: 'assistant-running',
          runId: 'run-1',
          role: 'assistant',
          content: '已完成',
          status: 'complete',
          process: [
            {
              id: 'tool-call-call_1',
              kind: 'tool_call',
              title: '调用工具：web_agent / page-agent-tool',
              input: { action: 'browserState' },
              createdAt: '2026-12-16T00:00:01.000Z'
            },
            {
              id: 'tool-result-call_1',
              kind: 'tool_result',
              title: '工具完成：web_agent / page-agent-tool',
              output: '{"ok":true}',
              createdAt: '2026-12-16T00:00:02.000Z'
            }
          ]
        }
      ],
      activeRunId: undefined,
      capabilityVersion: '1',
      degraded: false,
      lastError: undefined,
      progressMessage: undefined
    }
    const { runtime, publish } = createRuntime(initial)
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<FloatingWidget runtime={runtime} />)
    })

    const panel = container.querySelector<HTMLElement>('.wa-panel')
    const trace = container.querySelector<HTMLDetailsElement>('.wa-trace-tool')
    expect(panel).not.toBeNull()
    expect(trace).not.toBeNull()
    if (!panel || !trace) return
    trace.open = true

    const messages = container.querySelector<HTMLElement>('.wa-messages')
    expect(messages).not.toBeNull()
    if (!messages) return
    Object.defineProperty(messages, 'scrollHeight', { configurable: true, value: 600 })
    Object.defineProperty(messages, 'clientHeight', { configurable: true, value: 200 })
    messages.scrollTop = 120
    await act(async () => {
      messages.dispatchEvent(new Event('scroll'))
    })
    expect(container.querySelector('.wa-follow-button')).not.toBeNull()

    await act(async () => {
      publish({ isOpen: false })
    })
    expect(container.querySelector('.wa-panel')).toBe(panel)
    expect(panel.hidden).toBe(true)
    expect(trace.open).toBe(true)
    expect(messages.scrollTop).toBe(120)
    expect(container.textContent).toContain('已完成')

    await act(async () => {
      publish({ isOpen: true })
    })
    expect(panel.hidden).toBe(false)
    expect(trace.open).toBe(true)
    expect(messages.scrollTop).toBe(120)
    expect(container.querySelector('.wa-follow-button')).not.toBeNull()

    await act(async () => root.unmount())
  })

  it('shows live progress while streaming and a dedicated error state after failure', async () => {
    const assistant = {
      id: 'assistant-progress',
      runId: 'run-progress',
      role: 'assistant' as const,
      content: '',
      status: 'streaming' as const,
      process: [
        {
          id: 'tool-call-call_1',
          kind: 'tool_call' as const,
          title: '调用工具：web_agent / page-agent-tool',
          input: { action: 'browserState' },
          createdAt: '2026-12-16T00:00:01.000Z'
        }
      ]
    }
    const { runtime, publish } = createRuntime({
      status: 'ready',
      isOpen: true,
      isDestroyed: false,
      messages: [assistant],
      activeRunId: 'run-progress',
      capabilityVersion: '1',
      degraded: false,
      lastError: undefined,
      progressMessage: '模型正在思考'
    })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<FloatingWidget runtime={runtime} />)
    })

    expect(container.querySelector('.wa-status')?.getAttribute('data-status')).toBe(
      'running'
    )
    expect(container.querySelector('.wa-progress-shimmer')?.textContent).toBe(
      '模型正在思考'
    )
    expect(container.querySelector('.wa-elapsed')?.textContent).toContain('已用')

    await act(async () => {
      publish({
        messages: [
          {
            ...assistant,
            content: 'Cloud Agent Session 准备失败',
            status: 'error'
          }
        ],
        activeRunId: undefined,
        progressMessage: undefined,
        lastError: 'Cloud Agent Session 准备失败'
      })
    })

    expect(container.querySelector('.wa-live-progress')).toBeNull()
    expect(container.querySelector('.wa-message-error-line')?.textContent).toContain(
      'Cloud Agent Session 准备失败'
    )

    await act(async () => root.unmount())
  })
})
