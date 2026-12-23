import type {
  JsonValue,
  LocalToolDefinition,
  LocalToolResult
} from '@web-agent/plugin-contracts'

type MarkPatch = {
  bold?: boolean | undefined
  italic?: boolean | undefined
  underline?: boolean | undefined
  strike?: boolean | undefined
  color?: string | undefined
}

type RangeMatch = {
  editor: Element
  editorId: string
  range: Range
  paragraph: number
  text: string
}

const editorIds = new WeakMap<Element, string>()
let editorSequence = 0

const BLOCK_SELECTOR = 'p,h1,h2,h3,h4,h5,h6,li,pre,blockquote,td,th,div'
const SKIPPED_TEXT_PARENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'])

export function createRichTextTools(): LocalToolDefinition[] {
  return [
    {
      name: 'rich_text.list_editors',
      description:
        'List rich text editable areas on the current page, including ordinary contenteditable elements, rich text editors and same-origin editor iframes.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      policy: 'read',
      execute: async (): Promise<LocalToolResult> => ({
        ok: true,
        content: discoverEditors().map(toEditorInfo) as unknown as JsonValue
      })
    },
    {
      name: 'rich_text.select_text',
      description:
        'Select a text range inside a rich text editor using the browser Selection and Range APIs. No mouse drag is required. Use paragraph (1-based) and text to identify the range.',
      inputSchema: {
        type: 'object',
        properties: {
          editorId: {
            type: 'string',
            description: 'Optional editor ID returned by rich_text.list_editors.'
          },
          paragraph: {
            type: 'integer',
            minimum: 1,
            description:
              'Optional 1-based text block or paragraph number inside the editor.'
          },
          text: {
            type: 'string',
            description: 'Exact text to locate and select.'
          },
          occurrence: {
            type: 'integer',
            minimum: 1,
            default: 1,
            description: 'Which matching occurrence to select.'
          }
        },
        required: ['text'],
        additionalProperties: false
      },
      policy: 'read',
      execute: async (input): Promise<LocalToolResult> => {
        const target = parseTextTarget(input)
        if (!target.ok) return { ok: false, error: target.error }
        const match = resolveRange(target.value)
        if (!match.ok) return { ok: false, error: match.error }
        selectRange(match.value)
        return {
          ok: true,
          content: {
            editorId: match.value.editorId,
            paragraph: match.value.paragraph,
            text: match.value.range.toString(),
            from: describeBoundary(
              match.value.range.startContainer,
              match.value.range.startOffset
            ),
            to: describeBoundary(
              match.value.range.endContainer,
              match.value.range.endOffset
            )
          } as unknown as JsonValue
        }
      }
    },
    {
      name: 'rich_text.format',
      description:
        'Format an existing text range in any rich text editor. This tool locates the target DOM text, selects it with browser Selection/Range APIs and applies bold, italic, underline, strike and color without mouse dragging. Prefer this over page-agent-tool.fill when only part of the text should be formatted.',
      inputSchema: {
        type: 'object',
        properties: {
          editorId: {
            type: 'string',
            description: 'Optional editor ID returned by rich_text.list_editors.'
          },
          paragraph: {
            type: 'integer',
            minimum: 1,
            description:
              'Optional 1-based text block or paragraph number inside the editor.'
          },
          text: {
            type: 'string',
            description: 'Exact text to locate, select and format.'
          },
          occurrence: {
            type: 'integer',
            minimum: 1,
            default: 1,
            description: 'Which matching occurrence to format.'
          },
          marks: {
            type: 'object',
            description: 'Text formats to apply.',
            properties: {
              bold: { type: 'boolean' },
              italic: { type: 'boolean' },
              underline: { type: 'boolean' },
              strike: { type: 'boolean' },
              color: {
                type: 'string',
                description: 'CSS color such as #e5484d, red or rgb(229, 72, 77).'
              }
            },
            additionalProperties: false
          }
        },
        required: ['text', 'marks'],
        additionalProperties: false
      },
      policy: 'write',
      execute: async (input): Promise<LocalToolResult> => {
        const target = parseTextTarget(input)
        if (!target.ok) return { ok: false, error: target.error }
        const marks = parseMarks(input, target.value.editor.ownerDocument)
        if (!marks.ok) return { ok: false, error: marks.error }
        const match = resolveRange(target.value)
        if (!match.ok) return { ok: false, error: match.error }

        selectRange(match.value)
        const outcome = await applyMarks(match.value, marks.value)
        if (!outcome.ok) return { ok: false, error: outcome.error }

        const refreshed = findTextRange(
          match.value.editor,
          target.value.text,
          target.value.paragraph,
          target.value.occurrence
        )
        if (refreshed) selectRange(refreshed)

        return {
          ok: true,
          content: {
            editorId: match.value.editorId,
            paragraph: refreshed?.paragraph ?? match.value.paragraph,
            text: target.value.text,
            selectedText: (refreshed?.range ?? match.value.range).toString(),
            applied: outcome.applied,
            method: outcome.method,
            changed: outcome.changed,
            ...(outcome.warning ? { warning: outcome.warning } : {})
          } as unknown as JsonValue
        }
      }
    }
  ]
}

