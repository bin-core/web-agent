import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { MarkdownMessage } from '../src'

describe('MarkdownMessage', () => {
  it('renders GitHub flavored Markdown as readable, safe HTML', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <MarkdownMessage
          content={[
            '# 西湖文章',
            '',
            '- **晨雾**',
            '- [查看详情](https://example.com/west-lake)',
            '- [危险链接](javascript:alert(1))',
            '',
            '| 区域 | 特点 |',
            '| --- | --- |',
            '| 南山 | 安静 |',
            '',
            '```ts',
            'const lake = "西湖"',
            '```',
            '',
            '<script>window.__unsafe = true</script>'
          ].join('\n')}
        />
      )
    })

    expect(container.querySelector('h1')?.textContent).toBe('西湖文章')
    expect(container.querySelector('strong')?.textContent).toBe('晨雾')
    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('https://example.com/west-lake')
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer')
    const links = container.querySelectorAll('a')
    expect(links[1]?.getAttribute('href') || '').not.toContain('javascript:')
    const tableRegion = container.querySelector('.wa-markdown-table')
    expect(tableRegion?.getAttribute('tabindex')).toBe('0')
    expect(tableRegion?.getAttribute('aria-label')).toBe('可横向滚动的表格')
    expect(container.querySelector('table')?.textContent).toContain('南山')
    expect(container.querySelector('pre code')?.textContent).toContain('const lake')
    expect(container.querySelector('script')).toBeNull()

    await act(async () => root.unmount())
  })
})
