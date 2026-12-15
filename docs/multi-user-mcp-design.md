# 多用户 WebAgent MCP 绑定设计

## 结论

多用户场景只保留一套 Agent 和一套 MCP 配置：

```text
1 个 Cloud Agent 模板
1 个 WebAgent MCP Server 配置
1 套 mcp_toolset
每个活跃 Cloud Session 1 条独立 MCP 连接
每个 Cloud Session 对应当前浏览器页面的 sessionId
```

浏览器通过 OpenTiny `WebMcpClient` 连接 WebAgent 后会得到页面 `sessionId`。
BFF 创建 Cloud Session 时把这个值写入 `metadata.page_session_id`。Cloud Agent
在建立该 Session 的 MCP 连接时解析模板，最终连接地址为：

```text
http://<WebAgent 内网地址>:8245/api/v1/webmcp/mcp?sessionId=<pageSessionId>
```

因此 1000 个用户对应 1000 条活跃 MCP 连接，而不是 1000 个 Agent、1000 个 MCP
Server 配置，也不需要固定 `clientKey`。

## Cloud Agent 管理后台配置

Agent 只配置一次：

```json
{
  "mcp_servers": [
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
```

说明：

- 基础 `url` 不要写 `clientKey` 或固定 `sessionId`。
- `session_binding.query` 的值来自当前 Cloud Session 的 metadata。
- Cloud Agent 会在每个 Session 发起 MCP 连接前解析模板。
- 模板解析后的地址只属于当前 Cloud Session，不共享给其他用户。
- 工具参数里不包含 `sessionId`，模型不需要知道或操作页面路由。

## BFF 创建 Session

插件建立页面连接后调用：

```text
POST /api/v1/agent/sessions/{pageSessionId}/prepare
```

BFF 使用固定 Agent 创建 Cloud Session：

```json
{
  "agent": {
    "id": "agent_xxx",
    "version": "latest"
  },
  "environment_id": "env_dev",
  "metadata": {
    "page_session_id": "page-xxx",
    "source": "web-agent-plugin"
  }
}
```

BFF 不再：

- 生成 `clientKey`
- 克隆 Agent
- 改写 Agent 的 `mcp_servers`
- 在内存里维护 `clientKey -> sessionId`

页面关闭时，BFF 只归档对应的 Cloud Session。

## 工具调用参数

模型看到的工具参数仍然只描述业务操作：

```json
{
  "adapterId": "article-editor",
  "targetId": "article.title",
  "operation": "replace",
  "value": "西湖的晨与暮"
}
```

页面信息由 Cloud Session 到 MCP 连接自动绑定，不放进工具参数。

## 安全边界

`page_session_id` 是页面路由标识，不应被当作业务参数或长期凭证：

- 不放进系统提示词、用户对话、模型工具参数。
- 不在 Agent 管理后台写死。
- WebAgent 没有该页面连接时返回 `SESSION_NOT_FOUND`。
- 生产环境应在内网或 HTTPS 通道中访问 WebAgent。

如果 Cloud Agent 和 WebAgent 跨安全域部署，还需增加每个 Cloud Session
独立的短期 Bearer Token，通过 `session_binding.headers` 注入
`Authorization`。Token 必须来自服务端凭证存储，不要放进
`session.metadata`，因为 Session API 会返回 metadata。

## 已移除的临时方案

以下方式不再使用：

- 固定 `?clientKey=web-agent`
- 每个页面生成 `web-agent:<uuid>` 并克隆 Agent
- 把固定页面 `sessionId` 写进管理后台
- 通过模型参数传递 `sessionId`

## 验证方法

同时打开两个浏览器页面，并分别建立 Cloud Session：

```text
Cloud Session A -> /api/v1/webmcp/mcp?sessionId=page-A
Cloud Session B -> /api/v1/webmcp/mcp?sessionId=page-B
```

在页面 A 发起写入，结果只能进入页面 A；在页面 B 发起写入，结果只能进入页面 B。

检查 WebAgent 状态：

```text
GET http://127.0.0.1:8245/api/v1/webmcp/ping
```

响应中的 `clientSessions` 应同时包含 `page-A` 和 `page-B`，并且不再出现
`clientKeys`。