function parseTextTarget(input: JsonValue):
  | {
      ok: true
      value: {
        editor: Element
        editorId: string
        paragraph: number | undefined
        text: string
        occurrence: number
      }
    }
  | { ok: false; error: string } {
  if (!isRecord(input)) return { ok: false, error: '参数必须是对象' }
  const text = readString(input.text)
  if (!text) return { ok: false, error: 'text 不能为空' }
  const paragraph = readPositiveInteger(input.paragraph)
  const occurrence = readPositiveInteger(input.occurrence) ?? 1
  const editorResult = resolveEditor(readString(input.editorId) || undefined)
  if (!editorResult.ok) return editorResult

  return {
    ok: true,
    value: {
      editor: editorResult.value,
      editorId: getEditorId(editorResult.value),
      paragraph,
      text,
      occurrence
    }
  }
}

function parseMarks(
  input: JsonValue,
  doc: Document
): { ok: true; value: MarkPatch } | { ok: false; error: string } {
  if (!isRecord(input) || !isRecord(input.marks)) {
    return { ok: false, error: 'marks 必须是对象' }
  }
  const raw = input.marks
  const marks: MarkPatch = {
    bold: readBoolean(raw.bold),
    italic: readBoolean(raw.italic),
    underline: readBoolean(raw.underline),
    strike: readBoolean(raw.strike)
  }
  const rawColor = readString(raw.color)
  if (rawColor) {
    const color = normalizeCssColor(doc, rawColor)
    if (!color) return { ok: false, error: `不支持的颜色值：${rawColor}` }
    marks.color = color
  }
  if (
    marks.bold === undefined &&
    marks.italic === undefined &&
    marks.underline === undefined &&
    marks.strike === undefined &&
    !marks.color
  ) {
    return { ok: false, error: 'marks 至少需要指定一种格式' }
  }
  return { ok: true, value: marks }
}

function resolveRange(
  target: Extract<ReturnType<typeof parseTextTarget>, { ok: true }>['value']
): { ok: true; value: RangeMatch } | { ok: false; error: string } {
  const match = findTextRange(
    target.editor,
    target.text,
    target.paragraph,
    target.occurrence
  )
  if (!match) {
    const location = target.paragraph
      ? `第 ${target.paragraph} 段`
      : `全文第 ${target.occurrence} 次出现位置`
    return { ok: false, error: `未在${location}找到文本“${target.text}”` }
  }
  return {
    ok: true,
    value: {
      ...match,
      editor: target.editor,
      editorId: target.editorId
    }
  }
}

