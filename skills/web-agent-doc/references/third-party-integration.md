# 第三方页面接入指南

这份文档面向要在现有业务页面中接入 Web Agent 的开发者。你不需要改页面框架，也不需要把 React 引入业务工程。插件已经打包成 UMD 文件，通过一个全局对象 `WebAgentPlugin` 初始化。

接入前先选页面交互模式：

- `hybrid`：默认。开放 OpenTiny 通用页面工具、通用 `rich_text.*` 工具和业务
  Adapter。模型优先使用业务 Adapter，业务页面没有注册目标时再用通用页面工具。
- `generic`：开放 OpenTiny `page-agent-tool` 和通用 `rich_text.*` 工具，不开放
  `ui.list_targets` / `ui.apply_patch`。
- `adapter`：开放业务页面注册的 `ui.list_targets` / `ui.apply_patch`，同时保留
  通用 `rich_text.*` 工具。

选定模式以后，接入工作分两步：

1. 在页面里加载插件。默认模式不用再写表单映射；选 Adapter 或混合模式时，再注册
   `registerUiAdapter`。
2. 由平台管理员在 Cloud Agent 管理后台配置一次 WebAgent MCP 模板。插件不需要为每个用户生成配置，也不需要传入 `clientKey`。

前端接入和后台配置完成以后，用户只需要正常对话。Agent 会自己生成内容，并根据模式调用 `page-agent-tool`、`rich_text.format` 或 `ui.apply_patch`。

## 当前状态

浏览器侧的通用页面工具、业务 UI Adapter、WebAgent 会话路由和页面写入已经可以独立工作，可以用普通 MCP Client 连接 WebAgent 验证。

当前链路按 Qoder Cloud Agents 的 Session 快照更新模型工作：浏览器 `WebMcpClient`
生成独立 `sessionId`，BFF 创建 Cloud Session 后，显式更新该 Session 的
`agent.mcp_servers` 和 `agent.tools`，把当前页面的具体 MCP URL 写入 Session 快照。

接入前需要确认所使用的 Cloud Agent 版本支持在 Session 更新接口中提交
`agent.mcp_servers` 和 `agent.tools`。旧版本会返回 400，BFF 会归档新 Session 并报告
配置更新失败。

不要把前端能连接 WebAgent 和 Cloud Agent 能调用 WebAgent 当成同一件事。

## 接入后的执行过程

默认 `hybrid` 模式下，假设用户在对话框里输入：

> 写一篇关于西湖的文章，把标题和正文填入页面。

正常链路如下：

```text
用户输入
  -> Cloud Agent 生成文章
  -> 先检查 ui.list_targets 是否有业务目标
  -> 有业务目标时调用 ui.apply_patch
  -> 需要局部富文本格式时调用 rich_text.format
  -> 没有业务目标时调用 page-agent-tool
  -> browserState 获取页面元素
  -> fill 填写标题和正文
  -> 对话窗口显示完成信息
```

使用 `adapter` 或 `hybrid` 时，写入步骤换成：

```text
Cloud Agent 调用 ui.list_targets
  -> 业务页面返回 article.title、article.body
Cloud Agent 调用 ui.apply_patch
  -> 业务页面 UI Adapter 更新字段
```

这里有两个东西不要混淆：

- `sessionId` 由 OpenTiny 自动生成，用来找到当前浏览器页面；接入方不需要手工传。
- `adapterId`、`targetId` 用来定位页面里的具体字段，`value` 才是 Agent 每次生成的内容。

字段映射只需要在接入时注册一次，不需要用户每次手动选择或复制。

## 接入前准备

向平台管理员确认下面几项：

- UMD 文件地址，例如 `https://cdn.example.com/web-agent-plugin.umd.js`
- `tenantId`
- `appId`
- 获取 BFF 访问 Token 的方式
- WebAgent 的绝对地址，用于 `VITE_PLUGIN_WEB_AGENT_ENDPOINT`
- BFF 的绝对地址，用于 `VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL`

第三方页面不能使用相对地址，否则请求会被发送到第三方页面自己的域名。构建
UMD 前必须通过环境变量注入第三方浏览器可访问的绝对地址：

```dotenv
VITE_PLUGIN_WEB_AGENT_ENDPOINT=https://web-agent.example.com/api/v1/webmcp/mcp
VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL=https://web-agent.example.com/api/v1/agent
CORS_ORIGINS=*
```

生产环境里，`tenantId` 和 `appId` 不要随便换。它们会和租户能力、日志、缓存以及后台 Agent 配置对应起来。

不要向 Cloud Agent 管理后台提供某个固定页面的 `sessionId`。页面 `sessionId`
会在刷新后变化，正式方案由 Cloud Agent 从当前 Cloud Session 自动读取。

