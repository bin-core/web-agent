import type {
  PluginLimits,
  UiAdapter,
  UiApplyResult,
  UiTargetWithAdapter
} from '@web-agent/plugin-contracts'
import {
  uiPatchSchema,
  uiTargetSchema,
  utf8ByteLength
} from '@web-agent/plugin-contracts'
import { AdapterRegistry } from './adapter-registry'
import { beginElementInteraction, type InteractionFeedback } from './interaction-feedback'

export type PatchOutcome =
  | {
      ok: true
      result: UiApplyResult
    }
  | {
      ok: false
      error: string
    }

export type HostBridgeOptions = {
  limits: PluginLimits
}

export class HostBridge {
  private readonly registry = new AdapterRegistry()
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly options: HostBridgeOptions) {}

  registerAdapter(adapter: UiAdapter): () => void {
    return this.registry.register(adapter)
  }

  async listTargets(): Promise<UiTargetWithAdapter[]> {
    return this.registry.listAllTargets()
  }

  applyPatch(input: unknown): Promise<PatchOutcome> {
    const task = this.queue.then(() => this.applyNow(input))
    this.queue = task.catch(() => undefined)
    return task
  }

  clear(): void {
    this.registry.clear()
  }

  private async applyNow(input: unknown): Promise<PatchOutcome> {
    const parsed = uiPatchSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: '页面写入参数格式不正确' }
    }

    const patch = parsed.data
    if (utf8ByteLength(patch.value) > this.options.limits.maxPatchBytes) {
      return { ok: false, error: '页面写入内容超过大小限制' }
    }

    const adapter = this.registry.get(patch.adapterId)
    if (!adapter) {
      return { ok: false, error: `未知的页面适配器：${patch.adapterId}` }
    }

    let targets
    try {
      targets = (await adapter.listTargets()).map((target) =>
        uiTargetSchema.parse(target)
      )
    } catch {
      return { ok: false, error: '页面适配器返回了无效的目标列表' }
    }

    const target = targets.find((item) => item.id === patch.targetId)
    if (!target) {
      return {
        ok: false,
        error: `未知的页面写入目标：${patch.adapterId}:${patch.targetId}`
      }
    }
    if (!target.writable) {
      return { ok: false, error: `页面写入目标只读：${patch.targetId}` }
    }

    let feedback: InteractionFeedback | undefined
    if (adapter.resolveElement) {
      try {
        const element = await adapter.resolveElement(patch.targetId)
        if (element) feedback = await beginElementInteraction(element)
      } catch {
        // Visual feedback is optional and must never block an adapter write.
      }
    }

    try {
      const result = await adapter.apply(patch)
      await feedback?.finish(result.success)
      if (!result.success) {
        return { ok: false, error: result.message ?? '页面适配器拒绝了写入请求' }
      }
      return { ok: true, result }
    } catch (error) {
      await feedback?.finish(false)
      return {
        ok: false,
        error: error instanceof Error ? error.message : '页面写入失败'
      }
    }
  }
}
