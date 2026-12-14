import { afterEach, describe, expect, it } from 'vitest'
import { FixtureAgentTransport } from '@web-agent/plugin-core'
import { getActiveInstance, init } from '../src'
import type { WebAgentPluginInstance } from '../src'

let instance: WebAgentPluginInstance | undefined

afterEach(async () => {
  await instance?.destroy()
  instance = undefined
})

describe('plugin lifecycle', () => {
  it('mounts in Shadow DOM, enforces one instance, and tears down', async () => {
    instance = init({
      tenantId: 'tenant-a',
      appId: 'editor',
      locale: 'en-US',
      agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
      auth: { apiKey: 'test' },
      transport: new FixtureAgentTransport(),
      limits: {
        toolTimeoutMs: 30_000,
        maxPatchBytes: 262_144,
        maxMessageChars: 20_000
      }
    })

    await instance.ready
    const second = init({
      tenantId: 'tenant-b',
      appId: 'editor',
      locale: 'en-US',
      agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
      auth: { apiKey: 'test' },
      transport: new FixtureAgentTransport(),
      limits: {
        toolTimeoutMs: 30_000,
        maxPatchBytes: 262_144,
        maxMessageChars: 20_000
      }
    })

    expect(second).toBe(instance)
    const host = document.querySelector('[data-web-agent-host]')
    expect(host?.shadowRoot?.querySelector('style')).not.toBeNull()
    expect(getActiveInstance()).toBe(instance)

    await instance.destroy()
    expect(document.querySelector('[data-web-agent-host]')).toBeNull()
    expect(getActiveInstance()).toBeUndefined()
    instance = undefined
  })
})
