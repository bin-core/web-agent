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
})
