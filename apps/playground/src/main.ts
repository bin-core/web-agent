import { Color } from '@tiptap/extension-color'
import Placeholder from '@tiptap/extension-placeholder'
import { TextStyle } from '@tiptap/extension-text-style'
import { Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { init } from '@web-agent/plugin'
import { FixtureAgentTransport } from '@web-agent/plugin-core'

const title = requiredElement<HTMLInputElement>('#article-title')
const bodyHost = requiredElement<HTMLElement>('#article-body-host')
const cover = requiredElement<HTMLInputElement>('#article-cover')
const coverPreview = requiredElement<HTMLImageElement>('#cover-preview')
const coverPlaceholder = requiredElement<HTMLElement>('#cover-placeholder')
const previewTitle = requiredElement<HTMLElement>('#preview-title')
const previewBody = requiredElement<HTMLElement>('#preview-body')
const bodyCount = requiredElement<HTMLElement>('#body-count')
const runtimeStatus = requiredElement<HTMLElement>('#runtime-status')
const readerCover = requiredElement<HTMLImageElement>('#reader-cover')
const readerCoverPlaceholder = requiredElement<HTMLElement>('#reader-cover-placeholder')
const readerTitle = requiredElement<HTMLElement>('#reader-title')
const readerBody = requiredElement<HTMLElement>('#reader-body')
const readerWordCount = requiredElement<HTMLElement>('#reader-word-count')
const readerReadingTime = requiredElement<HTMLElement>('#reader-reading-time')
const readerReadingTimeSide = requiredElement<HTMLElement>('#reader-reading-time-side')
const currentPageLabel = requiredElement<HTMLElement>('#current-page-label')
const topbarContext = requiredElement<HTMLElement>('#topbar-context')

type PageId = 'editor' | 'preview' | 'assistant'

const pageContent: Record<
  PageId,
  { breadcrumb: string; title: string; context: string }
> = {
  editor: {
    breadcrumb: '新文章',
    title: '文章编辑',
    context: '实时同步'
  },
  preview: {
    breadcrumb: '实时预览',
    title: '实时预览',
    context: '读者视角'
  },
  assistant: {
    breadcrumb: '智能助手',
    title: '智能助手',
    context: '页面工具已连接'
  }
}
const pageViews = [...document.querySelectorAll<HTMLElement>('[data-page]')]
const pageLinks = [...document.querySelectorAll<HTMLAnchorElement>('[data-page-link]')]
const assistantPromptButtons = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-assistant-prompt]')
]
const openAssistantButton = document.querySelector<HTMLButtonElement>(
  '[data-assistant-open]'
)
const editorToolbarButtons = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-editor-action]')
]

const initialBodyHtml = `
  <p>西湖的冬天，不是一下子到来的。</p>
  <p>清晨的湖面浮着薄雾，断桥的轮廓在灰蓝色的天光里慢慢清晰。风从水面吹过，把岸边的芦苇压向同一个方向，也把远处的山影揉成柔和的一线。</p>
  <p>午后适合沿着湖边慢慢走。阳光落在水面上，像被人轻轻撒开的碎银；偶尔有一只船从桥洞下穿过，桨声很短，回响却很长。</p>
  <p>傍晚时，城市灯光与湖色叠在一起。此刻不必急着写下结论，只要记住风、湖面和光线的方向，文章就自然有了呼吸。</p>
`

const bodyEditor = new Editor({
  element: bodyHost,
  extensions: [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      link: {
        openOnClick: false,
        autolink: true
      }
    }),
    TextStyle,
    Color,
    Placeholder.configure({
      placeholder: '开始写作，或者让智能助手帮你生成正文……'
    })
  ],
  content: initialBodyHtml,
  editorProps: {
    attributes: {
      id: 'article-body',
      class: 'tiptap-body',
      'aria-label': '文章正文',
      'data-placeholder': '开始写作，或者让智能助手帮你生成正文……'
    }
  }
})

bodyEditor.on('update', syncPreview)
bodyEditor.on('selectionUpdate', updateEditorToolbar)
bodyEditor.on('transaction', updateEditorToolbar)

for (const button of editorToolbarButtons) {
  button.addEventListener('mousedown', (event) => event.preventDefault())
  button.addEventListener('click', () => {
    runEditorAction(button.dataset.editorAction)
  })
}