function resolveEditor(
  editorId: string | undefined
): { ok: true; value: Element } | { ok: false; error: string } {
  const editors = discoverEditors()
  if (editorId) {
    const exact = editors.find(
      (editor) =>
        getEditorId(editor) === editorId || editor.getAttribute('id') === editorId
    )
    if (exact) return { ok: true, value: exact }
    return { ok: false, error: `未找到富文本编辑器：${editorId}` }
  }
  if (editors.length === 1) return { ok: true, value: editors[0]! }

  const active = document.activeElement
  if (active) {
    const containing = editors.find(
      (editor) => editor === active || editor.contains(active)
    )
    if (containing) return { ok: true, value: containing }
  }

  const visible = editors.filter(isVisible)
  if (visible.length === 1) return { ok: true, value: visible[0]! }
  if (visible.length === 0 && editors.length === 0) {
    return { ok: false, error: '当前页面没有可操作的富文本编辑器' }
  }
  const ids = (visible.length > 0 ? visible : editors).map(getEditorId).join('、')
  return {
    ok: false,
    error: `当前页面存在多个富文本编辑器，请先调用 rich_text.list_editors 并指定 editorId（${ids}）`
  }
}

function discoverEditors(): Element[] {
  const result: Element[] = []
  const visitedDocuments = new Set<Document>()

  const visitDocument = (doc: Document, depth: number) => {
    if (!doc.body || visitedDocuments.has(doc) || depth > 3) return
    visitedDocuments.add(doc)
    if (doc.designMode === 'on' && !isEditableRoot(doc.body)) result.push(doc.body)
    visitChildren(doc.body, doc, depth)
  }

  const visitChildren = (container: ParentNode, doc: Document, depth: number) => {
    for (const child of Array.from(container.children ?? [])) {
      if (child.nodeType !== 1) continue
      const element = child as Element
      if (element.matches('[data-web-agent-host]')) continue
      if (isEditableRoot(element)) {
        result.push(element)
        continue
      }

      if (element.shadowRoot) visitChildren(element.shadowRoot, doc, depth)
      if (element.tagName === 'IFRAME') {
        try {
          const frameDocument = (element as HTMLIFrameElement).contentDocument
          if (frameDocument) visitDocument(frameDocument, depth + 1)
        } catch {
          // Ignore cross-origin frames.
        }
      }
      visitChildren(element, doc, depth)
    }
  }

  visitDocument(document, 0)
  return [...new Set(result)]
}

function isEditableRoot(element: Element): boolean {
  const value = element.getAttribute('contenteditable')
  return value === '' || value === 'true' || value === 'plaintext-only'
}

function getEditorId(element: Element): string {
  const explicit = element.getAttribute('id')?.trim()
  if (explicit) return explicit
  let generated = editorIds.get(element)
  if (!generated) {
    editorSequence += 1
    generated = `rich-editor-${editorSequence}`
    editorIds.set(element, generated)
  }
  return generated
}

function toEditorInfo(editor: Element) {
  const label =
    readString(editor.getAttribute('aria-label')) ||
    readString(editor.getAttribute('data-placeholder')) ||
    readString(editor.getAttribute('placeholder')) ||
    getEditorId(editor)
  return {
    editorId: getEditorId(editor),
    label,
    tagName: editor.tagName.toLowerCase(),
    visible: isVisible(editor),
    paragraphCount: collectBlocks(editor).length,
    preview: compactText(editor.textContent ?? '', 120),
    inIframe: editor.ownerDocument !== document,
    capabilities: {
      selection: true,
      domRange: true,
      bold: supportsCommand(editor.ownerDocument, 'bold'),
      italic: supportsCommand(editor.ownerDocument, 'italic'),
      underline: supportsCommand(editor.ownerDocument, 'underline'),
      strike: supportsCommand(editor.ownerDocument, 'strikeThrough'),
      color: supportsCommand(editor.ownerDocument, 'foreColor')
    }
  }
}

