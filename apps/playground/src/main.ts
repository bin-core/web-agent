import { init } from '@web-agent/plugin'
import { FixtureAgentTransport } from '@web-agent/plugin-core'

const title = requiredElement<HTMLInputElement>('#article-title')
const body = requiredElement<HTMLTextAreaElement>('#article-body')
const cover = requiredElement<HTMLInputElement>('#article-cover')
const coverPreview = requiredElement<HTMLImageElement>('#cover-preview')
const coverPlaceholder = requiredElement<HTMLElement>('#cover-placeholder')
const previewTitle = requiredElement<HTMLElement>('#preview-title')
const previewBody = requiredElement<HTMLElement>('#preview-body')
const bodyCount = requiredElement<HTMLElement>('#body-count')
const runtimeStatus = requiredElement<HTMLElement>('#runtime-status')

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
body.addEventListener('input', syncPreview)
cover.addEventListener('input', syncPreview)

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
          description: '当前文章的主要正文编辑区域',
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
      if (patch.operation !== 'replace' && patch.operation !== 'append') {
        return { success: false, message: '演示页面仅支持替换和追加操作' }
      }
      if (typeof patch.value !== 'string') {
        return { success: false, message: '演示页面的目标仅接受文本内容' }
      }

      if (patch.targetId === 'article.title') {
        title.value =
          patch.operation === 'append' ? `${title.value} ${patch.value}` : patch.value
      } else if (patch.targetId === 'article.body') {
        body.value =
          patch.operation === 'append' ? `${body.value}\n\n${patch.value}` : patch.value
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
}

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`缺少演示页面元素：${selector}`)
  return element
}

function syncPreview(): void {
  const titleText = title.value.trim()
  const bodyText = body.value.trim()
  const coverUrl = cover.value.trim()

  previewTitle.textContent = titleText || '未命名文章'
  previewBody.textContent = bodyText || '暂无正文'
  bodyCount.textContent = `${body.value.length} 字`

  coverPreview.hidden = !coverUrl
  coverPlaceholder.hidden = Boolean(coverUrl)
  if (coverUrl) coverPreview.src = coverUrl
  else coverPreview.removeAttribute('src')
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
