# Session 级 WebAgent MCP 配置更新

## 背景

每个浏览器页面通过 OpenTiny `WebMcpClient` 获得独立 `sessionId`。一个 Cloud Agent
模板需要同时服务大量用户，因此 WebAgent URL 不能写死，也不能通过固定
`clientKey` 共享。

Cloud Agent 不再提供 WebAgent 专用 `session_binding` 模板。WebAgent 采用与
Qoder Cloud Agents 一致的 Session 快照更新方式：

- Cloud Agent 保持通用。
- 基础 Agent 只保存模型、提示词、Skills 和其他能力。
- BFF 创建 Session 后，显式更新该 Session 的 `agent.mcp_servers` 和
  `agent.tools`。
- `mcp_servers` 和 `tools` 按 Qoder 契约执行完整替换。

## 目标

- 不在 Cloud Agent 中新增 WebAgent 专用字段。
- 不克隆 Agent。
- 不修改 Agent 模板。
- 每个 Cloud Session 拥有当前页面的具体 WebAgent URL。
- BFF 保留基础 Agent 上的其他 MCP Server 和工具配置。
- Session 更新失败时归档新 Session，避免留下错误配置。

## 功能需求

- **FR-001**：插件使用 OpenTiny 返回的 `pageSessionId` 调用 BFF `prepare`。
- **FR-002**：BFF 读取 `CLOUD_AGENT_AGENT_ID` 对应的 Agent 配置。
- **FR-003**：BFF 创建 Cloud Session 时固定 Agent 数字版本。
- **FR-004**：BFF 把 `page_session_id` 写入 Cloud Session metadata。
- **FR-005**：BFF 构造完整 `mcp_servers`，将 `web_agent.url` 写成
  `<WEB_AGENT_URL>?sessionId=<pageSessionId>`。
- **FR-006**：BFF 构造完整 `tools`，包含 `web_agent` 的 `mcp_toolset`。
- **FR-007**：BFF 调用 `POST /api/v1/cloud/sessions/{id}`，提交：

  ```json
  {
    "agent": {
      "mcp_servers": [],
      "tools": []
    }
  }
  ```

- **FR-008**：更新请求不得包含 `agent.id`、`agent.version` 或
  `agent.metadata`。
- **FR-009**：相同 `pageSessionId` 重复调用 `prepare` 时复用同一个 Cloud Session。
- **FR-010**：Session 更新失败时归档新建的 Cloud Session。
- **FR-011**：页面关闭时只归档对应 Cloud Session。
- **FR-012**：删除 `clientKey` 和页面专属 Agent 克隆逻辑。

## 验收标准

- BFF 读取基础 Agent 并固定版本创建 Session。
- Session 更新同时提交完整 `mcp_servers` 和 `tools`。
- 当前页面的 `sessionId` 只出现在该 Session 的 WebAgent URL 中。
- 基础 Agent 原有其他 MCP Server 和工具配置被保留。
- 两个并发页面对应两个不同 Session URL。
- 源 Agent、其他 Session 和 Agent 版本号不发生变化。
- 更新失败后不会留下可调用的半成品 Session。

## Qoder 对齐点

- Session 使用创建时的 Agent 快照。
- 动态配置通过 Update Session 显式应用。
- `tools` 和 `mcp_servers` 完整替换，并在同一请求中提交。
- 更新只影响当前 Session，后续 turn 生效。
- 更新接口不切换 Agent ID/version。