## 默认 hybrid 模式最小示例

默认模式是 `hybrid`。如果第三方页面没有注册业务 Adapter，插件仍然可以使用
`page-agent-tool` 和通用 `rich_text.*` 工具，所以通用页面不需要定义
`adapterId`、`targetId`，也不用写 `apply` 方法。

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>文章编辑器</title>
  </head>
  <body>
    <label>
      标题
      <input id="article-title" type="text" />
    </label>

    <label>
      正文
      <textarea id="article-body" rows="12"></textarea>
    </label>

    <script src="https://cdn.example.com/web-agent-plugin.umd.js"></script>
    <script>
      async function getPluginToken() {
        return window.__PLUGIN_BOOTSTRAP__.getToken()
      }

      const plugin = WebAgentPlugin.init({
        tenantId: 'tenant-a',
        appId: 'article-editor',
        locale: 'zh-CN',
        title: '内容智能助手',
        pageToolsMode: 'hybrid',

        auth: {
          tokenProvider: getPluginToken
        }
      })

      try {
        await plugin.ready
        plugin.open()
      } catch (error) {
        console.error('智能助手连接失败', error)
      }

      window.addEventListener('pagehide', () => {
        void plugin.destroy()
      })
    </script>
  </body>
</html>
```

页面加载以后，插件会注册 `page-agent-tool`、`rich_text.list_editors`、
`rich_text.select_text`、`rich_text.format`，同时开放 `ui.list_targets` 和
`ui.apply_patch`。因为示例没有注册业务 Adapter，`ui.list_targets` 会返回空列表，
模型随后使用 `page-agent-tool` 获取页面状态并填写输入框；需要局部富文本格式时使用
`rich_text.format`。插件内部固定关闭了 `executeJavascript`，模型不能借这个工具执行任意脚本。

这适合普通表单和常见 `contenteditable` 富文本页面。如果页面使用复杂的组件状态，或者业务上必须限定哪些字段允许写入，继续使用下面的 Adapter 模式。

## Adapter 模式完整示例

下面是一份可以直接运行的完整示例，使用原生 JavaScript。它注册了文章标题和正文两个写入目标。

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>文章编辑器</title>
  </head>
  <body>
    <h1>写文章</h1>

    <label>
      标题
      <input id="article-title" type="text" />
    </label>

    <label>
      正文
      <textarea id="article-body" rows="12"></textarea>
    </label>

    <script src="https://cdn.example.com/web-agent-plugin.umd.js"></script>
    <script>
      async function getPluginToken() {
        // 生产环境从你们自己的 BFF 获取短期 Token。
        // 不要把长期 Token 写死在页面里。
        return window.__PLUGIN_BOOTSTRAP__.getToken()
      }

      const titleInput = document.querySelector('#article-title')
      const bodyInput = document.querySelector('#article-body')

      const plugin = WebAgentPlugin.init({
        tenantId: 'tenant-a',
        appId: 'article-editor',
        locale: 'zh-CN',
        title: '内容智能助手',
        pageToolsMode: 'adapter',

        auth: {
          tokenProvider: getPluginToken
        }
      })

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
              description: '当前文章的正文编辑区',
              kinds: ['text', 'richText'],
              writable: true
            }
          ]
        },

        async apply(patch) {
          if (typeof patch.value !== 'string') {
            return {
              success: false,
              message: '文章字段只接受字符串'
            }
          }

          if (patch.operation !== 'replace' && patch.operation !== 'append') {
            return {
              success: false,
              message: `不支持的操作：${patch.operation}`
            }
          }

          if (patch.targetId === 'article.title') {
            titleInput.value =
              patch.operation === 'append'
                ? `${titleInput.value} ${patch.value}`
                : patch.value

            return { success: true }
          }

          if (patch.targetId === 'article.body') {
            bodyInput.value =
              patch.operation === 'append'
                ? `${bodyInput.value}\n\n${patch.value}`
                : patch.value

            return { success: true }
          }

          return {
            success: false,
            message: `未知目标：${patch.targetId}`
          }
        }
      })

      try {
        await plugin.ready
        plugin.open()
      } catch (error) {
        console.error('智能助手连接失败', error)
      }

      window.addEventListener('pagehide', () => {
        void plugin.destroy()
      })
    </script>
  </body>
</html>
```

这段代码接好以后，用户说“把标题改成西湖的晨与暮”，Agent 传入的 `value` 会自动进入 `titleInput`。不需要你解析模型回答，也不需要手工拖拽或绑定结果。

## 初始化参数

