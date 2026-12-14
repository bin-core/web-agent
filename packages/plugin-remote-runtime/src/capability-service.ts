import type { CapabilitySnapshot, PluginConfig } from '@web-agent/plugin-contracts'
import type { CapabilityProvider } from '@web-agent/plugin-core'
import { resolveCapabilities } from './capability-resolver'
import type { ManifestLoader } from './manifest-loader'
import { loadSkillBundles } from './skill-loader'

export class CapabilityService implements CapabilityProvider {
  constructor(
    private readonly loader: ManifestLoader,
    private readonly config: PluginConfig,
    private readonly fetcher: typeof fetch = globalThis.fetch
  ) {}

  async load(): Promise<CapabilitySnapshot> {
    if (!this.config.manifestEndpoint) {
      return {
        version: 'none',
        skills: [],
        mcpServers: [],
        source: 'empty'
      }
    }

    const result = await this.loader.load({
      endpoint: this.config.manifestEndpoint,
      tenantId: this.config.tenantId,
      appId: this.config.appId
    })
    await loadSkillBundles(result.manifest, this.fetcher)
    return resolveCapabilities(result.manifest, result.source)
  }
}
