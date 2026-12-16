# 多用户 WebAgent MCP 绑定设计

## 结论

WebAgent 采用与 Qoder Cloud Agents 一致的 Session 快照更新模型：

- Cloud Agent 只维护通用 Agent 和 Session 能力。
- Cloud Agent 不理解 WebAgent、页面工具或 `page_session_id`。
- BFF 创建 Cloud Session 后，显式更新当前 Session 的
  `agent.mcp_servers` 和 `agent.tools`。
- 当前 Session 的 WebAgent MCP URL 直接写入浏览器页面的具体
  `sessionId`。
- 更新只影响当前 Session，不修改 Agent 模板，也不影响其他 Session。

核心数据流：

```text
浏览器 WebMcpClient
  → WebAgent
  → 返回 pageSessionId

BFF
  → GET 固定 Agent 配置
  → POST 创建 Cloud Session
  → POST 更新该 Session 的 agent.mcp_servers/tools
       └─ WebAgent URL + ?sessionId=<pageSessionId>

Cloud Agent
  → 执行当前 Session 的冻结配置快照
  → 调用当前页面的 WebAgent MCP
```

## 为什么不使用 `session_binding`

`session_binding` 是运行时模板 DSL，需要 Cloud Agent 长期维护变量解析、可见字段、
Header 模板和边界规则。

Qoder 风格直接复用现有 Agent 结构：

- `mcp_servers` 是标准配置
- `tools` 是标准配置
- Session 已有独立 Agent 快照
- Session 更新接口负责完整替换数组

这样 Cloud Agent 不需要增加 WebAgent 专用字段。

## Cloud Agent 平台要求

Cloud Agent 的 Session 更新接口需要支持：

```text
POST /api/v1/cloud/sessions/{session_id}
```

请求：

```json
{
  "agent": {
    "mcp_servers": [],
    "tools": []
  }
}
```

语义：

- `agent.mcp_servers` 是完整替换。
- `agent.tools` 是完整替换。
- 不接受 `agent.id`、`agent.version`、`agent.metadata`。
- 更新写入当前 Session 快照，不修改源 Agent。
- 更新只对后续 turn 生效。
- 更新前已经运行中的 turn 可以继续使用旧配置。
- Session 归档或终止后拒绝更新。

## BFF 处理流程

### 1. 加载 Agent 配置

BFF 使用 `CLOUD_AGENT_AGENT_ID` 读取 Agent：

- 配置了 `CLOUD_AGENT_AGENT_VERSION`：读取指定版本。
- 未配置版本：读取当前最新版本，并在创建 Session 时固定该数字版本。

### 2. 创建 Cloud Session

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

Agent 版本固定后，读取的配置与 Session 使用的 Agent 快照一致。

### 3. 构造 Session 专用 MCP 配置

BFF 从 Agent 原有 `mcp_servers` 中移除同名 `web_agent`，再追加：

```json
{
  "name": "web_agent",
  "type": "http",
  "url": "http://127.0.0.1:8245/api/v1/webmcp/mcp?sessionId=page-xxx",
  "enabled": true
}
```

如果 Agent 模板中已有 `web_agent` 配置，BFF 会保留 `credential_id`、Header 等非
Session 字段，只替换 URL，并移除旧的 `session_binding`。

其他 MCP Server 保持不变。

BFF 同时完整替换 `web_agent` 对应的 `mcp_toolset`：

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

其他工具配置保持不变。

### 4. 更新当前 Session

BFF 发送：

```json
{
  "agent": {
    "mcp_servers": ["完整 mcp_servers 数组"],
    "tools": ["完整 tools 数组"]
  }
}
```

两个数组必须在同一个请求中提交，因为 Cloud Agent 对它们执行完整替换。

### 5. 更新失败处理

如果 Session 创建成功但配置更新失败，BFF 立即归档新 Session，避免留下未绑定页面
却可被继续调用的 Cloud Session。

## 生命周期

- 浏览器刷新后，OpenTiny 生成新的 `pageSessionId`。
- 插件创建新的 Cloud Session。
- BFF 用新页面 ID 更新新 Session 的 MCP URL。
- 页面关闭时，BFF 归档对应 Cloud Session。
- BFF 不再生成 `clientKey`，不再克隆 Agent，也不修改 Agent 模板。

## 限制

- Cloud Session 最多配置 20 个 MCP Server。
- Agent 工具配置最多 128 项。
- `page_session_id` 是路由标识，不应作为凭证。
- Secret 使用 Cloud Agent Vault / `credential_id`，不要放入 Session metadata。

## 验证方法

同时打开两个页面 A、B：

```text
Session A 的 mcp_servers 配置中：
  web_agent.url = ...?sessionId=page-A

Session B 的 mcp_servers 配置中：
  web_agent.url = ...?sessionId=page-B
```

在页面 A 发起写入只影响页面 A，页面 B 同理。Agent 模板和其他 Session 的配置不应
发生变化。
