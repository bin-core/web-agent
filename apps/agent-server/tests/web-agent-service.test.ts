import { describe, expect, it, vi } from 'vitest'
import { WebAgentService } from '../src/web-agent/web-agent.service.js'

describe('WebAgentService page sessions', () => {
  it('looks up browser pages by their OpenTiny sessionId', () => {
    const service = new WebAgentService()
    service.handles.clients['page-1'] = {} as never

    expect(service.hasClient('page-1')).toBe(true)
    expect(service.hasClient('page-2')).toBe(false)
    expect(service.info()).toEqual({
      clientSessions: ['page-1'],
      remoterSessions: []
    })
  })

  it('delegates ping cleanup to the OpenTiny proxy handles', async () => {
    const service = new WebAgentService()
    const ping = vi.fn(async () => ({
      clientSessions: ['stale-client'],
      remoterSessions: ['stale-remoter']
    }))
    service.handles.ping = ping

    await expect(service.ping()).resolves.toEqual({
      clientSessions: ['stale-client'],
      remoterSessions: ['stale-remoter']
    })
    expect(ping).toHaveBeenCalledOnce()
  })
})
