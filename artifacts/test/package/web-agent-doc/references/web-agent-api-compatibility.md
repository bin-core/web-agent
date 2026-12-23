# WebAgent API 兼容说明

当前 NestJS 服务中的 WebAgent 实现以
[OpenTiny WebAgent API Reference](https://docs.opentiny.design/web-agent/guide/api-reference.html)
为接口契约，底层复用 `@opentiny/agent` 的 `useProxyHandles()`。

## 已对齐行为

### `GET /api/v1/webmcp/ping`

- 调用 `handles.ping()` 对客户端和操控端会话执行探测。
- 返回本次清理掉的无效会话列表。
- 不再直接返回内存 Map 中的全部会话。

### `ALL /api/v1/webmcp/mcp`

- 支持浏览器 `WebMcpClient` 使用不带 `sessionId` 的 MCP `initialize`。
- 未传 `stream-session-id` 时由服务端生成 UUID，避免产生
  `"undefined"` 会话。
- 已携带 `stream-session-id` 或 `mcp-session-id` 时保持原值。
- 传查询参数 `sessionId` 时进入 Inspector 模式，定位被控页面。
- 返回 `X-MCP-Request-ID`、`X-MCP-Method`、`X-Processing-Start`。

### `GET /api/v1/webmcp/client`

- 支持完整 `sessionId` 精确查询。
- 支持 6 位 `sessionId` 后缀匹配。
- 缺少 `sessionId` 时返回 `MISSING_SESSION_ID`。

### 跟踪与健康检查

- 所有响应返回 `X-Request-ID`。
- CORS 暴露官方 MCP 跟踪响应头。
- 提供 `/health`、`/health/detailed`、`/health/metrics`，响应结构对齐官方
  API Reference。

## 项目扩展端点

以下端点属于插件自行扩展，不在 OpenTiny WebAgent API Reference 中：

- `/api/v1/agent/*`：Cloud Agent BFF 与 SSE 适配。
- `/api/v1/plugin/manifests/current`：插件租户能力清单。

这些扩展端点不改变官方 WebAgent MCP 端点的基础路径和协议。
