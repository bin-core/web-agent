import { afterEach, describe, expect, it, vi } from 'vitest'
import { HostBridge } from '../src'

const limits = {
  toolTimeoutMs: 30_000,
  maxPatchBytes: 1_024,
  maxMessageChars: 20_000
}

afterEach(() => {
  document.body.innerHTML = ''
  document.head
    .querySelectorAll('style[data-web-agent-adapter-feedback-style]')
    .forEach((node) => node.remove())
  Reflect.deleteProperty(window, '__pageAgentSimulatorMask')
  Reflect.deleteProperty(window, 'matchMedia')
})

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

  it('reuses the OpenTiny cursor mask when an adapter resolves its DOM target', async () => {
    const target = createVisualTarget()
    const show = vi.fn()
    const hide = vi.fn()
    const borderElement = vi.fn()
    const removeBorderElement = vi.fn()
    const maskWrapper = document.createElement('div')
    document.body.append(maskWrapper)
    Object.defineProperty(window, '__pageAgentSimulatorMask', {
      configurable: true,
      value: {
        wrapper: maskWrapper,
        show,
        hide,
        borderElement,
        removeBorderElement
      }
    })
    defineReducedMotion()

    const resolveElement = vi.fn(async () => target)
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
      resolveElement,
      apply
    })

    const outcome = await bridge.applyPatch({
      adapterId: 'editor',
      targetId: 'article.title',
      operation: 'replace',
      value: 'West Lake'
    })

    expect(outcome.ok).toBe(true)
    expect(resolveElement).toHaveBeenCalledWith('article.title')
    expect(show).toHaveBeenCalledWith({ showCursor: true })
    expect(borderElement).toHaveBeenCalledWith(target)
    expect(removeBorderElement).toHaveBeenCalled()
    expect(hide).toHaveBeenCalled()
  })

  it('shows a fallback cursor overlay in adapter-only mode', async () => {
    const target = createVisualTarget()
    defineReducedMotion()
    let overlayVisibleDuringApply = false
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
      resolveElement: () => target,
      apply: async () => {
        overlayVisibleDuringApply = Boolean(
          document.querySelector('[data-web-agent-adapter-feedback]')
        )
        return { success: true }
      }
    })

    const outcome = await bridge.applyPatch({
      adapterId: 'editor',
      targetId: 'article.title',
      operation: 'replace',
      value: 'West Lake'
    })

    expect(outcome.ok).toBe(true)
    expect(overlayVisibleDuringApply).toBe(true)
    expect(document.querySelector('[data-web-agent-adapter-feedback]')).toBeNull()
  })
})

function createVisualTarget(): HTMLInputElement {
  const target = document.createElement('input')
  document.body.append(target)
  vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({
    x: 20,
    y: 30,
    left: 20,
    top: 30,
    right: 220,
    bottom: 70,
    width: 200,
    height: 40,
    toJSON: () => ({})
  } as DOMRect)
  return target
}

function defineReducedMotion(): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => true
    })
  })
}
