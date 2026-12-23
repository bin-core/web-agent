import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { ProcessTimeline } from '../src'

describe('ProcessTimeline', () => {
  it('renders compact trace lines and pairs a tool call with its result', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <ProcessTimeline
          streaming={false}
          steps={[
            {
              id: 'thinking-1',
              kind: 'thinking',
              title: '模型思考',
              content: '模型开始分析任务',
              createdAt: '2026-12-16T00:00:00.000Z'
            },
            {
              id: 'tool-call-call_1',
              kind: 'tool_call',
              title: '调用工具：web_agent / ui.apply_patch',
              content: '权限策略：allow',
              input: {
                targetId: 'article.title',
                value: '西湖'
              },
              createdAt: '2026-12-16T00:00:01.000Z'
            },
            {
              id: 'tool-result-call_1',
              kind: 'tool_result',
              title: '工具完成：web_agent / ui.apply_patch',
              output: '{"success":true}',
              isError: false,
              createdAt: '2026-12-16T00:00:02.000Z'
            }
          ]}
        />
      )
    })

    const traces = container.querySelectorAll('details.wa-trace')
    expect(traces).toHaveLength(2)
    expect(container.querySelector('.wa-process')).toBeNull()
    expect(container.querySelectorAll('details details')).toHaveLength(0)
    expect(container.textContent).toContain('模型开始分析任务')

    const toolTrace = container.querySelector<HTMLDetailsElement>('.wa-trace-tool')
    expect(toolTrace?.open).toBe(false)
    expect(toolTrace?.textContent).toContain('操作目标：article.title')
    expect(toolTrace?.textContent).toContain('web_agent / ui.apply_patch')
    expect(toolTrace?.textContent).toContain('allow')
    expect(toolTrace?.querySelectorAll('pre')).toHaveLength(2)
    expect(toolTrace?.querySelectorAll('pre')[0]?.textContent).toContain('article.title')
    expect(toolTrace?.querySelectorAll('pre')[1]?.textContent).toBe('{"success":true}')

    await act(async () => root.unmount())
  })

  it('shows an unfinished tool as active and opens failed results', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <ProcessTimeline
          streaming
          steps={[
            {
              id: 'tool-call-call_2',
              kind: 'tool_call',
              title: '调用工具：web_agent / page-agent-tool',
              input: { action: 'browserState' },
              createdAt: '2026-12-16T00:00:01.000Z'
            },
            {
              id: 'tool-call-call_3',
              kind: 'tool_call',
              title: '调用工具：web_agent / ui.apply_patch',
              input: { targetId: 'article.body' },
              createdAt: '2026-12-16T00:00:02.000Z'
            },
            {
              id: 'tool-result-call_3',
              kind: 'tool_result',
              title: '工具失败：web_agent / ui.apply_patch',
              output: 'CLIENT_KEY_NOT_FOUND',
              isError: true,
              createdAt: '2026-12-16T00:00:03.000Z'
            }
          ]}
        />
      )
    })

    const active = container.querySelector<HTMLDetailsElement>('.wa-trace-tool.is-active')
    expect(active?.textContent).toContain('读取页面状态')
    expect(active?.textContent).toContain('执行中')

    const failed = container.querySelector<HTMLDetailsElement>('.wa-trace-tool.is-error')
    expect(failed?.open).toBe(true)
    expect(failed?.textContent).toContain('执行出错')
    expect(failed?.textContent).toContain('CLIENT_KEY_NOT_FOUND')

    await act(async () => root.unmount())
  })
})
