import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { ProcessTimeline } from '../src'

describe('ProcessTimeline', () => {
  it('shows thinking, tool input and tool output while a run is streaming', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <ProcessTimeline
          streaming
          steps={[
            {
              id: 'thinking-1',
              kind: 'thinking',
              title: '模型思考',
              content: '模型开始分析任务',
              createdAt: '2026-12-16T00:00:00.000Z'
            },
            {
              id: 'call-1',
              kind: 'tool_call',
              title: '调用工具：web_agent / ui.apply_patch',
              input: {
                targetId: 'article.title',
                value: '西湖'
              },
              createdAt: '2026-12-16T00:00:01.000Z'
            },
            {
              id: 'result-1',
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

    const details = container.querySelector('details.wa-process')
    expect(details?.hasAttribute('open')).toBe(true)
    expect(container.querySelectorAll('.wa-process-step')).toHaveLength(3)
    expect(container.textContent).toContain('模型开始分析任务')
    expect(container.textContent).toContain('article.title')
    expect(
      [...container.querySelectorAll('.wa-process-kind')].map((node) => node.textContent)
    ).toEqual(['思考', '工具', '完成'])
    expect(
      [...container.querySelectorAll('.wa-process-title')].map((node) => node.textContent)
    ).toEqual(['模型思考', 'web_agent / ui.apply_patch', 'web_agent / ui.apply_patch'])
    expect(container.querySelector('.wa-process-output pre')?.textContent).toBe(
      '{"success":true}'
    )

    await act(async () => root.unmount())
  })
})