| 参数                       | 必填 | 说明                                                |
| -------------------------- | ---- | --------------------------------------------------- |
| `tenantId`                 | 是   | 租户标识，由平台分配                                |
| `appId`                    | 是   | 业务应用标识，同一个租户下保持唯一                  |
| `locale`                   | 否   | 语言，默认 `zh-CN`                                  |
| `title`                    | 否   | 悬浮助手标题，默认“Web Agent”                       |
| `agentEndpoint`            | 否   | 使用构建时的 `VITE_PLUGIN_WEB_AGENT_ENDPOINT`       |
| `manifestEndpoint`         | 否   | 租户能力清单地址。不填时使用空能力集                |
| `mountElement`             | 否   | 插件挂载位置，默认 `document.body`                  |
| `pageToolsMode`            | 否   | `generic`、`adapter` 或 `hybrid`，默认 `hybrid`     |
| `auth`                     | 是   | 请求 BFF 使用的凭据配置                             |
| `cloudAgent.bffBaseUrl`    | 否   | 使用构建时的 `VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL` |
| `cloudAgent.webAgentToken` | 否   | WebAgent 开启鉴权时使用的短期 Token                 |
| `limits`                   | 否   | 消息长度、工具超时和单次写入大小限制                |

## 三种页面交互模式

### `hybrid`：默认模式

模型同时能看到 `page-agent-tool`、`rich_text.*`、`ui.list_targets` 和
`ui.apply_patch`。推荐让模型先调用 `ui.list_targets`：有业务 Adapter 时走
`ui.apply_patch`，返回空列表时再使用 `page-agent-tool`。局部富文本格式化优先使用
`rich_text.format`。

这个模式既能即插即用地操作普通页面，也允许重要页面逐步补上确定性 Adapter。

### `generic`：只用通用页面工具

插件注册 OpenTiny 的 `page-agent-tool`，并额外提供与编辑器无关的通用工具：

```text
rich_text.list_editors
rich_text.select_text
rich_text.format
```

`page-agent-tool` 支持以下动作：

- `browserState`：读取页面可访问性树和元素编号
- `searchTree`：搜索页面元素
- `fill`：填写输入框
- `select`：选择下拉项
- `click`：点击按钮
- `scroll`：滚动页面
- `hover`：悬停
- `clipboard`：读写剪贴板

这个模式不需要 `registerUiAdapter`。第三方页面接入成本最低。对于“把第二段中的某个词改红并加粗”这类操作，使用 `rich_text.select_text` 或 `rich_text.format`，插件会直接操作浏览器 `Selection` 和 `Range`，不依赖鼠标拖选，也不依赖 Tiptap、Quill 等特定编辑器 SDK。

`rich_text.format` 示例参数：

```json
{
  "editorId": "article-body",
  "paragraph": 2,
  "text": "清晨",
  "marks": {
    "bold": true,
    "color": "#e5484d"
  }
}
```

插件会定位 DOM 文本节点，建立 Range 选区，再调用浏览器编辑命令。可识别的
`contenteditable`、同源编辑器 iframe 和开放 Shadow DOM 编辑区都可以被扫描到。

插件会把 `executeJavascript` 固定设为关闭。模型不会获得任意执行 JavaScript 的能力。

### `adapter`：只用业务 UI Adapter

插件向模型暴露：

```text
ui.list_targets
ui.apply_patch
rich_text.list_editors
rich_text.select_text
rich_text.format
```

业务页面必须通过 `registerUiAdapter` 定义可写区域。适合字段固定、需要业务校验、
或者要同步 React/Vue 状态的页面。即使使用 `adapter` 模式，通用 `rich_text.*` 工具
仍然可用。

`auth` 有几种写法。

推荐生产环境使用 `tokenProvider`：

```js
auth: {
  tokenProvider: async () => {
    const response = await fetch('/api/plugin-token')
    if (!response.ok) throw new Error('获取插件 Token 失败')
    return (await response.json()).token
  }
}
```

如果 BFF 没有开启鉴权，可以写：

```js
auth: {
  mode: 'none'
}
```

不要把 `apiKey` 写在前端公共脚本里。它只适合本地开发或内网演示。

## UI Adapter 是做什么的

`registerUiAdapter` 只在 `adapter` 和 `hybrid` 模式下有效。默认
`generic` 模式调用它会直接报错，避免出现“Adapter 注册了但工具没有暴露”的
问题。

插件不知道业务页面里的“文章正文”是 `<textarea>`、富文本编辑器、ProseMirror，还是 React 组件里的一个字段。这部分只能由业务页面告诉插件。

`registerUiAdapter` 就是这份说明。它负责两件事：

1. `listTargets()`：告诉 Agent 当前页面允许写哪里。
2. `apply(patch)`：收到内容后，真正更新页面状态或 DOM。

