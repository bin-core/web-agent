# Tasks

- [x] T001 在插件传输层删除 `clientKey` 参数，`prepare` 只上报页面 `sessionId`。
- [x] T002 在 BFF 删除 `clientKeys` 内存映射和 `clientKey` 查询逻辑。
- [x] T003 在 BFF 删除页面专属 Agent 克隆和 MCP URL 重写。
- [x] T004 BFF 创建 Cloud Session 时写入 `metadata.page_session_id`。
- [x] T005 BFF 页面关闭时只归档对应 Cloud Session。
- [x] T006 Cloud Agent MCP Connector 支持 `session_binding.query` 模板解析。
- [x] T007 Cloud Agent 运行时按当前 Session 解析 MCP Server。
- [x] T008 WebAgent 路由只接受 OpenTiny 页面 `sessionId`。
- [x] T009 更新环境变量示例、接入文档和 Cloud Agent 配置示例。
- [x] T010 更新自动化测试，覆盖 Session 元数据注入、复用、关闭和模板解析。
- [x] T011 使用两个并发浏览器页面完成真实环境隔离验证。
- [ ] T012 为跨安全域部署增加每 Session 短期 Bearer Token。
