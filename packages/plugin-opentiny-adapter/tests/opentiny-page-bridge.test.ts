import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LocalToolDefinition } from '@web-agent/plugin-contracts'
import { OpenTinyPageBridge } from '../src'

const mocks = vi.hoisted(() => ({
  initializeBuiltinWebMCP: vi.fn(),
  connect: vi.fn(async () => ({ sessionId: 'page-session', transport: {} })),
  close: vi.fn(async () => undefined)
}))

vi.mock('@opentiny/next-sdk/core', () => ({
  initializeBuiltinWebMCP: mocks.initializeBuiltinWebMCP,
  WebMcpClient: class {
    connect = mocks.connect
    close = mocks.close
  }
}))

describe('OpenTinyPageBridge', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(document, 'modelContext', {
      configurable: true,
      value: { registerTool: vi.fn() }
    })
  })

  it('registers local tools and connects builtin WebMCP to WebAgent', async () => {
    const tool: LocalToolDefinition = {
      name: 'ui.apply_patch',
      description: '写入页面',
      inputSchema: { type: 'object' },
      policy: 'write',
      execute: async () => ({ ok: true, content: '完成' })
    }
    const bridge = new OpenTinyPageBridge({
      endpoint: 'https://web-agent.example.com/mcp',
      token: 'short-token'
    })
    bridge.updateLocalTools([tool])

    await expect(bridge.connect()).resolves.toBe('page-session')
    expect(mocks.initializeBuiltinWebMCP).toHaveBeenCalledOnce()
    expect(mocks.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: true,
        builtin: true,
        url: 'https://web-agent.example.com/mcp',
        token: 'short-token'
      })
    )
    expect((document as any).modelContext.registerTool).toHaveBeenCalledOnce()
    await bridge.close()
    expect(mocks.close).toHaveBeenCalledOnce()
  })
})