还可以实现可选的 `resolveElement(targetId)`，返回该目标对应的 DOM 元素：

```js
resolveElement(targetId) {
  return document.querySelector(
    `[data-web-agent-target="${CSS.escape(targetId)}"]`
  )
}
```

返回元素后，`ui.apply_patch` 执行前会展示光标移动、目标边框和点击波纹，写入后再
短暂保留高亮。能力本身不绑定文章或编辑器场景，输入框、按钮、表格单元格、设置项、
图片容器等任意 DOM 元素都可以使用。`hybrid` 模式复用 OpenTiny SimulatorMask；
纯 `adapter` 模式使用插件自带兜底光标层。没有实现 `resolveElement` 时写入仍正常
执行，只是不展示目标交互动画。

它不是模型，也不是 MCP Server。它只在本页面执行，不会把 DOM 细节暴露给 Agent。Agent 传进来的只有：

```js
{
  adapterId: 'article-editor',
  targetId: 'article.title',
  operation: 'replace',
  value: '西湖的晨与暮'
}
```

业务页面拿不到任意 JavaScript 代码，也不会收到 CSS 选择器。

## React 页面示例

React 页面不要只改 DOM。只改 `input.value`，下一次组件重渲染后内容可能会被 React 状态覆盖。正确做法是在 `apply` 里调用 `setState`。

```jsx
import { useEffect, useState } from 'react'

export function ArticlePage() {
  const [article, setArticle] = useState({
    title: '',
    body: ''
  })

  useEffect(() => {
    const WebAgentPlugin = window.WebAgentPlugin
    if (!WebAgentPlugin) return

    const plugin = WebAgentPlugin.init({
      tenantId: 'tenant-a',
      appId: 'article-editor',
      pageToolsMode: 'hybrid',
      auth: {
        tokenProvider: () => fetchPluginToken()
      }
    })

    void plugin.ready.catch((error) => {
      console.error('智能助手连接失败', error)
    })

    const unregister = plugin.registerUiAdapter({
      id: 'article-editor',

      async listTargets() {
        return [
          {
            id: 'article.title',
            label: '文章标题',
            description: '当前文章的标题',
            kinds: ['text'],
            writable: true
          },
          {
            id: 'article.body',
            label: '文章正文',
            description: '当前文章的正文',
            kinds: ['text', 'richText'],
            writable: true
          }
        ]
      },

      resolveElement(targetId) {
        return document.querySelector(`[data-web-agent-target="${CSS.escape(targetId)}"]`)
      },

      async apply(patch) {
        if (typeof patch.value !== 'string') {
          return { success: false, message: '内容必须是字符串' }
        }

        if (patch.operation !== 'replace' && patch.operation !== 'append') {
          return { success: false, message: '只支持 replace 和 append' }
        }

        if (patch.targetId === 'article.title') {
          setArticle((current) => ({
            ...current,
            title:
              patch.operation === 'append'
                ? `${current.title} ${patch.value}`
                : patch.value
          }))
          return { success: true }
        }

        if (patch.targetId === 'article.body') {
          setArticle((current) => ({
            ...current,
            body:
              patch.operation === 'append'
                ? `${current.body}\n\n${patch.value}`
                : patch.value
          }))
          return { success: true }
        }

        return { success: false, message: `未知目标：${patch.targetId}` }
      }
    })

    return () => {
      unregister()
      void plugin.destroy()
    }
  }, [])

  return (
    <main>
      <input
        data-web-agent-target="article.title"
        value={article.title}
        onChange={(event) =>
          setArticle((current) => ({
            ...current,
            title: event.target.value
          }))
        }
      />

      <textarea
        data-web-agent-target="article.body"
        value={article.body}
        onChange={(event) =>
          setArticle((current) => ({
            ...current,
            body: event.target.value
          }))
        }
      />
    </main>
  )
}
```

上面的示例使用 JavaScript。TypeScript 项目如果通过 UMD 全局变量接入，需要为
`window.WebAgentPlugin` 补一份类型声明，或者把插件包装成一个内部适配模块。不要
直接从 `window` 上取值后一路使用 `any`，否则初始化参数写错时 TypeScript 不会提醒。

## Vue 页面示例

Vue 里同样要更新响应式状态，不要只改 DOM。

