# 自研 Cloud Agent + WebAgent 接入

## 全局配置

所有前端和 BFF 环境变量统一放在仓库根目录的 `.env`：

```bash
cp .env.example .env
```

BFF 负责 Cloud Agent Token、Agent、Environment、Session 和 WebAgent MCP 绑定。

## 多环境配置

支持三套环境：

| 环境 | 配置文件          | 启动命令              | UMD 构建命令                          |
| ---- | ----------------- | --------------------- | ------------------------------------- |
| 开发 | `.env`            | `pnpm dev`            | `pnpm build:plugin-skill:development` |
| 测试 | `.env.test`       | `pnpm dev:test`       | `pnpm build:plugin-skill:test`        |
| 正式 | `.env.production` | `pnpm dev:production` | `pnpm build:plugin-skill:production`  |

首次使用时从示例复制并填写真实域名和 Token：

```bash
cp .env.test.example .env.test
cp .env.production.example .env.production
```

服务端按 `APP_ENV` 优先加载 `.env.<APP_ENV>`，缺失项回退到 `.env`。Vite 和
插件构建使用 `--mode development|test|production` 加载对应环境文件。

各环境 UMD 技能包分别输出到：

```text
artifacts/development/web-agent-skills.zip
artifacts/test/web-agent-skills.zip
artifacts/production/web-agent-skills.zip
```

## 前端配置

在根目录 `.env` 中配置：

```dotenv
VITE_USE_FIXTURE=false
VITE_WEB_AGENT_ENDPOINT=https://your-own-web-agent.example.com/api/v1/webmcp/mcp
VITE_WEB_AGENT_TOKEN=
VITE_PAGE_TOOLS_MODE=hybrid
VITE_MANIFEST_ENDPOINT=http://localhost:8245/api/v1/plugin/manifests/current
VITE_CLOUD_AGENT_BFF_BASE_URL=http://localhost:8245/api/v1/agent
VITE_PLUGIN_BFF_TOKEN=development-bff-token
```

同一份 `.env` 还需要 Cloud Agent 配置：

```dotenv
CLOUD_AGENT_TOKEN=
CLOUD_AGENT_BASE_URL=http://127.0.0.1:8090
CLOUD_AGENT_AGENT_ID=
CLOUD_AGENT_AGENT_VERSION=
CLOUD_AGENT_ENVIRONMENT_ID=
CLOUD_AGENT_VAULT_IDS=
CLOUD_AGENT_AUTO_APPROVE=true

WEB_AGENT_URL=https://your-own-web-agent.example.com/api/v1/webmcp/mcp
```

`CLOUD_AGENT_TOKEN` 和 `CLOUD_AGENT_AGENT_ID` 是必填项。
`CLOUD_AGENT_ENVIRONMENT_ID` 留空时，BFF 会创建一个页面工具专用 Environment。
模型、System Prompt、Skills 和工具都在 Cloud Agent 管理后台的固定 Agent 上配置，
BFF 不会再创建或克隆 Agent。

`VITE_PLUGIN_BFF_TOKEN` 对应 BFF 的 `AGENT_SERVER_API_KEY`。

第三方页面构建 UMD 时，还需要配置第三方浏览器可访问的绝对地址：

```dotenv
VITE_PLUGIN_WEB_AGENT_ENDPOINT=https://web-agent.example.com/api/v1/webmcp/mcp
VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL=https://web-agent.example.com/api/v1/agent
CORS_ORIGINS=*
```

`VITE_PLUGIN_*` 会在 UMD 构建时写入默认连接地址。不要使用相对地址，否则插件
会向第三方页面自己的域名发送请求。`CORS_ORIGINS=*` 允许任意第三方页面跨域；
服务端仍会针对具体请求返回对应 Origin，以兼容浏览器凭据模式。

`CLOUD_AGENT_AGENT_VERSION` 留空时，BFF 会读取 Agent 最新版本，并在创建 Session
时固定该数字版本。也可以填写数字版本，强制使用指定快照。

`VITE_WEB_AGENT_ENDPOINT` 和 `WEB_AGENT_URL` 必须指向你们自己部署的 WebAgent。
当前 WebAgent 已实现在 NestJS BFF 中，对应路由：

```text
/api/v1/webmcp/ping
/api/v1/webmcp/mcp
/api/v1/webmcp/sse
/api/v1/webmcp/messages
/api/v1/webmcp/list
/api/v1/webmcp/client
/api/v1/webmcp/tools
```

浏览器通常配置本地地址：

```dotenv
VITE_WEB_AGENT_ENDPOINT=http://127.0.0.1:8245/api/v1/webmcp/mcp
```

Cloud Agent 管理后台只配置基础 Agent。BFF 创建 Session 后，会通过 Session 更新
接口，把当前页面的具体 MCP URL 写入该 Session：

```text
http://127.0.0.1:8245/api/v1/webmcp/mcp?sessionId=<当前页面 sessionId>
```

Agent 模板不需要配置 `session_binding`。Cloud Agent 只需要支持 Session 更新接口
完整替换 `agent.mcp_servers` 和 `agent.tools`。

Cloud Agent 部署在其他机器或容器中时，应使用稳定的内网域名或固定地址，
不要使用会随 DHCP 变化的开发机 IP：

```text
http://YOUR_STABLE_INTERNAL_HOST:8245/api/v1/webmcp/mcp
```

代码中不再提供第三方 WebAgent 默认地址。`VITE_WEB_AGENT_TOKEN` 是浏览器
连接 WebAgent 的短期 Token；未启鉴权时可以留空。

`VITE_MANIFEST_ENDPOINT` 由本项目的 NestJS BFF 提供。本地默认地址是：

```text
http://localhost:8245/api/v1/plugin/manifests/current
```

生产环境替换成部署后的 BFF 地址。如果 Cloud Agent 访问的 WebAgent 也启用了
Bearer 鉴权，凭证应配置为 Cloud Agent Vault，并把 Vault ID 配置到 BFF 的
`CLOUD_AGENT_VAULT_IDS`。

## 启动前端

```bash
pnpm dev
```

根目录的 `pnpm dev` 会同时启动：

- Playground：默认 `http://localhost:8345`
- Cloud Agent BFF：默认 `http://localhost:8245`

页面显示：

```text
已启用自研 Cloud Agent、WebAgent 和 OpenTiny WebMCP
```

## 数据流

1. 插件按 `VITE_PAGE_TOOLS_MODE` 在页面注册 `page-agent-tool`、
   `rich_text.*` 和/或 `ui.list_targets`、`ui.apply_patch`。
2. `WebMcpClient` 连接 WebAgent，返回页面 `sessionId`。
3. 插件请求 BFF `/sessions/{sessionId}/prepare`。
4. BFF 使用固定 Agent 创建 Cloud Session，并写入
   `metadata.page_session_id=<页面 sessionId>`。
5. BFF 读取基础 Agent 的 MCP 和工具配置，构造当前 Session 专用的完整数组。
6. BFF 更新当前 Session：
   `agent.mcp_servers` 中的 WebAgent URL 写入具体 `sessionId`，
   `agent.tools` 包含对应 `mcp_toolset`。
7. 用户消息经由 BFF 发送给 Cloud Agent。
8. Cloud Agent 通过
   `/api/v1/webmcp/mcp?sessionId=<页面 sessionId>` 调用 WebAgent。
9. BFF 把 Cloud Agent 事件转换后通过 SSE 返回插件。

`CLOUD_AGENT_TOKEN` 不得出现在任何 `VITE_*` 变量中。
