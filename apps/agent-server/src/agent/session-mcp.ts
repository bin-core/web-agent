const WEB_AGENT_SERVER_NAME = 'web_agent'
const MAX_MCP_SERVERS = 20
const MAX_TOOLS = 128

export type PageToolsMode = 'generic' | 'adapter' | 'hybrid'

const RICH_TEXT_TOOLS = [
  'rich_text.list_editors',
  'rich_text.select_text',
  'rich_text.format'
] as const

const WEB_AGENT_TOOLS: Record<PageToolsMode, readonly string[]> = {
  generic: ['page-agent-tool', ...RICH_TEXT_TOOLS],
  adapter: ['ui.list_targets', 'ui.apply_patch', ...RICH_TEXT_TOOLS],
  hybrid: ['page-agent-tool', 'ui.list_targets', 'ui.apply_patch', ...RICH_TEXT_TOOLS]
}

export type CloudAgentConfigSnapshot = {
  id: string
  version?: number
  tools?: unknown[]
  mcp_servers?: unknown[]
}

export type SessionAgentUpdate = {
  mcp_servers: unknown[]
  tools: unknown[]
}

export function buildWebAgentMcpUrl(baseUrl: string, pageSessionId: string): string {
  const url = new URL(baseUrl)
  url.searchParams.set('sessionId', pageSessionId)
  return url.toString()
}

export function normalizePageToolsMode(value: unknown): PageToolsMode {
  return value === 'generic' || value === 'adapter' || value === 'hybrid'
    ? value
    : 'hybrid'
}

export function buildSessionAgentUpdate(
  agent: CloudAgentConfigSnapshot,
  pageSessionId: string,
  webAgentBaseUrl: string,
  pageToolsMode: PageToolsMode = 'hybrid'
): SessionAgentUpdate {
  if (!webAgentBaseUrl.trim()) {
    throw new Error('WEB_AGENT_URL 未配置，无法为 Session 设置 WebAgent MCP')
  }

  const baseServers = Array.isArray(agent.mcp_servers) ? agent.mcp_servers : []
  const existingServer = baseServers.find((server): server is Record<string, unknown> =>
    Boolean(
      server &&
      typeof server === 'object' &&
      (server as { name?: unknown }).name === WEB_AGENT_SERVER_NAME
    )
  )
  const webAgentServer: Record<string, unknown> = {
    ...(existingServer ?? {}),
    name: WEB_AGENT_SERVER_NAME,
    type: 'http',
    url: buildWebAgentMcpUrl(webAgentBaseUrl, pageSessionId),
    enabled: true
  }
  delete webAgentServer.session_binding
  delete webAgentServer.command
  delete webAgentServer.args
  delete webAgentServer.env

  const mcpServers = [
    ...baseServers.filter(
      (server) =>
        !(
          server &&
          typeof server === 'object' &&
          (server as { name?: unknown }).name === WEB_AGENT_SERVER_NAME
        )
    ),
    webAgentServer
  ]
  if (mcpServers.length > MAX_MCP_SERVERS) {
    throw new Error(`Session 的 MCP Server 数量超过上限 ${MAX_MCP_SERVERS}`)
  }

  const baseTools = Array.isArray(agent.tools) ? agent.tools : []
  const existingToolset = baseTools.find((tool): tool is Record<string, unknown> =>
    Boolean(
      tool &&
      typeof tool === 'object' &&
      (tool as { type?: unknown }).type === 'mcp_toolset' &&
      (tool as { mcp_server_name?: unknown }).mcp_server_name === WEB_AGENT_SERVER_NAME
    )
  )
  const webAgentToolset: Record<string, unknown> = {
    ...(existingToolset ?? {}),
    type: 'mcp_toolset',
    mcp_server_name: WEB_AGENT_SERVER_NAME,
    configs: WEB_AGENT_TOOLS[pageToolsMode].map((name) => ({
      name,
      enabled: true,
      permission_policy: { type: 'always_allow' }
    }))
  }
  const tools = [
    ...baseTools.filter(
      (tool) =>
        !(
          tool &&
          typeof tool === 'object' &&
          (tool as { type?: unknown }).type === 'mcp_toolset' &&
          (tool as { mcp_server_name?: unknown }).mcp_server_name ===
            WEB_AGENT_SERVER_NAME
        )
    ),
    webAgentToolset
  ]
  if (tools.length > MAX_TOOLS) {
    throw new Error(`Session 的工具配置数量超过上限 ${MAX_TOOLS}`)
  }

  return { mcp_servers: mcpServers, tools }
}