```js
import { reactive, onMounted, onUnmounted } from 'vue'

export function useWebAgentArticle() {
  const article = reactive({
    title: '',
    body: ''
  })

  let plugin
  let unregister

  onMounted(() => {
    plugin = window.WebAgentPlugin.init({
      tenantId: 'tenant-a',
      appId: 'article-editor',
      pageToolsMode: 'hybrid',
      auth: {
        tokenProvider: () => getPluginToken()
      }
    })

    unregister = plugin.registerUiAdapter({
      id: 'article-editor',
      async listTargets() {
        return [
          {
            id: 'article.title',
            label: '文章标题',
            description: '当前文章的标题',
            kinds: ['text'],
            writable: true
          },
          {
            id: 'article.body',
            label: '文章正文',
            description: '当前文章的正文',
            kinds: ['text', 'richText'],
            writable: true
          }
        ]
      },
      async apply(patch) {
        if (typeof patch.value !== 'string') {
          return { success: false, message: '内容必须是字符串' }
        }

        if (patch.targetId === 'article.title') {
          article.title =
            patch.operation === 'append' ? `${article.title} ${patch.value}` : patch.value
          return { success: true }
        }

        if (patch.targetId === 'article.body') {
          article.body =
            patch.operation === 'append'
              ? `${article.body}\n\n${patch.value}`
              : patch.value
          return { success: true }
        }

        return { success: false, message: `未知目标：${patch.targetId}` }
      }
    })
  })

  onUnmounted(() => {
    unregister?.()
    void plugin?.destroy()
  })

  return article
}
```

## 四种写入操作

工具定义里有四种 `operation`：

- `replace`：替换现有内容。
- `append`：在现有内容后追加。
- `insert`：按业务规则插入，例如插入到光标位置。
- `patch`：按业务定义做局部修改。

插件不会替业务页面规定每种操作的具体含义。`apply` 里怎么实现，由页面自己决定。

如果页面只支持替换和追加，就在 `apply` 里明确返回失败：

```js
if (patch.operation !== 'replace' && patch.operation !== 'append') {
  return {
    success: false,
    message: '当前编辑器只支持 replace 和 append'
  }
}
```

不要悄悄忽略不支持的操作。模型收到失败结果后，才能换一种方式重试。

## 写入图片或 JSON

`value` 不只是字符串。它可以是 JSON 值，所以图片地址、表格数据都可以传。

例如封面图片：

```js
plugin.registerUiAdapter({
  id: 'article-editor',

  async listTargets() {
    return [
      {
        id: 'article.cover',
        label: '文章封面',
        description: '当前文章封面的图片 URL',
        kinds: ['image'],
        writable: true
      }
    ]
  },

  async apply(patch) {
    if (patch.targetId !== 'article.cover') {
      return { success: false, message: '未知目标' }
    }

    if (typeof patch.value !== 'string') {
      return { success: false, message: '封面必须是图片 URL 字符串' }
    }

    setCoverUrl(patch.value)
    return { success: true }
  }
})
```

如果目标需要接收对象，先校验字段，不要直接把未知对象写进页面：

```js
if (!isValidTableData(patch.value)) {
  return { success: false, message: '表格数据格式不正确' }
}
```

## 什么时候注册，什么时候移除

`listTargets()` 返回的应该是“当前此刻真正可写的目标”。

如果文章编辑器已经关闭，不要再返回 `article.title`。否则 Agent 会选中一个已经不存在的目标，最后得到“目标不存在”或者把内容写进隐藏区域。

在路由、Tab、弹窗或者编辑器组件变化时，正确做法是注销旧 Adapter，再注册新的：

```js
const unregister = plugin.registerUiAdapter(articleAdapter)

// 编辑器卸载时
unregister()
```

同一个页面可以同时注册多个 Adapter，例如：

```text
article-editor -> article.title、article.body
seo-panel     -> seo.title、seo.description
cover-picker  -> article.cover
```

Adapter `id` 在已注册期间不能重复。`targetId` 在同一个 Adapter 中也不能重复。

## 注册本地工具

如果页面还有专门能力，可以通过 `registerLocalTool` 告诉 Agent。它和 UI Adapter 不同：UI Adapter 负责“把内容写到哪里”，本地工具负责“执行某个页面动作”。

例如保存草稿：

```js
const unregister = plugin.registerLocalTool({
  name: 'article.save_draft',
  description: '保存当前文章草稿',
  policy: 'write',
  timeoutMs: 10_000,

  inputSchema: {
    type: 'object',
    properties: {
      silent: {
        type: 'boolean',
        description: '保存后是否不显示提示'
      }
    },
    additionalProperties: false
  },

  async execute(input, signal) {
    if (signal.aborted) {
      return { ok: false, error: '操作已取消' }
    }

    const silent = Boolean(input?.silent)
    await saveArticleDraft({ silent })

    return {
      ok: true,
      content: {
        saved: true
      }
    }
  }
})

// 页面卸载或功能关闭时
unregister()
```

本地工具返回格式只有两种：

```js
return { ok: true, content: { saved: true } }
```

