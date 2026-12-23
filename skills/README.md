# Web Agent 技能使用说明

这套技能包包含两个独立指令：

| 指令                | 用途                              |
| ------------------- | --------------------------------- |
| `web-agent-install` | 检查目标项目并接入 Web Agent 插件 |
| `web-agent-doc`     | 查阅接入文档、配置说明和排障方案  |

## 一、安装技能

```bash
npx skills add wangbin930621/web-agent -g -y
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
npx skills add wangbin930621/web-agent -g -y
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

适合普通表单页面，由 AI 自己观察和操作页面，不注册 UI Adapter：

```text
/web-agent-install 使用 generic 模式接入当前项目，让 AI 自己操作页面
```

### Adapter 模式

适合 React、Vue、Angular 受控表单、富文本编辑器和需要业务校验的字段：

```text
/web-agent-install 使用 adapter 模式接入文章编辑器，标题和正文必须通过页面状态写入
```

### 混合模式

普通页面由 AI 自主操作，重要字段通过 UI Adapter 确定性写入：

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

## 六、`web-agent-doc`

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

## 七、三种页面模式

| 模式      | 怎么使用                                                                 | 区别                                                    | 适合的页面                                          |
| --------- | ------------------------------------------------------------------------ | ------------------------------------------------------- | --------------------------------------------------- |
| `generic` | 配置 `pageToolsMode: 'generic'`，不用注册 UI Adapter                     | AI 自己识别页面元素并填写、点击，不需要提前定义字段     | 普通表单、搜索页、演示页面                          |
| `adapter` | 配置 `pageToolsMode: 'adapter'`，并通过 `registerUiAdapter` 注册可写字段 | AI 只能修改你声明过的字段，写入逻辑由页面自己的代码处理 | React、Vue 等受控表单，富文本编辑器，需要校验的字段 |
| `hybrid`  | 配置 `pageToolsMode: 'hybrid'`，只给重要字段注册 UI Adapter              | 普通操作由 AI 自己完成，重要字段走页面指定的写入逻辑    | 既有普通页面操作，又有重点业务字段的页面            |

### 怎么选择

- 想最快接入，让 AI 自己操作页面：使用 `generic`。
- 要求 AI 只能改指定字段，或者页面使用 React、Vue 状态管理：使用 `adapter`。
- 希望普通页面能自动操作，同时保证标题、正文等关键字段稳定写入：使用 `hybrid`。

`generic` 不需要编写页面字段映射；`adapter` 必须注册 Adapter；`hybrid` 按需注册即可。
插件默认使用 `hybrid`，接入时建议显式填写需要的模式。

## 八、运行配置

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
