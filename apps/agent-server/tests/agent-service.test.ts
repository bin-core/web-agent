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

describe('AgentService session-scoped MCP routing', () => {
  beforeEach(() => {
    for (const [name, value] of Object.entries(CLOUD_ENV)) vi.stubEnv(name, value)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('creates one Cloud Session from the fixed Agent and passes page_session_id metadata', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ id: 'cloud-session-1', status: 'idle' })
    )
    vi.stubGlobal('fetch', fetchMock)
    const service = new AgentService()

    await expect(service.preparePageSession('page-session-1')).resolves.toBe(
      'cloud-session-1'
    )

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [rawUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(rawUrl).toBe('http://127.0.0.1:8080/api/v1/cloud/sessions')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      agent: { id: 'agent_fixed', version: 3 },
      environment_id: 'env_fixed',
      title: 'WebAgent 页面 ge-session-1',
      metadata: {
        page_session_id: 'page-session-1',
        source: 'web-agent-plugin'
      }
    })
  })

  it('reuses the Cloud Session for the same page session and archives only that Session on close', async () => {
    const fetchMock = vi
      .fn()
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
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await service.closePageSession('page-session-2')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls[1]).toBe(
      'http://127.0.0.1:8080/api/v1/cloud/sessions/cloud-session-2/archive'
    )
    expect(urls.some((url) => url.includes('/api/v1/cloud/agents/'))).toBe(false)
  })
})
