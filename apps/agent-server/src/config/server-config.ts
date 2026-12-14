export type RemoteMcpConfig = {
  id: string
  type: 'streamableHttp' | 'sse'
  url: string
  toolAllowlist?: string[]
}

export type AgentServerConfig = {
  port: number
  corsOrigins: string[]
  apiKey?: string
  cloudAgent: {
    baseURL: string
    token?: string
    agentId?: string
    agentVersion?: number
    environmentId?: string
    model: string
    system: string
    vaultIds: string[]
    autoApprove: boolean
  }
  webAgent: {
    url: string
  }
  remoteMcpServers: RemoteMcpConfig[]
  manifest: {
    tenantId: string
    appId: string
    version: string
  }
}

export function loadServerConfig(env = process.env): AgentServerConfig {
  return {
    port: toInteger(env.AGENT_SERVER_PORT, 8245),
    corsOrigins: splitList(env.CORS_ORIGINS ?? 'http://localhost:8345'),
    ...(env.AGENT_SERVER_API_KEY ? { apiKey: env.AGENT_SERVER_API_KEY } : {}),
    cloudAgent: {
      baseURL: env.CLOUD_AGENT_BASE_URL ?? 'http://127.0.0.1:8090',
      ...(env.CLOUD_AGENT_TOKEN ? { token: env.CLOUD_AGENT_TOKEN } : {}),
      ...(env.CLOUD_AGENT_AGENT_ID ? { agentId: env.CLOUD_AGENT_AGENT_ID } : {}),
      ...(env.CLOUD_AGENT_AGENT_VERSION
        ? {
            agentVersion: toInteger(env.CLOUD_AGENT_AGENT_VERSION, 1)
          }
        : {}),
      ...(env.CLOUD_AGENT_ENVIRONMENT_ID
        ? { environmentId: env.CLOUD_AGENT_ENVIRONMENT_ID }
        : {}),
      model: env.CLOUD_AGENT_MODEL ?? 'deepseek-v4.1-flash',
      system:
        env.CLOUD_AGENT_SYSTEM ??
        '你是企业业务智能助手，通过 WebAgent 调用当前页面工具完成任务。',
      vaultIds: splitList(env.CLOUD_AGENT_VAULT_IDS),
      autoApprove: env.CLOUD_AGENT_AUTO_APPROVE !== 'false'
    },
    webAgent: {
      url: env.WEB_AGENT_URL ?? ''
    },
    remoteMcpServers: parseRemoteMcpServers(env.AGENT_MCP_SERVERS_JSON),
    manifest: {
      tenantId: env.PLUGIN_TENANT_ID ?? 'demo-tenant',
      appId: env.PLUGIN_APP_ID ?? 'article-editor',
      version: env.PLUGIN_MANIFEST_VERSION ?? '1.0.0'
    }
  }
}

export function isCloudAgentConfigured(config: AgentServerConfig): boolean {
  return Boolean(config.cloudAgent.token && config.webAgent.url)
}

export function buildWebAgentMcpUrl(baseUrl: string, sessionId: string): string {
  const url = new URL(baseUrl)
  url.searchParams.set('sessionId', sessionId)
  return url.toString()
}

function parseRemoteMcpServers(raw: string | undefined): RemoteMcpConfig[] {
  if (!raw) return []
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('AGENT_MCP_SERVERS_JSON 不是有效 JSON')
  }
  if (!Array.isArray(value)) {
    throw new Error('AGENT_MCP_SERVERS_JSON 必须是数组')
  }

  return value.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`第 ${index + 1} 个 MCP 配置格式错误`)
    }
    const record = item as Record<string, unknown>
    if (
      typeof record.id !== 'string' ||
      typeof record.url !== 'string' ||
      (record.type !== 'sse' && record.type !== 'streamableHttp')
    ) {
      throw new Error(`第 ${index + 1} 个 MCP 配置缺少 id/url/type`)
    }
    return {
      id: record.id,
      type: record.type,
      url: record.url,
      ...(Array.isArray(record.toolAllowlist)
        ? {
            toolAllowlist: record.toolAllowlist.filter((tool) => typeof tool === 'string')
          }
        : {})
    }
  })
}

function splitList(value: string | undefined): string[] {
  if (!value) return []
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function toInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}