const useFixture = import.meta.env.VITE_USE_FIXTURE === 'true'
const configuredWebAgentEndpoint = import.meta.env.VITE_WEB_AGENT_ENDPOINT?.trim()
const webAgentEndpoint = configuredWebAgentEndpoint
  ? new URL(configuredWebAgentEndpoint, window.location.origin).toString()
  : undefined
const webAgentToken = import.meta.env.VITE_WEB_AGENT_TOKEN?.trim()
const tenantId = import.meta.env.VITE_PLUGIN_TENANT_ID?.trim() || 'demo-tenant'
const appId = import.meta.env.VITE_PLUGIN_APP_ID?.trim() || 'article-editor'
const configuredPageToolsMode = import.meta.env.VITE_PAGE_TOOLS_MODE?.trim()
const pageToolsMode =
  configuredPageToolsMode === 'adapter' || configuredPageToolsMode === 'hybrid'
    ? configuredPageToolsMode
    : configuredPageToolsMode === 'generic'
      ? 'generic'
      : 'hybrid'
const manifestEndpoint = import.meta.env.VITE_MANIFEST_ENDPOINT?.trim()
const cloudAgentBffBaseUrl = import.meta.env.VITE_CLOUD_AGENT_BFF_BASE_URL?.trim()
const bffToken = import.meta.env.VITE_PLUGIN_BFF_TOKEN?.trim()
const cloudAgentReady =
  useFixture ||
  (Boolean(cloudAgentBffBaseUrl && bffToken) &&
    (await checkCloudAgentRuntime(cloudAgentBffBaseUrl!, bffToken!)))
const canInitialize = useFixture || Boolean(webAgentEndpoint && cloudAgentReady)

syncPreview()
title.addEventListener('input', syncPreview)
cover.addEventListener('input', syncPreview)
window.addEventListener('hashchange', applyRoute)
applyRoute()
updateEditorToolbar()

if (!canInitialize) {
  runtimeStatus.textContent = !webAgentEndpoint
    ? '尚未配置自有 WebAgent 地址'
    : cloudAgentBffBaseUrl && bffToken
      ? 'Cloud Agent BFF 已连接，但服务端缺少 CLOUD_AGENT_TOKEN 或 CLOUD_AGENT_AGENT_ID'
      : '真实接口尚未配置：请填写 Cloud Agent BFF 地址和插件访问令牌'
} else {
  runtimeStatus.textContent = useFixture
    ? '当前为本地演示模式，不会调用 Cloud Agent 或 WebAgent'
    : `已启用自研 Cloud Agent、WebAgent 和 OpenTiny WebMCP（${pageToolsMode} 模式）`
}

const plugin = canInitialize
  ? init({
      tenantId,
      appId,
      locale: 'zh-CN',
      pageToolsMode,
      title: '内容智能助手',
      agentEndpoint: webAgentEndpoint ?? '',
      ...(manifestEndpoint ? { manifestEndpoint } : {}),
      auth: { apiKey: bffToken ?? '' },
      ...(useFixture
        ? { transport: new FixtureAgentTransport() }
        : {
            cloudAgent: {
              bffBaseUrl: cloudAgentBffBaseUrl ?? '',
              ...(webAgentToken ? { webAgentToken } : {})
            }
          })
    })
  : undefined

