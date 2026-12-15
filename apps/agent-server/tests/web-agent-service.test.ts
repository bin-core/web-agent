import { describe, expect, it } from 'vitest'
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
})
