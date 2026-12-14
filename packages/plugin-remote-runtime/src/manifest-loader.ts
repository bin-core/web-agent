import type { CapabilityManifest } from '@web-agent/plugin-contracts'
import { capabilityManifestSchema } from '@web-agent/plugin-contracts'
import type { ManifestCache } from './cache'

export type ManifestRequest = {
  endpoint: string
  tenantId: string
  appId: string
}

export type ManifestLoadResult = {
  manifest: CapabilityManifest
  source: 'remote' | 'cache'
}

export class ManifestLoader {
  constructor(
    private readonly fetcher: typeof fetch,
    private readonly cache: ManifestCache
  ) {}

  async load(request: ManifestRequest): Promise<ManifestLoadResult> {
    try {
      const manifest = await this.fetchManifest(request)
      this.cache.set(manifest)
      return { manifest, source: 'remote' }
    } catch (remoteError) {
      const cached = this.cache.get(request.tenantId, request.appId)
      if (cached) return { manifest: cached, source: 'cache' }
      throw remoteError
    }
  }

  private async fetchManifest(request: ManifestRequest): Promise<CapabilityManifest> {
    const url = new URL(
      request.endpoint,
      globalThis.location?.origin ?? 'http://localhost'
    )
    url.searchParams.set('tenantId', request.tenantId)
    url.searchParams.set('appId', request.appId)

    const response = await this.fetcher(url.toString(), {
      headers: { Accept: 'application/json' }
    })
    if (!response.ok) {
      throw new Error(`Manifest request failed with HTTP ${response.status}`)
    }

    const manifest = capabilityManifestSchema.parse(await response.json())
    if (manifest.tenantId !== request.tenantId || manifest.appId !== request.appId) {
      throw new Error('Manifest tenant/application mismatch')
    }
    if (manifest.expiresAt && Date.parse(manifest.expiresAt) <= Date.now()) {
      throw new Error('Manifest is expired')
    }
    return manifest
  }
}