if (plugin && pageToolsMode !== 'generic') {
  plugin.registerUiAdapter({
    id: 'article-editor',
    async listTargets() {
      return [
        {
          id: 'article.title',
          label: '文章标题',
          description: '当前文章的标题输入框',
          kinds: ['text'],
          writable: true
        },
        {
          id: 'article.body',
          label: '文章正文',
          description:
            'Tiptap 富文本正文。replace/append 支持纯文本、Markdown 或 HTML；给已有文字改颜色、加粗等格式时，不要要求用户拖选，改用 operation="patch"，value 示例：{"type":"formatText","target":{"paragraph":2,"text":"清晨"},"marks":{"bold":true,"color":"#e5484d"}}。paragraph 是正文顶层段落/标题序号，从 1 开始；省略 paragraph 时可用 occurrence 匹配全文第 N 次出现。marks 支持 bold、italic、underline、strike、color。',
          kinds: ['text', 'richText'],
          writable: true
        },
        {
          id: 'article.cover',
          label: '文章封面',
          description: '当前文章的封面图片地址',
          kinds: ['image', 'text'],
          writable: true
        }
      ]
    },
    async apply(patch) {
      if (
        patch.operation !== 'replace' &&
        patch.operation !== 'append' &&
        patch.operation !== 'patch'
      ) {
        return { success: false, message: '演示页面的目标不支持该写入操作' }
      }

      if (patch.targetId === 'article.body' && patch.operation === 'patch') {
        return applyRichTextFormatPatch(patch.value)
      }

      if (patch.operation === 'patch') {
        return { success: false, message: '当前只有文章正文支持结构化 patch 操作' }
      }
      if (typeof patch.value !== 'string') {
        return { success: false, message: '演示页面的目标仅接受文本内容' }
      }

      if (patch.targetId === 'article.title') {
        title.value =
          patch.operation === 'append' ? `${title.value} ${patch.value}` : patch.value
      } else if (patch.targetId === 'article.body') {
        setBodyFromAssistant(patch.value, patch.operation)
      } else if (patch.targetId === 'article.cover') {
        cover.value =
          patch.operation === 'append' ? `${cover.value} ${patch.value}` : patch.value
      } else {
        return { success: false, message: '未知的演示页面目标' }
      }

      syncPreview()
      return { success: true }
    }
  })
}

if (plugin) {
  plugin.on('ui-patch', (event) => {
    console.info('[智能助手] 页面写入结果', event.data)
  })

  void plugin.ready
    .then(() => plugin.open())
    .catch((error) => {
      runtimeStatus.textContent = `智能助手连接失败：${
        error instanceof Error ? error.message : '未知错误'
      }`
    })
} else {
  if (openAssistantButton) openAssistantButton.disabled = true
  for (const button of assistantPromptButtons) button.disabled = true
}

openAssistantButton?.addEventListener('click', () => plugin?.open())
for (const button of assistantPromptButtons) {
  button.addEventListener('click', () => {
    const prompt = button.dataset.assistantPrompt?.trim()
    if (prompt) void sendAssistantPrompt(prompt)
  })
}

async function sendAssistantPrompt(prompt: string): Promise<void> {
  if (!plugin) return
  try {
    await plugin.ready
    plugin.open()
    await plugin.sendMessage(prompt)
  } catch (error) {
    console.warn('[智能助手] 示例指令发送失败', error)
  }
}

function applyRoute(): void {
  const requested = window.location.hash.replace(/^#/, '') as PageId
  const page = requested in pageContent ? requested : 'editor'
  if (requested !== page) {
    window.history.replaceState(null, '', `#${page}`)
  }

  for (const view of pageViews) {
    view.hidden = view.dataset.page !== page
  }
  for (const link of pageLinks) {
    const active = link.dataset.pageLink === page
    link.classList.toggle('is-active', active)
    if (active) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }

  const meta = pageContent[page]
  currentPageLabel.textContent = meta.breadcrumb
  topbarContext.textContent = meta.context
  document.title = `${meta.title} · 内容工作台`
  window.scrollTo({ top: 0, behavior: 'auto' })
}

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`缺少演示页面元素：${selector}`)
  return element
}

function syncPreview(): void {
  const titleText = title.value.trim()
  const bodyText = bodyEditor.getText({ blockSeparator: '\n\n' }).trim()
  const bodyHtml = bodyEditor.isEmpty ? '' : bodyEditor.getHTML()
  const coverUrl = cover.value.trim()
  const wordCount = bodyText.replace(/\s+/g, '').length
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 350))

  previewTitle.textContent = titleText || '未命名文章'
  previewBody.innerHTML = bodyHtml || '<p>暂无正文</p>'
  readerTitle.textContent = titleText || '未命名文章'
  readerBody.innerHTML = bodyHtml || '<p>暂无正文</p>'
  bodyCount.textContent = `${wordCount} 字`
  readerWordCount.textContent = `${wordCount} 字`
  readerReadingTime.textContent = `约 ${readingMinutes} 分钟阅读`
  readerReadingTimeSide.textContent = `约 ${readingMinutes} 分钟`

  syncCover(coverPreview, coverPlaceholder, coverUrl)
  syncCover(readerCover, readerCoverPlaceholder, coverUrl)
}

