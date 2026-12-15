# 自研 Cloud Agent 与 WebAgent 接入

## 职责划分

- Cloud Agent：模型推理、Agent Loop、Skills、MCP 工具选择与执行。
- WebAgent：管理浏览器页面连接，把当前 Cloud Session 的 MCP 请求转发到对应页面。
- OpenTiny WebMCP：初始化页面工具、连接 WebAgent，并提供通用页面工具或 UI Adapter。
- 插件：悬浮对话界面、页面工具模式、业务 Adapter、BFF 通信。
- BFF：保存 Cloud Agent Token、创建与关闭 Cloud Session、转发并格式化 SSE。

## Cloud Agent 管理后台配置

Cloud Agent 后台只配置一个固定 Agent，不需要为每个用户单独配置。

### MCP Server

```json
{
  "name": "web_agent",
  "type": "http",
  "url": "http://127.0.0.1:8245/api/v1/webmcp/mcp",
  "session_binding": {
    "query": {
      "sessionId": "{{session.metadata.page_session_id}}"
    }
  },
  "enabled": true
}
```

`session_binding` 由 Cloud Agent 在建立每个 Session 的 MCP Client 时解析。
实际连接地址会变成：

```text
http://127.0.0.1:8245/api/v1/webmcp/mcp?sessionId=<当前页面 sessionId>
```

管理后台不能写：

```text
?clientKey=web-agent
?sessionId=某一个固定页面的 sessionId
```

### MCP 工具权限

按页面工具模式配置所需的 `mcp_toolset`。默认 `hybrid` 模式需要：

```json
{
  "type": "mcp_toolset",
  "mcp_server_name": "web_agent",
  "configs": [
    {
      "name": "page-agent-tool",
      "enabled": true,
      "permission_policy": { "type": "always_allow" }
    },
    {
      "name": "ui.list_targets",
      "enabled": true,
      "permission_policy": { "type": "always_allow" }
    },
    {
      "name": "ui.apply_patch",
      "enabled": true,
      "permission_policy": { "type": "always_allow" }
    }
  ]
}
```

如果页面只用通用工具，保留 `page-agent-tool`；只用业务 Adapter，保留两个
`ui.*` 工具。

BFF 的 `CLOUD_AGENT_AGENT_ID` 指向上面的 Agent。BFF 只创建 Cloud Session，
不会读取、克隆或改写该 Agent 的 MCP 配置。

`CLOUD_AGENT_AGENT_VERSION` 建议留空，让 BFF 始终使用 Agent 最新版本。

## 页面连接流程

1. 浏览器启动 OpenTiny `WebMcpClient`，连接 WebAgent。
2. WebAgent 返回当前页面的 `sessionId`。
3. 插件调用 BFF：

   ```text
   POST /api/v1/agent/sessions/{pageSessionId}/prepare
   ```

4. BFF 用固定 Agent 创建 Cloud Session，并写入：

   ```json
   {
     "metadata": {
       "page_session_id": "page-xxx"
     }
   }
   ```

5. Cloud Agent 为该 Session 创建独立 MCP 连接。
6. `session_binding` 把 `page_session_id` 填入 MCP 地址的 `sessionId` 参数。
7. WebAgent 按 `sessionId` 找到页面，转发 `tools/list` 和 `tools/call`。

页面刷新后，OpenTiny 会生成新的页面 `sessionId`，插件会创建新的 Cloud Session
和新的 MCP 连接。旧连接由 BFF 在页面关闭或刷新时归档。

## 多用户隔离

```text
Cloud Session A -> MCP Client A -> /mcp?sessionId=page-A -> 浏览器页面 A
Cloud Session B -> MCP Client B -> /mcp?sessionId=page-B -> 浏览器页面 B
```

两个 Session 共用 Agent 模板和 MCP Server 配置，但连接地址不同。模型工具参数里
没有 `sessionId`，因此模型不能把内容写到另一个页面。

## 网络要求

管理后台中的 WebAgent 地址必须是 Cloud Agent 服务端可访问的地址：

- Cloud Agent 与 WebAgent 同机：可用 `127.0.0.1`
- 分开部署：使用稳定内网域名或固定内网地址
- 不要使用会随 DHCP 变化的开发机地址

## BFF 环境变量

```dotenv
AGENT_SERVER_PORT=8245
CLOUD_AGENT_BASE_URL=http://127.0.0.1:8080
CLOUD_AGENT_TOKEN=
CLOUD_AGENT_AGENT_ID=
CLOUD_AGENT_AGENT_VERSION=
CLOUD_AGENT_ENVIRONMENT_ID=
CLOUD_AGENT_AUTO_APPROVE=true
```

`WEB_AGENT_URL` 只用于生成浏览器能力清单，不再作为 Cloud Agent 的动态 MCP 路由
配置，也不能带 `clientKey`。

## 常见错误

### `SESSION_NOT_FOUND`

Cloud Agent 已经连接 WebAgent，但 WebAgent 当前没有对应浏览器页面。检查：

- 浏览器插件是否已完成初始化
- Cloud Session 的 `metadata.page_session_id` 是否与页面一致
- 页面是否刷新或关闭导致旧 `sessionId` 已失效
- Cloud Agent 与 BFF 是否指向同一个 WebAgent 实例

### MCP 连接 URL 没有 `sessionId`

说明 Cloud Agent 版本还不支持 `session_binding`，或者 Agent 管理配置中没有配置
`session_binding.query`。仅改 BFF 无法解决这个问题。

### MCP 工具不可见

先检查 Agent 是否配置了对应的 `mcp_toolset`，再检查 Cloud Agent 是否能访问 MCP
基础地址。对于带 `session_binding` 的 Server，Agent 级连接测试返回的是配置校验
结果（`verification: "config"`），不能验证某个具体页面的工具列表；真实连接、
工具发现和调用应从 Cloud Session 验证。

## 流式响应

BFF 会先订阅 Cloud Session 的 SSE，再发送 `user.message`，避免漏掉页面工具调用和
模型增量输出。回合在 `session.status_idle` 时结束；当
`CLOUD_AGENT_AUTO_APPROVE=true` 时，BFF 自动确认 `always_ask` 请求。
