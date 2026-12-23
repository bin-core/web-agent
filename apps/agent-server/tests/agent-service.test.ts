import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentService } from '../src/agent/agent.service.js'

const CLOUD_ENV = {
  CLOUD_AGENT_BASE_URL: 'http://127.0.0.1:8080',
  CLOUD_AGENT_TOKEN: 'pt_test',
  CLOUD_AGENT_AGENT_ID: 'agent_fixed',
  CLOUD_AGENT_AGENT_VERSION: '3',
  CLOUD_AGENT_ENVIRONMENT_ID: 'env_fixed',
  WEB_AGENT_URL: 'http://127.0.0.1:8245/api/v1/webmcp/mcp'
}

const baseAgent = {
  id: 'agent_fixed',
  version: 3,
  tools: [
    {
      type: 'mcp_toolset',
      mcp_server_name: 'jira',
      configs: [{ name: 'search_issues' }]
    },
    {
      type: 'mcp_toolset',
      mcp_server_name: 'web_agent',
      configs: [{ name: 'old_tool' }]
    }
  ],
  mcp_servers: [
    {
      name: 'jira',
      type: 'http',
      url: 'https://jira.example.com/mcp'
    },
    {
      name: 'web_agent',
      type: 'http',
      url: 'http://stale.example.com/mcp',
      credential_id: 'cred_web',
      session_binding: {
        query: {
          sessionId: '{{session.metadata.page_session_id}}'
        }
      }
    }
  ]
}

describe('AgentService Qoder-style session MCP update', () => {
  beforeEach(() => {
    for (const [name, value] of Object.entries(CLOUD_ENV)) vi.stubEnv(name, value)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('pins the Agent version and updates only the new Cloud Session MCP snapshot', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(baseAgent))
      .mockResolvedValueOnce(Response.json({ id: 'cloud-session-1', status: 'idle' }))
      .mockResolvedValueOnce(Response.json({ id: 'cloud-session-1', status: 'idle' }))
    vi.stubGlobal('fetch', fetchMock)
    const service = new AgentService()

    await expect(service.preparePageSession('page-session-1')).resolves.toBe(
      'cloud-session-1'
    )

    expect(fetchMock).toHaveBeenCalledTimes(3)
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>
    expect(calls[0]?.[0]).toBe(
      'http://127.0.0.1:8080/api/v1/cloud/agents/agent_fixed?version=3'
    )
    expect(calls[0]?.[1].method).toBe('GET')

    expect(calls[1]?.[0]).toBe('http://127.0.0.1:8080/api/v1/cloud/sessions')
    expect(calls[1]?.[1].method).toBe('POST')
    expect(JSON.parse(String(calls[1]?.[1].body))).toEqual({
      agent: { id: 'agent_fixed', type: 'agent', version: 3 },
      environment_id: 'env_fixed',
      title: 'WebAgent 页面 ge-session-1',
      metadata: {
        page_session_id: 'page-session-1',
        source: 'web-agent-plugin'
      }
    })

    expect(calls[2]?.[0]).toBe(
      'http://127.0.0.1:8080/api/v1/cloud/sessions/cloud-session-1'
    )
    const update = JSON.parse(String(calls[2]?.[1].body)) as {
      agent: { mcp_servers: unknown[]; tools: unknown[] }
    }
    expect(update.agent).not.toHaveProperty('id')
    expect(update.agent).not.toHaveProperty('version')
    expect(update.agent.mcp_servers).toEqual([
      {
        name: 'jira',
        type: 'http',
        url: 'https://jira.example.com/mcp'
      },
      {
        name: 'web_agent',
        type: 'http',
        url: 'http://127.0.0.1:8245/api/v1/webmcp/mcp?sessionId=page-session-1',
        credential_id: 'cred_web',
        enabled: true
      }
    ])
    expect(update.agent.tools).toEqual([
      {
        type: 'mcp_toolset',
        mcp_server_name: 'jira',
        configs: [{ name: 'search_issues' }]
      },
      {
        type: 'mcp_toolset',
        mcp_server_name: 'web_agent',
        configs: [
          {
            name: 'page-agent-tool',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'ui.list_targets',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'ui.apply_patch',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.list_editors',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.select_text',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.format',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          }
        ]
      }
    ])
    expect(calls.some(([url]) => String(url).endsWith('/api/v1/cloud/agents'))).toBe(
      false
    )
  })

  it('reuses the Session and archives only that Session on close', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(baseAgent))
      .mockResolvedValueOnce(Response.json({ id: 'cloud-session-2', status: 'idle' }))
      .mockResolvedValueOnce(Response.json({ id: 'cloud-session-2', status: 'idle' }))
      .mockResolvedValueOnce(
        Response.json({ id: 'cloud-session-2', status: 'terminated' })
      )
    vi.stubGlobal('fetch', fetchMock)
    const service = new AgentService()

    const first = await service.preparePageSession('page-session-2')
    const second = await service.preparePageSession('page-session-2')
    expect(first).toBe('cloud-session-2')
    expect(second).toBe('cloud-session-2')
    expect(fetchMock).toHaveBeenCalledTimes(3)

    await service.closePageSession('page-session-2')

    expect(fetchMock).toHaveBeenCalledTimes(4)
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls[3]).toBe(
      'http://127.0.0.1:8080/api/v1/cloud/sessions/cloud-session-2/archive'
    )
    expect(
      urls.some(
        (url) => url.includes('/api/v1/cloud/agents/') && url.endsWith('/archive')
      )
    ).toBe(false)
  })

  it('archives the new Session when applying its MCP update fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(baseAgent))
      .mockResolvedValueOnce(Response.json({ id: 'cloud-session-3', status: 'idle' }))
      .mockResolvedValueOnce(
        Response.json({ error: { message: 'agent update unsupported' } }, { status: 400 })
      )
      .mockResolvedValueOnce(
        Response.json({ id: 'cloud-session-3', status: 'terminated' })
      )
    vi.stubGlobal('fetch', fetchMock)
    const service = new AgentService()

    await expect(service.preparePageSession('page-session-3')).rejects.toThrow(
      'Cloud Agent Session MCP 配置更新失败'
    )

    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls[3]).toBe(
      'http://127.0.0.1:8080/api/v1/cloud/sessions/cloud-session-3/archive'
    )
  })
})
