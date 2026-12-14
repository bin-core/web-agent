import { describe, expect, it, vi } from 'vitest'
import { HostBridge } from '@web-agent/plugin-host-bridge'
import { createUiTools, LocalToolRegistry } from '../src'

describe('local UI tools', () => {
  it('discovers targets and applies patches through the host bridge', async () => {
    const apply = vi.fn(async () => ({ success: true }))
    const bridge = new HostBridge({
      limits: {
        toolTimeoutMs: 30_000,
        maxPatchBytes: 262_144,
        maxMessageChars: 20_000
      }
    })
    bridge.registerAdapter({
      id: 'editor',
      listTargets: async () => [
        {
          id: 'article.title',
          label: 'Title',
          description: 'Article title',
          kinds: ['text'],
          writable: true
        }
      ],
      apply
    })

    const registry = new LocalToolRegistry()
    for (const tool of createUiTools({ hostBridge: bridge, maxPatchBytes: 262_144 })) {
      registry.register(tool)
    }

    const list = await registry.execute('ui.list_targets', {}, 30_000)
    expect(list.ok).toBe(true)
    expect(list.content).toEqual([
      expect.objectContaining({ adapterId: 'editor', id: 'article.title' })
    ])

    const applied = await registry.execute(
      'ui.apply_patch',
      {
        adapterId: 'editor',
        targetId: 'article.title',
        operation: 'replace',
        value: 'West Lake'
      },
      30_000
    )
    expect(applied.ok).toBe(true)
    expect(apply).toHaveBeenCalledOnce()
  })

  it('returns an error for unknown local tools', async () => {
    const registry = new LocalToolRegistry()
    const result = await registry.execute('missing', {}, 30_000)
    expect(result).toEqual({ ok: false, error: '未知的本地工具：missing' })
  })
})