function setBodyFromAssistant(value: string, operation: 'replace' | 'append'): void {
  const incoming = editorHtmlFromText(value)
  if (operation === 'append') {
    const current = bodyEditor.isEmpty ? '' : bodyEditor.getHTML()
    bodyEditor.commands.setContent(`${current}${incoming}`)
  } else {
    bodyEditor.commands.setContent(incoming)
  }
  syncPreview()
}

function runEditorAction(action: string | undefined): void {
  if (!action) return
  const chain = bodyEditor.chain().focus()

  switch (action) {
    case 'bold':
      chain.toggleBold().run()
      break
    case 'italic':
      chain.toggleItalic().run()
      break
    case 'underline':
      chain.toggleUnderline().run()
      break
    case 'strike':
      chain.toggleStrike().run()
      break
    case 'heading2':
      chain.toggleHeading({ level: 2 }).run()
      break
    case 'heading3':
      chain.toggleHeading({ level: 3 }).run()
      break
    case 'bulletList':
      chain.toggleBulletList().run()
      break
    case 'orderedList':
      chain.toggleOrderedList().run()
      break
    case 'blockquote':
      chain.toggleBlockquote().run()
      break
    case 'codeBlock':
      chain.toggleCodeBlock().run()
      break
    case 'horizontalRule':
      chain.setHorizontalRule().run()
      break
    case 'undo':
      chain.undo().run()
      break
    case 'redo':
      chain.redo().run()
      break
    case 'link': {
      const current = bodyEditor.getAttributes('link').href as string | undefined
      const href = window.prompt('请输入链接地址，留空可移除链接', current ?? 'https://')
      if (href === null) return
      if (!href.trim()) {
        bodyEditor.chain().focus().extendMarkRange('link').unsetLink().run()
      } else {
        bodyEditor
          .chain()
          .focus()
          .extendMarkRange('link')
          .setLink({ href: href.trim() })
          .run()
      }
      break
    }
  }
  updateEditorToolbar()
}

function updateEditorToolbar(): void {
  for (const button of editorToolbarButtons) {
    const action = button.dataset.editorAction
    let active = false
    let disabled = false

    switch (action) {
      case 'bold':
        active = bodyEditor.isActive('bold')
        break
      case 'italic':
        active = bodyEditor.isActive('italic')
        break
      case 'underline':
        active = bodyEditor.isActive('underline')
        break
      case 'strike':
        active = bodyEditor.isActive('strike')
        break
      case 'heading2':
        active = bodyEditor.isActive('heading', { level: 2 })
        break
      case 'heading3':
        active = bodyEditor.isActive('heading', { level: 3 })
        break
      case 'bulletList':
        active = bodyEditor.isActive('bulletList')
        break
      case 'orderedList':
        active = bodyEditor.isActive('orderedList')
        break
      case 'blockquote':
        active = bodyEditor.isActive('blockquote')
        break
      case 'codeBlock':
        active = bodyEditor.isActive('codeBlock')
        break
      case 'link':
        active = bodyEditor.isActive('link')
        break
      case 'undo':
        disabled = !bodyEditor.can().undo()
        break
      case 'redo':
        disabled = !bodyEditor.can().redo()
        break
    }

    button.disabled = disabled
    button.classList.toggle('is-active', active)
    if (action === 'undo' || action === 'redo') button.removeAttribute('aria-pressed')
    else button.setAttribute('aria-pressed', String(active))
  }
}

