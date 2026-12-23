# Web Agent 技能使用说明

这套技能包包含两个独立指令：

| 指令                | 用途                              |
| ------------------- | --------------------------------- |
| `web-agent-install` | 检查目标项目并接入 Web Agent 插件 |
| `web-agent-doc`     | 查阅接入文档、配置说明和排障方案  |

## 一、安装技能

```bash
npx skills add bin-core/web-agent -g -y
```

### 检查安装结果

```bash
npx skills list -g
```

列表中应出现：

```text
web-agent-install
web-agent-doc
```

## 二、更新技能

重新执行安装命令即可更新：

```bash
npx skills add bin-core/web-agent -g -y
```

## 三、删除技能

```bash
npx skills remove web-agent-install web-agent-doc -g -y
```

## 四、调用方式

不同客户端使用不同的调用前缀：

- Claude Code、Cursor 等客户端：`/web-agent-install`
- Codex：`$web-agent-install`
- 不支持显式前缀的客户端：直接用自然语言描述任务

## 五、`web-agent-install`

`web-agent-install` 用于把 Web Agent 插件实际接入目标项目。它会修改目标
项目，包括复制 UMD 文件、添加初始化代码、接入 Token 获取流程和验证页面连接。

### 基本用法

```text
/web-agent-install 将 Web Agent 插件接入当前项目
```

Codex：

```text
$web-agent-install 将 Web Agent 插件接入当前项目
```

### 通用页面模式

适合普通表单、列表和原生富文本页面。由 AI 自己观察和操作页面，不注册 UI Adapter。
该模式除了 `page-agent-tool`，还会提供通用 `rich_text.*` 工具，用于按文本范围选择并设置格式：

```text
/web-agent-install 使用 generic 模式接入当前项目，让 AI 自己操作页面
```

### Adapter 模式

适合 React、Vue、Angular 受控表单、业务校验字段和需要读写框架状态的组件。建议在 Adapter 中实现 `resolveElement(targetId)`，这样写入时会显示光标和目标高亮：

```text
/web-agent-install 使用 adapter 模式接入文章编辑器，标题和正文必须通过页面状态写入
```

### 混合模式

普通页面由 AI 自主操作，重点字段通过 UI Adapter 确定性写入；通用富文本格式化仍可使用 `rich_text.*`，不要求为每种编辑器单独做适配：

```text
/web-agent-install 使用 hybrid 模式接入，普通表单交给 AI 操作，正文编辑器注册 UI Adapter
```

### 指定运行参数

可以在请求中直接提供：

```text
/web-agent-install 将插件接入当前 React 项目：

tenantId：tenant-a
appId：article-editor
页面模式：hybrid
Token：通过已有接口 /api/plugin-token 获取
```

第三方页面不能默认请求自己的域名。构建 UMD 前，通过环境变量配置服务地址：

```env
VITE_PLUGIN_WEB_AGENT_ENDPOINT=https://web-agent.example.com/api/v1/webmcp/mcp
VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL=https://web-agent.example.com/api/v1/agent
```

这两个地址必须是第三方浏览器能够访问的绝对地址。服务端跨域配置使用：

```env
CORS_ORIGINS=*
```

按环境生成 UMD 技能包：

```bash
pnpm build:plugin-skill:development
pnpm build:plugin-skill:test
pnpm build:plugin-skill:production
```

产物分别位于 `artifacts/<environment>/web-agent-skills.zip`。

如果没有提供 Token 获取接口，安装指令会根据项目现有认证方式生成
`auth.tokenProvider`。不要把长期 Cloud Agent Token 写进浏览器代码。

## 六、通用能力

### 通用富文本工具

所有页面模式都会注册以下工具，包括 `generic`：

| 工具                     | 作用                                      |
| ------------------------ | ----------------------------------------- |
| `rich_text.list_editors` | 查找页面上的富文本编辑区                  |
| `rich_text.select_text`  | 通过浏览器 Selection / Range 选中指定文字 |
| `rich_text.format`       | 给选中文字设置加粗、斜体、颜色等格式      |

例如用户说“把第二段的清晨改成红色并加粗”，模型可以调用：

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

插件会定位 DOM 文本节点，用 Range 建立选区，再执行浏览器编辑命令，不需要用户或模型拖选鼠标。

### UI Adapter 写入反馈

`adapter` 和 `hybrid` 模式中，`registerUiAdapter` 可以额外实现：

```js
resolveElement(targetId) {
  return document.querySelector(`[data-web-agent-target="${targetId}"]`)
}
```

