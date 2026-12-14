import { describe, expect, it, vi } from 'vitest'
import { HostBridge } from '../src'

const limits = {
  toolTimeoutMs: 30_000,
  maxPatchBytes: 1_024,
  maxMessageChars: 20_000
}

describe('HostBridge', () => {
  it('lists adapter targets and applies a valid patch', async () => {
    const apply = vi.fn(async () => ({ success: true }))
    const bridge = new HostBridge({ limits })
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

    expect(await bridge.listTargets()).toHaveLength(1)
    const outcome = await bridge.applyPatch({
      adapterId: 'editor',
      targetId: 'article.title',
      operation: 'replace',
      value: 'West Lake'
    })

    expect(outcome.ok).toBe(true)
    expect(apply).toHaveBeenCalledOnce()
  })

  it.each([
    [
      'unknown adapter',
      {
        adapterId: 'missing',
        targetId: 'title',
        operation: 'replace',
        value: 'x'
      }
    ],
    [
      'unknown target',
      {
        adapterId: 'editor',
        targetId: 'missing',
        operation: 'replace',
        value: 'x'
      }
    ],
    [
      'oversized value',
      {
        adapterId: 'editor',
        targetId: 'article.title',
        operation: 'replace',
        value: 'x'.repeat(2_000)
      }
    ]
  ])('rejects %s without applying', async (_name, patch) => {
    const apply = vi.fn(async () => ({ success: true }))
    const bridge = new HostBridge({ limits })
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

    const outcome = await bridge.applyPatch(patch)
    expect(outcome.ok).toBe(false)
    expect(apply).not.toHaveBeenCalled()
  })

  it('rejects read-only targets', async () => {
    const bridge = new HostBridge({ limits })
    bridge.registerAdapter({
      id: 'editor',
      listTargets: async () => [
        {
          id: 'article.title',
          label: 'Title',
          description: 'Article title',
          kinds: ['text'],
          writable: false
        }
      ],
      apply: async () => ({ success: true })
    })

    expect(
      (
        await bridge.applyPatch({
          adapterId: 'editor',
          targetId: 'article.title',
          operation: 'replace',
          value: 'x'
        })
      ).ok
    ).toBe(false)
  })
})
