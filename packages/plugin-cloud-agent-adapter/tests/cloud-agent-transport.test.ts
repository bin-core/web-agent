import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentTransportEvent } from '@web-agent/plugin-contracts'
import { CloudAgentTransport } from '../src'

const bridgeMocks = vi.hoisted(() => ({
  options: undefined as unknown,
  connect: vi.fn(async () => 'page-session-1'),
  close: vi.fn(async () => undefined),
  updateLocalTools: vi.fn()
}))

vi.mock('@web-agent/plugin-opentiny-adapter', () => ({
  OpenTinyPageBridge: class {
    constructor(options: unknown) {
      bridgeMocks.options = options
    }
    connect = bridgeMocks.connect
    close = bridgeMocks.close
    updateLocalTools = bridgeMocks.updateLocalTools
  }
}))

describe('CloudAgentTransport', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('uses the same-origin BFF path when bffBaseUrl is omitted', async () => {
    const fetchMock = vi.fn(async () => Response.json({ sessionId: 'cloud-session-1' }))
    const transport = new CloudAgentTransport({
      fetch: fetchMock as typeof fetch
    })

    await transport.connect({
      tenantId: 'tenant-a',
      appId: 'editor',
      endpoint: '/api/v1/webmcp/mcp',
      locale: 'zh-CN',
      pageToolsMode: 'generic',
      credential: 'bff-token'
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/agent/sessions/page-session-1/prepare',
      expect.objectContaining({ method: 'POST' })
    )
    await transport.disconnect()
  })

  it('prepares the BFF session and streams normalized chat events', async () => {
    const encoder = new TextEncoder()
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      void init
      const url = String(input)
      if (url.endsWith('/prepare')) {
        return Response.json({ sessionId: 'cloud-session-1' })
      }
      if (url.endsWith('/chat/stream')) {
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(
                encoder.encode('event: delta\ndata: {"text":"西湖"}\n\n')
              )
              controller.enqueue(
                encoder.encode(
                  'event: process\ndata: {"id":"step-1","kind":"tool_call","title":"调用工具：ui.apply_patch","input":{"targetId":"article.title"},"createdAt":"2026-12-16T00:00:00.000Z"}\n\n'
                )
              )
              controller.enqueue(
                encoder.encode('event: done\ndata: {"content":"西湖冬景"}\n\n')
              )
              controller.close()
            }
          }),
          { headers: { 'Content-Type': 'text/event-stream' } }
        )
      }
      if (url.endsWith('/close')) return Response.json({ closed: true })
      return new Response('not found', { status: 404 })
    })

    const transport = new CloudAgentTransport({
      bffBaseUrl: 'http://localhost:8245/api/v1/agent',
      webAgentToken: 'web-agent-token',
      fetch: fetchMock as typeof fetch
    })
    const events: AgentTransportEvent[] = []
    transport.subscribe((event) => events.push(event))

    await transport.connect({
      tenantId: 'tenant-a',
      appId: 'editor',
      endpoint: 'https://web-agent.example.com/mcp',
      locale: 'zh-CN',
      pageToolsMode: 'generic',
      credential: 'bff-token'
    })
    await transport.sendMessage({ text: '生成西湖冬景', runId: 'run-1' })

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8245/api/v1/agent/sessions/page-session-1/prepare',
      expect.objectContaining({ method: 'POST' })
    )
    expect(bridgeMocks.options).toEqual(
      expect.objectContaining({
        genericPageTool: true
      })
    )
    const prepareCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/prepare')
    )
    const prepareInit = prepareCall?.[1] as RequestInit | undefined
    expect(JSON.parse(String(prepareInit?.body))).toEqual({
      pageToolsMode: 'generic'
    })
    const chatCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/chat/stream')
    )
    const chatInit = chatCall?.[1] as RequestInit | undefined
    expect(JSON.parse(String(chatInit?.body))).toEqual({
      message: '生成西湖冬景',
      sessionId: 'page-session-1',
      pageToolsMode: 'generic'
    })
    expect(events).toContainEqual({
      type: 'assistant.delta',
      runId: 'run-1',
      delta: '西湖'
    })
    expect(events).toContainEqual({
      type: 'process',
      runId: 'run-1',
      step: {
        id: 'step-1',
        kind: 'tool_call',
        title: '调用工具：ui.apply_patch',
        input: { targetId: 'article.title' },
        createdAt: '2026-12-16T00:00:00.000Z'
      }
    })
    expect(events).toContainEqual({
      type: 'assistant.completed',
      runId: 'run-1',
      content: '西湖冬景'
    })

    await transport.disconnect()
    expect(bridgeMocks.close).toHaveBeenCalledOnce()
  })
})