function applyRichTextFormatPatch(value: unknown) {
  if (!isRecord(value)) {
    return { success: false, message: '富文本 patch 的 value 必须是对象' }
  }
  if (value.type !== 'formatText') {
    return {
      success: false,
      message: '目前支持的富文本 patch 类型为 formatText'
    }
  }

  const target = isRecord(value.target) ? value.target : value
  const text =
    readString(target.text) || readString(value.text) || readString(target.find)
  if (!text) {
    return { success: false, message: '富文本 formatText 必须提供 target.text' }
  }

  const paragraph =
    readPositiveInteger(target.paragraph) ?? readPositiveInteger(value.paragraph)
  const occurrence =
    readPositiveInteger(target.occurrence) ?? readPositiveInteger(value.occurrence) ?? 1
  const range = findTextRange(text, paragraph, occurrence)
  if (!range) {
    const location = paragraph ? `第 ${paragraph} 段` : `全文第 ${occurrence} 次出现位置`
    return {
      success: false,
      message: `未在${location}找到文本“${text}”`
    }
  }

  const marks = isRecord(value.marks) ? value.marks : value
  const bold = readBoolean(marks.bold)
  const italic = readBoolean(marks.italic)
  const underline = readBoolean(marks.underline)
  const strike = readBoolean(marks.strike)
  const rawColor = readString(marks.color) || readString(value.color)
  const color = rawColor ? normalizeCssColor(rawColor) : undefined
  if (rawColor && !color) {
    return { success: false, message: `不支持的颜色值：${rawColor}` }
  }
  if (
    bold === undefined &&
    italic === undefined &&
    underline === undefined &&
    strike === undefined &&
    !color
  ) {
    return {
      success: false,
      message: 'marks 至少需要指定 bold、italic、underline、strike 或 color 之一'
    }
  }

  const schemaMarks = bodyEditor.state.schema.marks
  const tr = bodyEditor.state.tr
  const applied: string[] = []
  const toggles = [
    ['bold', bold],
    ['italic', italic],
    ['underline', underline],
    ['strike', strike]
  ] as const

  for (const [name, enabled] of toggles) {
    if (enabled === undefined) continue
    const markType = schemaMarks[name]
    if (!markType) {
      return { success: false, message: `当前编辑器未启用 ${name} 格式` }
    }
    if (enabled) {
      tr.addMark(range.from, range.to, markType.create())
      applied.push(name)
    } else {
      tr.removeMark(range.from, range.to, markType)
      applied.push(`取消${name}`)
    }
  }

  if (color) {
    const textStyle = schemaMarks.textStyle
    if (!textStyle) {
      return { success: false, message: '当前编辑器未启用文字颜色扩展' }
    }
    tr.addMark(range.from, range.to, textStyle.create({ color }))
    applied.push(`color=${color}`)
  }

  bodyEditor.view.dispatch(tr)
  bodyEditor.commands.setTextSelection({ from: range.from, to: range.to })
  syncPreview()

  return {
    success: true,
    message: `已将第 ${range.paragraph} 段中的“${text}”应用格式：${applied.join('、')}`,
    value: {
      paragraph: range.paragraph,
      text,
      from: range.from,
      to: range.to,
      marks: applied
    }
  }
}

function findTextRange(
  query: string,
  paragraph: number | undefined,
  occurrence: number
):
  | {
      paragraph: number
      from: number
      to: number
    }
  | undefined {
  let blockNumber = 0
  let globalOccurrence = 0
  let match:
    | {
        paragraph: number
        from: number
        to: number
      }
    | undefined

  bodyEditor.state.doc.forEach((block, blockOffset) => {
    if (match || !block.isTextblock) return
    blockNumber += 1
    if (paragraph && blockNumber !== paragraph) return

    const segments: Array<{
      textStart: number
      textEnd: number
      pos: number
    }> = []
    let blockText = ''
    block.forEach((child, childOffset) => {
      if (!child.isText) return
      const childText = child.text ?? ''
      segments.push({
        textStart: blockText.length,
        textEnd: blockText.length + childText.length,
        pos: blockOffset + 1 + childOffset
      })
      blockText += childText
    })

    const occurrences = findAllOccurrences(blockText, query)
    for (let index = 0; index < occurrences.length; index += 1) {
      globalOccurrence += 1
      const matched =
        paragraph !== undefined
          ? index + 1 === occurrence
          : globalOccurrence === occurrence
      if (!matched) continue
      const localStart = occurrences[index]!
      match = {
        paragraph: blockNumber,
        from: localPositionToDoc(segments, localStart),
        to: localPositionToDoc(segments, localStart + query.length)
      }
      break
    }
  })

  return match
}

function localPositionToDoc(
  segments: Array<{ textStart: number; textEnd: number; pos: number }>,
  localPosition: number
): number {
  for (const segment of segments) {
    if (localPosition >= segment.textStart && localPosition < segment.textEnd) {
      return segment.pos + localPosition - segment.textStart
    }
  }
  const last = segments.at(-1)
  return last ? last.pos + last.textEnd - last.textStart : 1
}

