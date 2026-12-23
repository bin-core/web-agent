import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRichTextTools } from '../src/local-tools/rich-text-tools'

const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand')
const originalQueryCommandState = Object.getOwnPropertyDescriptor(
  document,
  'queryCommandState'
)
const originalQueryCommandValue = Object.getOwnPropertyDescriptor(
  document,
  'queryCommandValue'
)

afterEach(() => {
  document.body.innerHTML = ''
  restoreProperty('execCommand', originalExecCommand)
  restoreProperty('queryCommandState', originalQueryCommandState)
  restoreProperty('queryCommandValue', originalQueryCommandValue)
})

describe('generic rich text tools', () => {
  it('discovers a contenteditable editor and selects text with a browser Range', async () => {
    document.body.innerHTML = `
      <div id="article-body" contenteditable="true">
        <p>第一段文字</p>
        <p>清晨的湖面浮着薄雾</p>
        <p>这里是另一段</p>
      </div>
    `
    const tools = toolMap()

    const listed = await tools['rich_text.list_editors']!.execute(
      {},
      new AbortController().signal
    )
    expect(listed.ok).toBe(true)
    expect(listed.content).toEqual([
      expect.objectContaining({
        editorId: 'article-body',
        paragraphCount: 3,
        capabilities: expect.objectContaining({
          selection: true,
          domRange: true
        })
      })
    ])

    const selected = await tools['rich_text.select_text']!.execute(
      {
        editorId: 'article-body',
        paragraph: 2,
        text: '清晨'
      },
      new AbortController().signal
    )

    expect(selected.ok).toBe(true)
    expect(window.getSelection()?.toString()).toBe('清晨')
    expect(selected.content).toEqual(
      expect.objectContaining({
        editorId: 'article-body',
        paragraph: 2,
        text: '清晨'
      })
    )
  })

  it('uses browser editing commands to format the selected text range', async () => {
    document.body.innerHTML = `
      <div id="article-body" contenteditable="true">
        <p>第一段文字</p>
        <p>清晨的湖面浮着薄雾</p>
      </div>
    `
    const execCommand = vi.fn(() => true)
    defineDocumentCommand('execCommand', execCommand)
    defineDocumentCommand('queryCommandState', () => false)
    defineDocumentCommand('queryCommandValue', () => 'rgb(0, 0, 0)')
    const tool = toolMap()['rich_text.format']!

    const result = await tool.execute(
      {
        paragraph: 2,
        text: '清晨',
        marks: {
          bold: true,
          color: '#e5484d'
        }
      },
      new AbortController().signal
    )

    expect(result.ok).toBe(true)
    expect(execCommand).toHaveBeenCalledWith('bold', false)
    expect(execCommand).toHaveBeenCalledWith('foreColor', false, 'rgb(229, 72, 77)')
    expect(window.getSelection()?.toString()).toBe('清晨')
    expect(result.content).toEqual(
      expect.objectContaining({
        paragraph: 2,
        text: '清晨',
        method: 'execCommand'
      })
    )
  })

  it('falls back to DOM Range wrapping when execCommand is unavailable', async () => {
    document.body.innerHTML = `
      <div id="article-body" contenteditable="true">
        <p>第一段文字</p>
        <p>清晨的湖面浮着薄雾</p>
      </div>
    `
    defineDocumentCommand('execCommand', undefined)
    const tool = toolMap()['rich_text.format']!

    const result = await tool.execute(
      {
        paragraph: 2,
        text: '清晨',
        marks: {
          bold: true,
          color: '#e5484d'
        }
      },
      new AbortController().signal
    )

    const html = document.querySelector('#article-body p:nth-child(2)')?.innerHTML
    expect(result.ok).toBe(true)
    expect(result.content).toEqual(
      expect.objectContaining({
        method: 'domRange',
        changed: true
      })
    )
    expect(html).toContain('<strong>清晨</strong>')
    expect(html).toContain('color:')
  })
})

function toolMap() {
  return Object.fromEntries(createRichTextTools().map((tool) => [tool.name, tool]))
}

function defineDocumentCommand(name: string, value: unknown): void {
  Object.defineProperty(document, name, {
    configurable: true,
    value
  })
}

function restoreProperty(name: string, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) Object.defineProperty(document, name, descriptor)
  else Reflect.deleteProperty(document, name)
}
