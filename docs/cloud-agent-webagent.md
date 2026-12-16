# 自研 Cloud Agent 与 WebAgent 接入

## 职责划分

- Cloud Agent：模型推理、Agent Loop、Session 快照、MCP 工具执行。
- WebAgent：管理浏览器页面连接，把 MCP 请求转发到对应页面。
- OpenTiny WebMCP：注册页面工具，建立浏览器与 WebAgent 的连接。
- 插件：悬浮对话界面、页面工具模式、业务 Adapter。
- BFF：创建 Cloud Session，并为当前 Session 写入具体的 WebAgent MCP 配置。

## Cloud Agent 配置

Cloud Agent 管理后台只维护一个基础 Agent：

- 模型和系统提示词
- Skills
- 其他 MCP Server
- 其他工具权限

管理员不需要配置 `session_binding`，也不需要为每个用户复制 Agent。

BFF 的 `CLOUD_AGENT_AGENT_ID` 指向这个基础 Agent。

`CLOUD_AGENT_AGENT_VERSION` 留空时，BFF 会读取 Agent 最新版本，并在创建 Session
时固定该数字版本，避免读取配置和创建 Session 之间发生版本漂移。

## 页面连接流程

1. 浏览器启动 OpenTiny `WebMcpClient`，连接 WebAgent。
2. WebAgent 返回当前页面的 `sessionId`。
3. 插件调用 BFF：

   ```text
   POST /api/v1/agent/sessions/{pageSessionId}/prepare
   ```

4. BFF 读取固定 Agent 配置，并创建 Cloud Session：

   ```json
   {
     "agent": {
       "id": "agent_xxx",
       "type": "agent",
       "version": 12
     },
     "environment_id": "env_dev",
     "metadata": {
       "page_session_id": "page-xxx",
       "source": "web-agent-plugin"
     }
   }
   ```

5. BFF 构造当前 Session 专用的完整 `mcp_servers` 和 `tools`。
6. BFF 更新当前 Session：

   ```text
   POST /api/v1/cloud/sessions/{cloudSessionId}
   ```

   ```json
   {
     "agent": {
       "mcp_servers": [
         {
           "name": "web_agent",
           "type": "http",
           "url": "http://127.0.0.1:8245/api/v1/webmcp/mcp?sessionId=page-xxx",
           "enabled": true
         }
       ],
       "tools": [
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
       ]
     }
   }
   ```

7. Cloud Agent 使用更新后的 Session 快照执行后续 turn。
8. WebAgent 按 URL 中的 `sessionId` 找到页面并转发 MCP 请求。

`mcp_servers` 和 `tools` 在 Session 更新接口中都是完整替换。BFF 会先读取基础
Agent 配置，合并其他 MCP Server 和工具后再提交，避免覆盖已有能力。

如果 Session 创建成功但配置更新失败，BFF 会立即归档该 Session。

## 多用户隔离

```text
Cloud Session A
  snapshot.mcp_servers.web_agent.url
  = /api/v1/webmcp/mcp?sessionId=page-A

Cloud Session B
  snapshot.mcp_servers.web_agent.url
  = /api/v1/webmcp/mcp?sessionId=page-B
```

Cloud Agent 模板保持不变。每个 Session 只修改自己的运行配置快照。

页面刷新后，OpenTiny 生成新的 `pageSessionId`。插件创建新的 Cloud Session，BFF
将新页面 ID 写入新 Session 的 WebAgent MCP URL。页面关闭时归档对应 Cloud Session。

## Cloud Agent 接口要求

平台需要支持：

```text
POST /api/v1/cloud/sessions/{session_id}
```

请求体中的 `agent` 至少支持：

```json
{
  "agent": {
    "mcp_servers": [],
    "tools": []
  }
}
```

语义与 Qoder Cloud Agents 一致：

- 省略的 Agent 字段保持不变。
- `mcp_servers` 和 `tools` 完整替换。
- 不接受 `agent.id`、`agent.version`、`agent.metadata`。
- 更新只写入当前 Session 快照，不修改源 Agent。
- 后续 turn 使用新快照。
- Session 归档或终止后拒绝动态更新。

## 网络要求

`WEB_AGENT_URL` 必须是 Cloud Agent 服务端可访问的地址：

- 同机部署可用 `127.0.0.1`
- 分开部署使用稳定内网域名或固定内网地址
- 不要使用 DHCP 地址

## BFF 环境变量

```dotenv
AGENT_SERVER_PORT=8245
CLOUD_AGENT_BASE_URL=http://127.0.0.1:8080
CLOUD_AGENT_TOKEN=
CLOUD_AGENT_AGENT_ID=
CLOUD_AGENT_AGENT_VERSION=
CLOUD_AGENT_ENVIRONMENT_ID=
CLOUD_AGENT_AUTO_APPROVE=true
WEB_AGENT_URL=http://127.0.0.1:8245/api/v1/webmcp/mcp
```

`WEB_AGENT_URL` 是 BFF 构造 Session 级 MCP URL 的基础地址。不要在其中写固定
`sessionId` 或 `clientKey`。

## 常见错误

### `SESSION_NOT_FOUND`

Cloud Agent 已经连接 WebAgent，但 WebAgent 中没有对应浏览器页面。检查：

- 页面插件是否完成初始化
- Cloud Session 是否已经应用 BFF 的 MCP 更新
- 更新后的 URL 是否包含当前页面的 `sessionId`
- 页面是否刷新或关闭
- Cloud Agent 和 BFF 是否指向同一个 WebAgent 实例

### Cloud Session 更新失败

检查 Cloud Agent 是否已实现 `POST /api/v1/cloud/sessions/{id}` 的
`agent.mcp_servers` 和 `agent.tools` 更新能力。当前 Cloud Agent 如果不支持该字段，
会返回 400，BFF 会归档新建的 Session 并报告配置更新失败。

### MCP 工具不可见

检查当前 Session 快照中的 `tools` 是否包含 `mcp_toolset`，并确认
`mcp_server_name` 与 `mcp_servers[].name` 一致。

## 流式响应

BFF 先订阅 Cloud Session SSE，再发送 `user.message`，避免漏掉工具调用和模型增量
输出。回合在 `session.status_idle` 时结束；当
`CLOUD_AGENT_AUTO_APPROVE=true` 时，BFF 自动确认 `always_ask` 请求。