```js
return { ok: false, error: '当前文章为空，无法保存' }
```

不要返回用户密码、Cookie、Token 或完整请求头。`content` 会进入 Agent 上下文。

## 插件方法和事件

业务页面常用的插件方法：

| 方法                                | 用途                             |
| ----------------------------------- | -------------------------------- |
| `plugin.ready`                      | 插件初始化和连接完成的 Promise   |
| `plugin.open()`                     | 打开悬浮对话窗口                 |
| `plugin.close()`                    | 关闭悬浮窗口                     |
| `plugin.sendMessage(text)`          | 由业务按钮主动发送一条消息       |
| `plugin.cancel()`                   | 停止当前请求                     |
| `plugin.registerUiAdapter(adapter)` | 注册页面写入目标，返回注销函数   |
| `plugin.registerLocalTool(tool)`    | 注册本地工具，返回注销函数       |
| `plugin.on(type, listener)`         | 监听插件事件，返回取消监听函数   |
| `plugin.destroy()`                  | 销毁插件、连接、适配器和挂载节点 |

监听写入结果和错误：

```js
plugin.on('ui-patch', (event) => {
  console.log('页面写入结果', event.data)
})

plugin.on('error', (event) => {
  console.error('智能助手出错', event.data.message)
})

plugin.on('ready', () => {
  console.log('WebAgent 已连接')
})
```

如果业务页面有自己的按钮，也可以直接触发对话：

```js
await plugin.sendMessage('把当前标题改成“西湖的晨与暮”')
```

## 多个框架和微前端

一个浏览器文档里只初始化一个插件实例：

```js
const plugin = WebAgentPlugin.init(config)
```

再次调用 `init()` 会返回已经存在的实例，不会创建第二个悬浮框。

React、Vue、Angular 子应用不要各自初始化插件。由主应用初始化一次，然后把同一个 `plugin` 实例传给需要注册 Adapter 的子应用。

如果子应用自己会卸载，只需要注销它注册的 Adapter：

```js
const unregister = plugin.registerUiAdapter(myAdapter)

onUnmounted(() => {
  unregister()
})
```

只有整个页面壳子销毁时，才调用 `plugin.destroy()`。

## Cloud Agent 管理后台配置

下面这些配置由平台管理员完成，不属于第三方页面代码。

建议新建一个专用 Agent，不要直接挂到普通聊天用的通用 Agent 上。

### 基础 Agent

Cloud Agent 管理后台只配置一个基础 Agent，例如模型、系统提示词、Skills 和其他
MCP Server。

WebAgent MCP 由 BFF 在创建 Cloud Session 后写入该 Session 的独立配置快照：

```text
http://127.0.0.1:8245/api/v1/webmcp/mcp?sessionId=<当前页面sessionId>
```

因此管理员不需要：

- 配置 `session_binding`
- 为每个用户复制 Agent
- 在 URL 中写固定 `sessionId`
- 把页面工具配置写入 Agent 模板

Cloud Agent 需要支持 Session 更新接口完整替换 `agent.mcp_servers` 和
`agent.tools`。BFF 会保留 Agent 原有的其他 MCP Server 和工具配置。

Cloud Agent 和 WebAgent 不在同一台机器时，把 `WEB_AGENT_URL` 中的
`127.0.0.1` 换成 Cloud Agent 可以访问的稳定内网地址。

### 系统提示词

可以直接使用下面这版：

```text
你是页面操作智能体，负责理解用户需求，并通过 WebAgent MCP 操作当前浏览器页面。

当前页面可能提供三类工具：
- page-agent-tool：通过 browserState 观察页面，再使用 fill、select、click 等通用动作。
- rich_text.list_editors / rich_text.select_text / rich_text.format：通过浏览器 Range 选择并格式化富文本中的指定文字，不需要拖选。
- ui.list_targets / ui.apply_patch：业务页面注册的语义化页面目标。

执行规则：
1. 给已有富文本设置局部格式时，优先使用 rich_text.format；不要要求用户手动拖选文字。
2. 如果 ui.list_targets 可用，查看当前页面是否注册了业务目标。
3. 有匹配的业务目标时优先使用 ui.apply_patch。
4. 没有业务目标时再使用 page-agent-tool：先调用 browserState，根据返回的元素编号和标签填写页面。
5. 每次 click、fill、select 前使用最新的 browserState；DOM 变化后不要继续使用旧编号。
6. 不要使用 Write、Edit 或 Bash 创建 HTML 文件来代替页面操作。
7. 工具失败时直接说明原因，不要声称页面已经修改成功。
8. 只有用户明确要求生成独立文件时，才允许写工作区文件。
```

### 工具权限

