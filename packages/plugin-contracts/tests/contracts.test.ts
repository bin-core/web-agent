import { describe, expect, it } from 'vitest'
import {
  capabilityManifestSchema,
  pluginConfigSchema,
  uiPatchSchema,
  utf8ByteLength
} from '../src'

describe('plugin contracts', () => {
  it('applies safe defaults and accepts a local development endpoint', () => {
    const config = pluginConfigSchema.parse({
      tenantId: 'tenant-a',
      appId: 'editor',
      agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
      auth: { apiKey: 'test' }
    })

    expect(config.locale).toBe('zh-CN')
    expect(config.pageToolsMode).toBe('hybrid')
    expect(config.limits.maxPatchBytes).toBe(262_144)

    const generic = pluginConfigSchema.parse({
      tenantId: 'tenant-a',
      appId: 'editor',
      pageToolsMode: 'generic',
      agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
      auth: { apiKey: 'test' }
    })
    expect(generic.pageToolsMode).toBe('generic')
  })

  it('rejects remote plain HTTP endpoints', () => {
    expect(() =>
      pluginConfigSchema.parse({
        tenantId: 'tenant-a',
        appId: 'editor',
        agentEndpoint: 'http://api.example.com/mcp',
        auth: { apiKey: 'test' }
      })
    ).toThrow()
  })

  it('accepts private-network plain HTTP endpoints for intranet deployments', () => {
    for (const endpoint of [
      'http://127.0.0.1:8245/api/v1/webmcp/mcp',
      'http://127.0.0.1:8245/api/v1/webmcp/mcp',
      'http://127.0.0.1:8245/api/v1/webmcp/mcp'
    ]) {
      expect(() =>
        pluginConfigSchema.parse({
          tenantId: 'tenant-a',
          appId: 'editor',
          agentEndpoint: endpoint,
          manifestEndpoint: endpoint.replace('/webmcp/mcp', '/manifest'),
          auth: { apiKey: 'test' }
        })
      ).not.toThrow()
    }
  })

  it('validates manifest policy', () => {
    const manifest = capabilityManifestSchema.parse({
      schemaVersion: '1',
      version: '1.0.0',
      tenantId: 'tenant-a',
      appId: 'editor',
      issuedAt: '2026-12-14T00:00:00.000Z',
      agent: {
        endpoint: 'https://agent.example.com/mcp',
        transport: 'streamableHttp'
      },
      mcpServers: [
        {
          id: 'image',
          transport: 'sse',
          endpoint: 'https://mcp.example.com/sse',
          toolAllowlist: ['generate']
        }
      ]
    })

    expect(manifest.mcpServers[0]?.toolAllowlist).toEqual(['generate'])
    expect(manifest.skills).toEqual([])
  })

  it('strips undeclared selector fields from UI patches', () => {
    const patch = uiPatchSchema.parse({
      adapterId: 'editor',
      targetId: 'article.title',
      operation: 'replace',
      value: 'West Lake',
      selector: '#title'
    })

    expect(patch).not.toHaveProperty('selector')
  })

  it('measures UTF-8 payload size', () => {
    expect(utf8ByteLength('西湖')).toBe(8)
  })
})
