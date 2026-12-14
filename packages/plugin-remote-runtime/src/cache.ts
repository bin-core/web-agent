import type { CapabilityManifest } from '@web-agent/plugin-contracts'
import { capabilityManifestSchema } from '@web-agent/plugin-contracts'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface ManifestCache {
  get(tenantId: string, appId: string): CapabilityManifest | undefined
  set(manifest: CapabilityManifest): void
  remove(tenantId: string, appId: string): void
}

type CacheEnvelope = {
  storedAt: string
  manifest: unknown
}

export class BrowserManifestCache implements ManifestCache {
  constructor(
    private readonly storage: StorageLike,
    private readonly contractVersion = '1'
  ) {}

  get(tenantId: string, appId: string): CapabilityManifest | undefined {
    const key = this.key(tenantId, appId)
    const raw = this.storage.getItem(key)
    if (!raw) return undefined

    try {
      const envelope = JSON.parse(raw) as CacheEnvelope
      const parsed = capabilityManifestSchema.parse(envelope.manifest)
      if (parsed.tenantId !== tenantId || parsed.appId !== appId) {
        this.storage.removeItem(key)
        return undefined
      }
      if (parsed.expiresAt && Date.parse(parsed.expiresAt) <= Date.now()) {
        this.storage.removeItem(key)
        return undefined
      }
      return parsed
    } catch {
      this.storage.removeItem(key)
      return undefined
    }
  }

  set(manifest: CapabilityManifest): void {
    const envelope: CacheEnvelope = {
      storedAt: new Date().toISOString(),
      manifest
    }
    this.storage.setItem(
      this.key(manifest.tenantId, manifest.appId),
      JSON.stringify(envelope)
    )
  }

  remove(tenantId: string, appId: string): void {
    this.storage.removeItem(this.key(tenantId, appId))
  }

  private key(tenantId: string, appId: string): string {
    return `web-agent-plugin:manifest:${this.contractVersion}:${tenantId}:${appId}`
  }
}