function findTextRange(
  editor: Element,
  query: string,
  paragraph: number | undefined,
  occurrence: number
):
  | {
      editor: Element
      editorId: string
      range: Range
      paragraph: number
      text: string
    }
  | undefined {
  const blocks = collectBlocks(editor)
  let globalOccurrence = 0
  for (let index = 0; index < blocks.length; index += 1) {
    const paragraphNumber = index + 1
    if (paragraph !== undefined && paragraphNumber !== paragraph) continue
    const block = blocks[index]!
    const textNodes = collectBlockTextNodes(block)
    const content = textNodes.map((node) => node.nodeValue ?? '').join('')
    const occurrences = findOccurrences(content, query)
    for (let hitIndex = 0; hitIndex < occurrences.length; hitIndex += 1) {
      globalOccurrence += 1
      const matched =
        paragraph !== undefined
          ? hitIndex + 1 === occurrence
          : globalOccurrence === occurrence
      if (!matched) continue
      const match = occurrences[hitIndex]!
      const range = createDomRange(block.ownerDocument, textNodes, match.start, match.end)
      if (!range) continue
      return {
        editor,
        editorId: getEditorId(editor),
        range,
        paragraph: paragraphNumber,
        text: content.slice(match.start, match.end)
      }
    }
  }
  return undefined
}

function collectBlocks(editor: Element): Element[] {
  const candidates = Array.from(editor.querySelectorAll(BLOCK_SELECTOR)).filter(
    (element) =>
      !SKIPPED_TEXT_PARENTS.has(element.tagName) &&
      !element.querySelector(BLOCK_SELECTOR) &&
      Boolean(element.textContent?.trim())
  )
  if (candidates.length > 0) return candidates
  return editor.textContent?.trim() ? [editor] : []
}

function collectBlockTextNodes(block: Element): Text[] {
  const result: Text[] = []
  const doc = block.ownerDocument
  const walker = doc.createTreeWalker(block, 4)
  let current = walker.nextNode()
  while (current) {
    if (current.nodeType === 3) {
      const parentTag = current.parentElement?.tagName
      if ((!parentTag || !SKIPPED_TEXT_PARENTS.has(parentTag)) && current.nodeValue) {
        result.push(current as Text)
      }
    }
    current = walker.nextNode()
  }
  return result
}

function findOccurrences(
  content: string,
  query: string
): Array<{ start: number; end: number }> {
  const exact = scanOccurrences(content, query)
  if (exact.length > 0) return exact

  const normalized: string[] = []
  const map: number[] = []
  let pendingSpace = -1
  for (let index = 0; index < content.length; index += 1) {
    const char = content[index]!
    if (/\s/.test(char)) {
      if (normalized.length > 0 && pendingSpace < 0) pendingSpace = index
      continue
    }
    if (pendingSpace >= 0) {
      normalized.push(' ')
      map.push(pendingSpace)
      pendingSpace = -1
    }
    normalized.push(char)
    map.push(index)
  }
  const normalizedText = normalized.join('').trim()
  const normalizedQuery = query.replace(/\s+/g, ' ').trim()
  return scanOccurrences(normalizedText, normalizedQuery).map((item) => ({
    start: map[item.start] ?? 0,
    end: (map[item.end - 1] ?? content.length - 1) + 1
  }))
}

function scanOccurrences(
  content: string,
  query: string
): Array<{ start: number; end: number }> {
  const result: Array<{ start: number; end: number }> = []
  if (!query) return result
  let cursor = 0
  while (cursor <= content.length) {
    const index = content.indexOf(query, cursor)
    if (index < 0) break
    result.push({ start: index, end: index + query.length })
    cursor = index + Math.max(1, query.length)
  }
  return result
}

function createDomRange(
  doc: Document,
  textNodes: Text[],
  start: number,
  end: number
): Range | undefined {
  const startPoint = locateTextPoint(textNodes, start)
  const endPoint = locateTextPoint(textNodes, end)
  if (!startPoint || !endPoint) return undefined
  const range = doc.createRange()
  range.setStart(startPoint.node, startPoint.offset)
  range.setEnd(endPoint.node, endPoint.offset)
  return range
}

