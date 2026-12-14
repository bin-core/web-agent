import type { CapabilityManifest, CapabilitySnapshot } from '@web-agent/plugin-contracts'

export function resolveCapabilities(
  manifest: CapabilityManifest,
  source: CapabilitySnapshot['source']
): CapabilitySnapshot {
  return {
    version: manifest.version,
    skills: manifest.skills.filter((skill) => skill.enabled),
    mcpServers: manifest.mcpServers
      .filter((server) => server.enabled)
      .map((server) => ({
        ...server,
        toolAllowlist: uniqueNonEmpty(server.toolAllowlist)
      })),
    source
  }
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))]
}
