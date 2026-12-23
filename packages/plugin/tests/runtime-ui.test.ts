import { describe, expect, it, vi } from 'vitest'
import {
  FixtureAgentTransport,
  PluginRuntime,
  type AgentTransport
} from '@web-agent/plugin-core'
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

  it('updates duplicate process steps in place instead of creating duplicate keys', async () => {
    let subscriber: Parameters<AgentTransport['subscribe']>[0] | undefined
    const transport: AgentTransport = {
      async connect() {},
      updateLocalTools() {},
      async sendMessage(input) {
        subscriber?.({
          type: 'process',
          runId: input.runId,
          step: {
            id: 'tool-result-call-duplicate',
            kind: 'tool_result',
            title: '工具完成：Bash',
            output: 'first',
            createdAt: '2026-12-17T00:00:00.000Z'
          }
        })
        subscriber?.({
          type: 'process',
          runId: input.runId,
          step: {
            id: 'tool-result-call-duplicate',
            kind: 'tool_result',
            title: '工具完成：Bash',
            output: 'compacted',
            createdAt: '2026-12-17T00:00:01.000Z'
          }
        })
        subscriber?.({
          type: 'assistant.completed',
          runId: input.runId,
          content: '完成'
        })
      },
      async cancel() {},
      subscribe(listener) {
        subscriber = listener
        return () => {
          subscriber = undefined
        }
      },
      async disconnect() {}
    }
    const runtime = new PluginRuntime({
      config: {
        tenantId: 'tenant-a',
        appId: 'editor',
        locale: 'zh-CN',
        pageToolsMode: 'generic',
        agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
        auth: { apiKey: 'test' },
        limits: {
          toolTimeoutMs: 30_000,
          maxPatchBytes: 262_144,
          maxMessageChars: 20_000
        }
      },
      transport,
      hostBridge: new HostBridge({
        limits: {
          toolTimeoutMs: 30_000,
          maxPatchBytes: 262_144,
          maxMessageChars: 20_000
        }
      })
    })

    await runtime.initialize()
    await runtime.sendMessage('执行测试')

    const assistant = [...runtime.getSnapshot().messages]
      .reverse()
      .find((message) => message.role === 'assistant')
    expect(assistant?.process).toEqual([
      expect.objectContaining({
        id: 'tool-result-call-duplicate',
        output: 'compacted'
      })
    ])

    await runtime.destroy()
  })

  it('finishes the streaming message when the current run is cancelled', async () => {
    const cancel = vi.fn(async () => undefined)
    const transport: AgentTransport = {
      async connect() {},
      updateLocalTools() {},
      async sendMessage() {
        return new Promise<void>(() => undefined)
      },
      cancel,
      subscribe() {
        return () => undefined
      },
      async disconnect() {}
    }
    const runtime = new PluginRuntime({
      config: {
        tenantId: 'tenant-a',
        appId: 'editor',
        locale: 'zh-CN',
        pageToolsMode: 'generic',
        agentEndpoint: 'http://localhost:3000/api/v1/webmcp/mcp',
        auth: { apiKey: 'test' },
        limits: {
          toolTimeoutMs: 30_000,
          maxPatchBytes: 262_144,
          maxMessageChars: 20_000
        }
      },
      transport,
      hostBridge: new HostBridge({
        limits: {
          toolTimeoutMs: 30_000,
          maxPatchBytes: 262_144,
          maxMessageChars: 20_000
        }
      })
    })

    await runtime.initialize()
    void runtime.sendMessage('执行测试')
    await runtime.cancel()

    const snapshot = runtime.getSnapshot()
    const assistant = snapshot.messages.at(-1)
    expect(cancel).toHaveBeenCalledOnce()
    expect(snapshot.activeRunId).toBeUndefined()
    expect(snapshot.progressMessage).toBeUndefined()
    expect(assistant).toEqual(
      expect.objectContaining({
        role: 'assistant',
        status: 'complete',
        content: '已停止生成'
      })
    )

    await runtime.destroy()
  })
})