function findAllOccurrences(text: string, query: string): number[] {
  const result: number[] = []
  let fromIndex = 0
  while (fromIndex <= text.length) {
    const index = text.indexOf(query, fromIndex)
    if (index < 0) break
    result.push(index)
    fromIndex = index + Math.max(1, query.length)
  }
  return result
}

function normalizeCssColor(value: string): string | undefined {
  const normalized = value.trim()
  const allowed = /^(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|hsl)a?\([\d\s.,%]+\))$/i
  if (!allowed.test(normalized)) return undefined
  if (typeof CSS !== 'undefined' && !CSS.supports('color', normalized)) return undefined
  return normalized
}

function isRecord(value: unknown): value is Record<string, unknown> {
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

function editorHtmlFromText(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return '<p></p>'
  if (/^<(?:p|h[1-6]|ul|ol|blockquote|pre|hr|div|section)\b/i.test(trimmed)) {
    return trimmed
  }
  return markdownToHtml(trimmed)
}

function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks: string[] = []
  let paragraph: string[] = []
  let listType: 'ul' | 'ol' | null = null
  let listItems: string[] = []
  let codeLines: string[] | null = null

  const flushParagraph = () => {
    if (paragraph.length === 0) return
    blocks.push(`<p>${paragraph.map(inlineMarkdown).join('<br>')}</p>`)
    paragraph = []
  }
  const flushList = () => {
    if (!listType || listItems.length === 0) return
    blocks.push(`<${listType}>${listItems.join('')}</${listType}>`)
    listType = null
    listItems = []
  }
  const flushCode = () => {
    if (codeLines === null) return
    blocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`)
    codeLines = null
  }

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      flushParagraph()
      flushList()
      if (codeLines === null) codeLines = []
      else flushCode()
      continue
    }
    if (codeLines !== null) {
      codeLines.push(line)
      continue
    }

    const trimmed = line.trim()
    if (!trimmed) {
      flushParagraph()
      flushList()
      continue
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed)
    if (heading) {
      flushParagraph()
      flushList()
      const level = Math.min(3, Math.max(2, heading[1]!.length))
      blocks.push(`<h${level}>${inlineMarkdown(heading[2]!)}</h${level}>`)
      continue
    }

    if (/^(?:---|\*\*\*|___)$/.test(trimmed)) {
      flushParagraph()
      flushList()
      blocks.push('<hr>')
      continue
    }

    const quote = /^>\s?(.*)$/.exec(trimmed)
    if (quote) {
      flushParagraph()
      flushList()
      blocks.push(`<blockquote><p>${inlineMarkdown(quote[1] ?? '')}</p></blockquote>`)
      continue
    }

    const bullet = /^[-*+]\s+(.+)$/.exec(trimmed)
    if (bullet) {
      flushParagraph()
      if (listType !== 'ul') flushList()
      listType = 'ul'
      listItems.push(`<li>${inlineMarkdown(bullet[1]!)}</li>`)
      continue
    }

    const ordered = /^\d+[.)]\s+(.+)$/.exec(trimmed)
    if (ordered) {
      flushParagraph()
      if (listType !== 'ol') flushList()
      listType = 'ol'
      listItems.push(`<li>${inlineMarkdown(ordered[1]!)}</li>`)
      continue
    }

    flushList()
    paragraph.push(trimmed)
  }

  flushParagraph()
  flushList()
  flushCode()
  return blocks.join('') || '<p></p>'
}

function inlineMarkdown(value: string): string {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    )
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function syncCover(
  image: HTMLImageElement,
  placeholder: HTMLElement,
  coverUrl: string
): void {
  image.hidden = !coverUrl
  placeholder.hidden = Boolean(coverUrl)
  if (coverUrl) image.src = coverUrl
  else image.removeAttribute('src')
}

async function checkCloudAgentRuntime(
  bffBaseUrl: string,
  token: string
): Promise<boolean> {
  try {
    const response = await fetch(`${bffBaseUrl.replace(/\/$/, '')}/runtime`, {
      headers: { 'X-Agent-Key': token }
    })
    if (!response.ok) return false
    const runtime = (await response.json()) as { configured?: boolean }
    return runtime.configured === true
  } catch {
    return false
  }
}
