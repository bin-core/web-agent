import type { UiAdapter, UiTargetWithAdapter } from '@web-agent/plugin-contracts'
import { uiTargetSchema } from '@web-agent/plugin-contracts'

export class AdapterRegistry {
  private readonly adapters = new Map<string, UiAdapter>()

  register(adapter: UiAdapter): () => void {
    const id = adapter.id.trim()
    if (!id) {
      throw new Error('必须提供页面适配器标识')
    }
    if (this.adapters.has(id)) {
      throw new Error(`页面适配器已注册：${id}`)
    }

    const normalized: UiAdapter = {
      ...adapter,
      id
    }
    this.adapters.set(id, normalized)

    return () => {
      if (this.adapters.get(id) === normalized) {
        this.adapters.delete(id)
      }
    }
  }

  get(id: string): UiAdapter | undefined {
    return this.adapters.get(id)
  }

  async listAllTargets(): Promise<UiTargetWithAdapter[]> {
    const output: UiTargetWithAdapter[] = []
    const targetIds = new Set<string>()

    for (const adapter of this.adapters.values()) {
      const targets = await adapter.listTargets()
      for (const candidate of targets) {
        const target = uiTargetSchema.parse(candidate)
        const key = `${adapter.id}:${target.id}`
        if (targetIds.has(key)) {
          throw new Error(`页面写入目标重复：${key}`)
        }
        targetIds.add(key)
        output.push({ ...target, adapterId: adapter.id })
      }
    }

    return output
  }

  clear(): void {
    this.adapters.clear()
  }
}
