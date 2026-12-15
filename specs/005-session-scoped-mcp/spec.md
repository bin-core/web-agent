# Session 级 WebAgent MCP 绑定

## 背景

临时方案使用固定 `clientKey`，并由 BFF 为每个页面克隆 Agent、改写 MCP URL。
该方案会产生额外的 Agent、受配额限制，并在清理异常时留下垃圾资源，无法支撑
大量并发用户。

OpenTiny 的正式模型是每个浏览器页面通过 `WebMcpClient` 获得独立
`sessionId`。Cloud Agent 的每个 Session 必须使用当前页面的 `sessionId` 建立
独立 MCP 连接。

## 目标

- 一个固定 Cloud Agent 模板服务所有用户。
- 管理后台只配置一份 WebAgent MCP Server 和一套 `mcp_toolset`。
- 每个 Cloud Session 拥有独立 MCP Client 连接。
- MCP 连接 URL 自动绑定当前 Cloud Session 的
  `metadata.page_session_id`。
- 工具参数、系统提示词和模型上下文不包含页面路由信息。
- 删除 `clientKey`、页面专属 Agent 克隆和内存别名表。

## 非目标

- 不为每个用户或每个页面创建 Agent。
- 不把固定页面 `sessionId` 写入管理后台。
- 不把 `sessionId` 作为工具参数交给模型。
- 不在本轮实现跨安全域的短期 Token 签发与撤销；该能力作为后续鉴权加固项。

## 功能需求

- **FR-001**：浏览器插件继续通过 OpenTiny `WebMcpClient` 建立页面连接，并使用
  返回的 `sessionId` 调用 BFF `prepare` 接口。
- **FR-002**：BFF 必须使用配置的 `CLOUD_AGENT_AGENT_ID` 创建 Cloud Session，
  不得创建或克隆 Agent。
- **FR-003**：BFF 创建 Cloud Session 时必须写入
  `metadata.page_session_id=<页面 sessionId>`。
- **FR-004**：同一页面会话重复调用 `prepare` 时必须复用同一个 Cloud Session。
- **FR-005**：页面关闭时 BFF 只归档对应的 Cloud Session，不归档 Agent。
- **FR-006**：Cloud Agent 的 MCP Server 配置支持 `session_binding.query`。
- **FR-007**：Cloud Agent 在每个 Session 执行前，从 `session.metadata` 解析
  `session_binding`，并把结果安全写入 MCP URL query。
- **FR-008**：解析后的 MCP Server 不得继续保留未解析的 `session_binding`；
  Agent 级连接测试只校验绑定配置并返回 `verification: "config"`，直接工具调用
  仍必须拒绝未解析配置。
- **FR-009**：WebAgent 只按 query 中的 `sessionId` 查找浏览器页面，不再接受
  `clientKey` 路由。
- **FR-010**：插件公共配置中删除 `cloudAgent.clientKey`。

## 验收标准

- 同时打开两个浏览器页面时：
  - Cloud Session A 连接 `/api/v1/webmcp/mcp?sessionId=page-A`
  - Cloud Session B 连接 `/api/v1/webmcp/mcp?sessionId=page-B`
- 页面 A 的工具调用只能修改页面 A，页面 B 同理。
- Cloud Agent 管理后台只有一份 WebAgent MCP 配置。
- BFF 不发起 `/api/v1/cloud/agents` 创建请求。
- WebAgent `/api/v1/webmcp/ping` 不再返回 `clientKeys`。
- 自动化测试覆盖 Session metadata 注入、Session 复用、关闭归档和 MCP 模板解析。

## 关键契约

Cloud Agent MCP 配置：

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

BFF 创建 Cloud Session：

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