function locateTextPoint(
  textNodes: Text[],
  offset: number
): { node: Text; offset: number } | undefined {
  let cursor = 0
  for (const node of textNodes) {
    const length = node.nodeValue?.length ?? 0
    if (offset >= cursor && offset <= cursor + length) {
      return { node, offset: offset - cursor }
    }
    cursor += length
  }
  const last = textNodes.at(-1)
  return last ? { node: last, offset: last.nodeValue?.length ?? 0 } : undefined
}

function selectRange(match: RangeMatch): void {
  const doc = match.editor.ownerDocument
  const view = doc.defaultView
  const frame = view?.frameElement
  if (frame && frame.tagName === 'IFRAME') {
    ;(frame as HTMLIFrameElement).focus({ preventScroll: true })
  }
  const editable = match.editor as HTMLElement
  editable.focus?.({ preventScroll: true })
  const selection = view?.getSelection()
  if (!selection) return
  selection.removeAllRanges()
  selection.addRange(match.range)
  doc.dispatchEvent(new Event('selectionchange'))
}

async function applyMarks(
  match: RangeMatch,
  marks: MarkPatch
): Promise<
  | {
      ok: true
      applied: string[]
      method: 'execCommand' | 'domRange'
      changed: boolean
      warning?: string
    }
  | { ok: false; error: string }
> {
  const doc = match.editor.ownerDocument
  const commandEntries: Array<{
    key: keyof Omit<MarkPatch, 'color'>
    command: string
    desired: boolean
  }> = []
  const booleanMarks: Array<{
    key: keyof Omit<MarkPatch, 'color'>
    command: string
  }> = [
    { key: 'bold', command: 'bold' },
    { key: 'italic', command: 'italic' },
    { key: 'underline', command: 'underline' },
    { key: 'strike', command: 'strikeThrough' }
  ]
  for (const item of booleanMarks) {
    const desired = marks[item.key]
    if (desired !== undefined) {
      commandEntries.push({ ...item, desired })
    }
  }

  const execCommand =
    typeof doc.execCommand === 'function' ? doc.execCommand.bind(doc) : undefined
  if (!execCommand) {
    return applyMarksWithDomRange(match, marks)
  }

  const before = match.editor.innerHTML
  const applied: string[] = []
  let executedCount = 0

  for (const entry of commandEntries) {
    const current = queryCommandState(doc, entry.command)
    if (current === entry.desired) {
      applied.push(`${entry.key}=${entry.desired}`)
      continue
    }
    setStyleWithCss(doc, false)
    execCommand(entry.command, false)
    executedCount += 1
    applied.push(`${entry.key}=${entry.desired}`)
  }

  if (marks.color) {
    setStyleWithCss(doc, true)
    const currentColor = queryCommandValue(doc, 'foreColor')
    const normalizedCurrent = normalizeCssColor(doc, currentColor ?? '')
    const normalizedTarget = normalizeCssColor(doc, marks.color)
    if (normalizedCurrent && normalizedCurrent === normalizedTarget) {
      applied.push(`color=${marks.color}`)
    } else {
      execCommand('foreColor', false, marks.color)
      executedCount += 1
      applied.push(`color=${marks.color}`)
    }
    setStyleWithCss(doc, false)
  }

  if (executedCount === 0) {
    return { ok: true, applied, method: 'execCommand', changed: false }
  }

  await nextTick()
  const changed = match.editor.innerHTML !== before
  return {
    ok: true,
    applied,
    method: 'execCommand',
    changed,
    ...(changed
      ? {}
      : {
          warning:
            '已发送浏览器编辑命令，但当前编辑器没有同步 DOM 变化，可能需要该编辑器的专用适配器'
        })
  }
}