只要返回目标 DOM 元素，写入前就会显示光标移动、目标边框和点击动画。`hybrid` 模式复用 OpenTiny 遮罩，纯 `adapter` 模式使用插件自带兜底效果。该能力与文章编辑器无关，适用于表单、按钮、表格单元格、设置项等任意页面元素。

### 助手会话状态

- 点击收起或关闭助手只隐藏面板，不会销毁对话、执行过程、滚动位置或输入草稿。
- 停止生成或请求失败后，会结束运行状态并移除“正在调用工具”等进度提示。
- 只有刷新页面、调用 `plugin.destroy()` 或服务端判定页面会话失效时，才会结束当前页面会话。

## 七、`web-agent-doc`

`web-agent-doc` 只查阅内置文档和提供方案，不会修改目标项目。需要真正执行
接入时，应使用 `web-agent-install`。

### 查阅完整接入流程

```text
/web-agent-doc 查阅 Web Agent 插件完整接入流程
```

### 比较页面模式

```text
/web-agent-doc generic、adapter、hybrid 三种模式有什么区别？
```

### 查询 React 接入

```text
/web-agent-doc React 项目如何接入并注册 UI Adapter？
```

### 查询 Vue 接入

```text
/web-agent-doc Vue 项目中如何同步响应式状态？
```

### 查询后端配置

```text
/web-agent-doc Cloud Agent BFF 需要哪些环境变量？
```

### 查询 Token 安全配置

```text
/web-agent-doc 生产环境如何安全配置访问 Token？
```

### 排查错误

```text
/web-agent-doc 页面提示 SESSION_NOT_FOUND 怎么排查？
```

```text
/web-agent-doc 为什么模型只写文件，没有修改页面？
```

```text
/web-agent-doc 为什么 React 页面内容又被覆盖回旧值？
```

## 八、三种页面模式

| 模式      | 怎么使用                                                                 | 区别                                                           | 适合的页面                                 |
| --------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------ |
| `generic` | 配置 `pageToolsMode: 'generic'`，不用注册 UI Adapter                     | 提供 `page-agent-tool` 和 `rich_text.*`，AI 自主识别页面并操作 | 普通表单、搜索页、演示页面、常见富文本页面 |
| `adapter` | 配置 `pageToolsMode: 'adapter'`，并通过 `registerUiAdapter` 注册可写字段 | 提供 `ui.*` 和 `rich_text.*`，业务字段由页面代码处理           | React、Vue 等受控表单，需要业务校验的组件  |
| `hybrid`  | 配置 `pageToolsMode: 'hybrid'`，只给重要字段注册 UI Adapter              | 提供 `page-agent-tool`、`rich_text.*`、`ui.*`                  | 既有普通页面操作，又有重点业务字段的页面   |

### 怎么选择

- 想最快接入，让 AI 自己操作页面：使用 `generic`。
- 要求 AI 只能改指定字段，或者页面使用 React、Vue 状态管理：使用 `adapter`。
- 希望普通页面能自动操作，同时保证标题、正文等关键字段稳定写入：使用 `hybrid`。

`generic` 不需要编写页面字段映射；`adapter` 必须注册 Adapter；`hybrid` 按需注册即可。
三种模式都可以使用 `rich_text.list_editors`、`rich_text.select_text` 和 `rich_text.format`。
插件默认使用 `hybrid`，接入时建议显式填写需要的模式。

## 九、运行配置

插件初始化需要的核心参数：

| 参数                    | 说明                                 |
| ----------------------- | ------------------------------------ |
| `tenantId`              | 平台分配的租户标识                   |
| `appId`                 | 当前应用的唯一标识                   |
| `pageToolsMode`         | `generic`、`adapter` 或 `hybrid`     |
| `agentEndpoint`         | 可选，使用构建时注入的 WebAgent 地址 |
| `cloudAgent.bffBaseUrl` | 可选，使用构建时注入的 BFF 地址      |
| `auth`                  | 浏览器获取短期 BFF Token 的配置      |

常见配置示例：

```js
const plugin = WebAgentPlugin.init({
  tenantId: 'tenant-a',
  appId: 'article-editor',
  locale: 'zh-CN',
  title: '内容智能助手',
  pageToolsMode: 'generic',
  auth: {
    tokenProvider: () => getShortLivedPluginToken()
  }
})
```

需要针对某个页面单独覆盖时，也可以直接在 `WebAgentPlugin.init()` 中传入
`agentEndpoint` 或 `cloudAgent.bffBaseUrl`。