如果 Cloud Agent 当前版本需要显式配置 MCP 工具权限，在 Agent 的 `tools` 中加入：

```json
{
  "type": "mcp_toolset",
  "mcp_server_name": "web_agent",
  "default_config": {
    "enabled": true,
    "permission_policy": {
      "type": "always_allow"
    }
  },
  "configs": [
    {
      "name": "ui.list_targets",
      "permission_policy": {
        "type": "always_allow"
      }
    },
    {
      "name": "ui.apply_patch",
      "permission_policy": {
        "type": "always_allow"
      }
    },
    {
      "name": "page-agent-tool",
      "permission_policy": {
        "type": "always_allow"
      }
    },
    {
      "name": "rich_text.list_editors",
      "permission_policy": {
        "type": "always_allow"
      }
    },
    {
      "name": "rich_text.select_text",
      "permission_policy": {
        "type": "always_allow"
      }
    },
    {
      "name": "rich_text.format",
      "permission_policy": {
        "type": "always_allow"
      }
    }
  ]
}
```

管理后台保存 Agent 后，BFF 的 `CLOUD_AGENT_AGENT_VERSION` 建议留空，否则会继续读取旧版本快照。

## 后台 BFF 需要提供的配置

这些配置放在后端，不要放进浏览器：

```dotenv
AGENT_SERVER_PORT=8245
CORS_ORIGINS=*
AGENT_SERVER_API_KEY=

CLOUD_AGENT_BASE_URL=http://127.0.0.1:8080
CLOUD_AGENT_TOKEN=
CLOUD_AGENT_AGENT_ID=<WebAgent 专用 Agent ID>
CLOUD_AGENT_AGENT_VERSION=
CLOUD_AGENT_ENVIRONMENT_ID=env_dev
```

允许任意第三方页面跨域时使用 `CORS_ORIGINS=*`。也可以改成明确的白名单：

```dotenv
CORS_ORIGINS=http://localhost:8345
```

多个域名用逗号分隔。

Cloud Agent Token 只放在 BFF 服务端。浏览器只拿 BFF 的短期访问 Token。

## 页面连接后面的过程

页面加载插件以后：

1. 插件按 `pageToolsMode` 注册 `page-agent-tool`、`rich_text.*` 和/或
   `ui.list_targets`、`ui.apply_patch`。
2. 插件使用 WebAgent 地址建立一个浏览器会话。
3. WebAgent 返回当前页面独立的 `sessionId`。
4. 插件请求 BFF 为这个页面创建 Cloud Session。
5. BFF 把 `page_session_id=<页面 sessionId>` 写入 Cloud Session metadata。
6. BFF 读取基础 Agent 配置，生成当前 Session 完整的 `mcp_servers` 和 `tools`。
7. BFF 通过 Session 更新接口提交数组，WebAgent URL 写入当前页面的具体
   `sessionId`。
8. Cloud Agent 使用更新后的 Session 快照调用 WebAgent。
9. WebAgent 按 URL 中的 `sessionId` 找到当前页面，转发工具列表和工具调用。
10. 浏览器执行通用页面工具、`rich_text.*` 或 UI Adapter，再把结果返回给 Cloud Agent。

页面刷新后 OpenTiny 会生成新的 `sessionId`，插件会创建新的 Cloud Session 和 MCP
连接。旧会话由 BFF 归档。这个流程天然支持同一站点同时打开多个标签页，不需要再
给每个页面配置 `clientKey`。

## 怎么确认前端已经接好

打开页面后，在 BFF 上看 WebAgent 状态：

```text
GET http://127.0.0.1:8245/api/v1/webmcp/ping
```

应该能看到：

```json
{
  "clientSessions": ["页面 sessionId"],
  "remoterSessions": []
}
```

如果 `clientSessions` 里没有当前页面，先不要继续查 Cloud Agent。说明浏览器还没有
成功连到 WebAgent，或者页面已经刷新、旧 `sessionId` 已失效。

可以进一步查看当前页面注册的工具：

```text
GET http://127.0.0.1:8245/api/v1/webmcp/tools?sessionId=<当前页面sessionId>
```

正常情况下会看到：

- `generic`：`page-agent-tool`、`rich_text.list_editors`、`rich_text.select_text`、`rich_text.format`
- `adapter`：`ui.list_targets`、`ui.apply_patch`，以及三个 `rich_text.*` 工具
- `hybrid`：上述全部工具

## 常见问题

### 对话框显示“智能助手连接失败”

按顺序检查：