function applyMarksWithDomRange(
  match: RangeMatch,
  marks: MarkPatch
):
  | {
      ok: true
      applied: string[]
      method: 'domRange'
      changed: boolean
    }
  | { ok: false; error: string } {
  const removals = [
    marks.bold === false,
    marks.italic === false,
    marks.underline === false,
    marks.strike === false
  ]
  if (removals.some(Boolean)) {
    return {
      ok: false,
      error:
        '当前浏览器不支持命令式取消格式，请使用支持 execCommand 的浏览器或编辑器适配器'
    }
  }

  const additions: Array<{ tag: string; color?: string; name: string }> = []
  if (marks.bold) additions.push({ tag: 'strong', name: 'bold' })
  if (marks.italic) additions.push({ tag: 'em', name: 'italic' })
  if (marks.underline) additions.push({ tag: 'u', name: 'underline' })
  if (marks.strike) additions.push({ tag: 's', name: 'strike' })
  if (marks.color) {
    additions.push({ tag: 'span', color: marks.color, name: `color=${marks.color}` })
  }
  if (additions.length === 0) {
    return { ok: true, applied: [], method: 'domRange', changed: false }
  }

  const doc = match.editor.ownerDocument
  const range = match.range
  let content: Node = range.extractContents()
  for (const addition of additions) {
    const wrapper = doc.createElement(addition.tag)
    if (addition.color) {
      ;(wrapper as HTMLElement).style.color = addition.color
    }
    wrapper.append(content)
    content = wrapper
  }
  range.insertNode(content)

  const appliedRange = doc.createRange()
  appliedRange.selectNodeContents(content)
  const selection = doc.defaultView?.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(appliedRange)
  match.editor.dispatchEvent(new Event('input', { bubbles: true }))
  doc.dispatchEvent(new Event('selectionchange'))

  return {
    ok: true,
    applied: additions.map((item) => item.name),
    method: 'domRange',
    changed: true
  }
}

function queryCommandState(doc: Document, command: string): boolean | undefined {
  try {
    return typeof doc.queryCommandState === 'function'
      ? doc.queryCommandState(command)
      : undefined
  } catch {
    return undefined
  }
}

function queryCommandValue(doc: Document, command: string): string | undefined {
  try {
    return typeof doc.queryCommandValue === 'function'
      ? doc.queryCommandValue(command)
      : undefined
  } catch {
    return undefined
  }
}

function supportsCommand(doc: Document, command: string): boolean {
  try {
    return typeof doc.queryCommandSupported === 'function'
      ? doc.queryCommandSupported(command)
      : true
  } catch {
    return true
  }
}

function setStyleWithCss(doc: Document, enabled: boolean): void {
  if (typeof doc.execCommand !== 'function') return
  try {
    doc.execCommand('styleWithCSS', false, enabled ? 'true' : 'false')
  } catch {
    // Optional browser editing command.
  }
}

function normalizeCssColor(doc: Document, value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (!/^(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|hsl)a?\([\d\s.,%]+\))$/i.test(trimmed)) {
    return undefined
  }
  const view = doc.defaultView
  if (!view) return trimmed.toLowerCase()
  const probe = doc.createElement('span')
  probe.style.cssText = `position:absolute;visibility:hidden;color:${trimmed}`
  ;(doc.body ?? doc.documentElement).append(probe)
  const computed = view.getComputedStyle(probe).color
  probe.remove()
  return computed && computed !== 'rgba(0, 0, 0, 0)'
    ? computed.toLowerCase()
    : trimmed.toLowerCase()
}

function isVisible(element: Element): boolean {
  const view = element.ownerDocument.defaultView
  if (!view) return true
  const style = view.getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  return true
}

function compactText(value: string, limit: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, limit)
}

function describeBoundary(container: Node, offset: number) {
  return {
    nodeType: container.nodeType,
    offset
  }
}

function isRecord(value: unknown): value is Record<string, JsonValue> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readPositiveInteger(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

function readBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value
  if (value === 'true') return true
  if (value === 'false') return false
  return undefined
}

function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}
