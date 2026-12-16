import { describe, expect, it } from 'vitest'
import { FixtureAgentTransport, PluginRuntime } from '@web-agent/plugin-core'
import { HostBridge } from '@web-agent/plugin-host-bridge'

describe('runtime UI integration', () => {
  it('rejects UI adapter registration in generic mode', () => {
    const runtime = new PluginRuntime({
      config: {
        tenantId: 'tenant-a',
        appId: 'editor',
        locale: 'en-US',
        pageToolsMode: 'generic',
        agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
        auth: { apiKey: 'test' },
        limits: {
          toolTimeoutMs: 30_000,
          maxPatchBytes: 262_144,
          maxMessageChars: 20_000
        }
      },
      transport: new FixtureAgentTransport(),
      hostBridge: new HostBridge({
        limits: {
          toolTimeoutMs: 30_000,
          maxPatchBytes: 262_144,
          maxMessageChars: 20_000
        }
      })
    })

    expect(() =>
      runtime.registerUiAdapter({
        id: 'article-editor',
        listTargets: async () => [],
        apply: async () => ({ success: true })
      })
    ).toThrow('pageToolsMode=generic')
  })

  it('routes fixture Agent output into a registered host target', async () => {
    let title = 'Untitled'
    const bridge = new HostBridge({
      limits: {
        toolTimeoutMs: 30_000,
        maxPatchBytes: 262_144,
        maxMessageChars: 20_000
      }
    })
    bridge.registerAdapter({
      id: 'article-editor',
      listTargets: async () => [
        {
          id: 'article.title',
          label: 'Title',
          description: 'Article title',
          kinds: ['text'],
          writable: true
        }
      ],
      apply: async (patch) => {
        title = String(patch.value)
        return { success: true }
      }
    })

    const runtime = new PluginRuntime({
      config: {
        tenantId: 'tenant-a',
        appId: 'editor',
        locale: 'en-US',
        pageToolsMode: 'adapter',
        agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
        auth: { apiKey: 'test' },
        limits: {
          toolTimeoutMs: 30_000,
          maxPatchBytes: 262_144,
          maxMessageChars: 20_000
        }
      },
      transport: new FixtureAgentTransport(),
      hostBridge: bridge
    })

    await runtime.initialize()
    await runtime.sendMessage('把标题设置为西湖冬景')
    await new Promise((resolve) => setTimeout(resolve, 60))

    expect(title).toBe('西湖冬景')
    const assistant = [...runtime.getSnapshot().messages]
      .reverse()
      .find((message) => message.role === 'assistant')
    expect(assistant?.process).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'tool_call',
          title: '调用工具：ui.apply_patch'
        }),
        expect.objectContaining({
          kind: 'tool_result',
          title: '工具完成：ui.apply_patch',
          isError: false
        })
      ])
    )
    await runtime.destroy()
  })
})
