import { describe, expect, it, vi } from 'vitest'
import { resolveCapabilities } from '../src/capability-resolver'
import { BrowserManifestCache } from '../src/cache'
import { ManifestLoader } from '../src/manifest-loader'

const manifest = {
  schemaVersion: '1' as const,
  version: '1.2.0',
  tenantId: 'tenant-a',
  appId: 'editor',
  issuedAt: '2026-12-14T00:00:00.000Z',
  agent: {
    endpoint: 'https://agent.example.com/mcp',
    transport: 'streamableHttp' as const
  },
  skills: [
    {
      id: 'writer',
      version: '1.0.0',
      entryUrl: 'https://assets.example.com/writer.md',
      referenceUrls: [],
      enabled: true
    }
  ],
  mcpServers: [
    {
      id: 'image',
      transport: 'sse' as const,
      endpoint: 'https://mcp.example.com/sse',
      enabled: true,
      toolAllowlist: ['generate', 'generate'],
      authHeaderName: 'Authorization'
    }
  ]
}

describe('remote capability runtime', () => {
  it('fetches, caches, and resolves tenant policy', async () => {
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify(manifest), { status: 200 })
    )
    const cache = new BrowserManifestCache(localStorage)
    const loader = new ManifestLoader(fetcher as typeof fetch, cache)
    const result = await loader.load({
      endpoint: 'https://config.example.com/manifest',
      tenantId: 'tenant-a',
      appId: 'editor'
    })
    const snapshot = resolveCapabilities(result.manifest, result.source)

    expect(result.source).toBe('remote')
    expect(snapshot.mcpServers[0]?.toolAllowlist).toEqual(['generate'])
    expect(snapshot.skills.map((skill) => skill.id)).toEqual(['writer'])
  })

  it('uses a tenant-scoped cache when the remote service is unavailable', async () => {
    const cache = new BrowserManifestCache(localStorage)
    cache.set(manifest)
    const loader = new ManifestLoader(
      vi.fn(async () => {
        throw new Error('offline')
      }) as typeof fetch,
      cache
    )

    await expect(
      loader.load({
        endpoint: 'https://config.example.com/manifest',
        tenantId: 'tenant-a',
        appId: 'editor'
      })
    ).resolves.toMatchObject({ source: 'cache' })

    await expect(
      loader.load({
        endpoint: 'https://config.example.com/manifest',
        tenantId: 'tenant-b',
        appId: 'editor'
      })
    ).rejects.toThrow('offline')
  })

  it('rejects cross-tenant remote manifests', async () => {
    const cache = new BrowserManifestCache(localStorage)
    const loader = new ManifestLoader(
      vi.fn(
        async () => new Response(JSON.stringify({ ...manifest, tenantId: 'tenant-b' }))
      ) as typeof fetch,
      cache
    )

    await expect(
      loader.load({
        endpoint: 'https://config.example.com/manifest',
        tenantId: 'tenant-a',
        appId: 'editor'
      })
    ).rejects.toThrow('tenant/application mismatch')
  })
})