- BFF 是否启动
- `cloudAgent.bffBaseUrl` 或构建环境变量是否指向正确的绝对地址
- `auth.tokenProvider` 是否拿到了 Token
- BFF 的 `AGENT_SERVER_API_KEY` 是否和页面 Token 一致
- BFF 的 `CORS_ORIGINS` 是否设置为 `*` 或包含当前页面 Origin
- BFF 是否配置了 `CLOUD_AGENT_TOKEN` 和 `CLOUD_AGENT_AGENT_ID`

### Agent 写了一篇 HTML，没有填页面

常见原因有三个：

1. Cloud Agent 版本不支持 Session 更新 `agent.mcp_servers` 和 `agent.tools`。
2. BFF 创建 Session 后的 MCP 配置更新失败，Session 被归档。
3. 模型没有调用 `ui.list_targets`，直接退回到 `Write`。

先检查管理后台配置和系统提示词，再检查 Cloud Agent 的 MCP 运行日志。不要通过手工复制文章内容来绕过这个问题，否则链路没有被真正验证。

### 返回 `SESSION_NOT_FOUND`

Cloud Agent 连到了 BFF，但 BFF 没有找到对应的页面。检查：

- 页面是否已经打开
- 页面插件是否初始化完成
- BFF 是否成功更新了当前 Cloud Session 的 WebAgent MCP URL
- 更新后的 URL 是否包含当前页面的 `sessionId`
- Cloud Agent 和浏览器是否连接到同一个 WebAgent 实例
- BFF 是否刚重启过，而页面还没有重新加载

### 返回“未知的页面适配器”

Agent 使用的 `adapterId` 没有注册，或者对应编辑器已经卸载。检查传给 `registerUiAdapter` 的 `id`，并保证 Adapter 只在编辑器存在时注册。

### 返回“未知的页面写入目标”

目标 ID 不在 `listTargets()` 返回结果里。常见原因是路由切换后还保留了旧 Adapter，或者 `listTargets()` 用了重复、动态变化的目标 ID。

### 页面内容变了，但 React/Vue 状态没变

`apply` 里只改了 DOM，没有改框架状态。下一次组件更新会把 DOM 覆盖回来。要调用 `setState`、Vue 响应式对象或者宿主自己的 store。

### 图片或表格地址写进去后显示不出来

检查 `value` 的类型。图片目标通常要求 `http://`、`https://` 或 `data:image/` 地址。表格目标要做结构校验，不要让 `apply` 接受任意对象。

### 刷新页面后 Cloud Agent 找不到页面

页面刷新会断开旧 WebAgent 会话并生成新的 `sessionId`。插件重新初始化后会创建新的
Cloud Session；等页面连接完成，再检查 `clientSessions` 中是否出现新的页面 ID。

### 工具返回 `Request timed out`

常见原因是页面刷新、服务端重启或网络切换后，旧页面会话已经失效，但 Cloud Agent
仍绑定着旧的 `pageSessionId`。先检查：

```text
GET /api/v1/webmcp/tools?sessionId=<当前页面sessionId>
```

如果长时间无响应，说明该页面客户端已经失效。刷新浏览器页面重新建立会话；如果
Cloud Agent 里已有卡住的运行任务，先取消或归档旧 Session。

### 富文本局部格式没有生效

不要使用 `page-agent-tool.fill` 去格式化已有段落，它只能整体替换编辑区。应调用
`rich_text.list_editors`、`rich_text.select_text`、`rich_text.format`。如果目标
编辑器有独立文档模型且浏览器 Range 命令被覆盖，再为该编辑器注册 UI Adapter。

## 上线前检查

- 业务页面只在编辑器打开时注册 Adapter。
- React/Vue/Angular 的 `apply` 更新的是业务状态，不是只改 DOM。
- Adapter 和 local tool 在组件卸载时注销。
- 页面切换不会重复初始化插件。
- BFF 能成功更新当前 Cloud Session 的 `agent.mcp_servers` 和 `agent.tools`。
- Session 快照中的 WebAgent URL 包含当前页面 `sessionId`。
- BFF 的 `CORS_ORIGINS` 已按需求设置为 `*` 或生产域名白名单。
- Cloud Agent Token 没有进入前端打包产物。
- 已经在真实 Cloud Agent MCP 运行时上验证了 `ui.list_targets` 和 `ui.apply_patch`。
- 富文本页面已验证 `rich_text.list_editors`、`rich_text.select_text` 和
  `rich_text.format`，无需鼠标拖选即可修改指定文字范围。
- 实现 `resolveElement` 的 Adapter 已验证写入时显示光标和目标高亮，并在结束后清理遮罩。
- 助手收起后再次打开仍保留消息、展开状态和滚动位置；停止生成后不再显示进度状态。
- 失败时页面不会被误报为“写入成功”。
- 测试过空值、超长正文、不存在的 target、已关闭的编辑器以及网络断开。
