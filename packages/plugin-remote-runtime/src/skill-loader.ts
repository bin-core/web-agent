import type { CapabilityManifest, SkillDescriptor } from '@web-agent/plugin-contracts'

export type SkillBundle = {
  descriptor: SkillDescriptor
  entry: string
  references: string[]
}

export async function loadSkillBundles(
  manifest: CapabilityManifest,
  fetcher: typeof fetch
): Promise<SkillBundle[]> {
  return Promise.all(
    manifest.skills
      .filter((skill) => skill.enabled)
      .map(async (skill) => {
        const entry = await loadText(skill.entryUrl, skill.checksum, fetcher)
        const references = await Promise.all(
          skill.referenceUrls.map((url) => loadText(url, undefined, fetcher))
        )
        return { descriptor: skill, entry, references }
      })
  )
}

async function loadText(
  url: string,
  checksum: string | undefined,
  fetcher: typeof fetch
): Promise<string> {
  const response = await fetcher(url)
  if (!response.ok) {
    throw new Error(`Skill asset request failed with HTTP ${response.status}`)
  }
  const text = await response.text()
  if (checksum) {
    const actual = await sha256(text)
    if (actual.toLowerCase() !== checksum.toLowerCase()) {
      throw new Error(`Skill checksum mismatch: ${url}`)
    }
  }
  return text
}

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}
