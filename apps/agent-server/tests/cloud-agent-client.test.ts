import { describe, expect, it, vi } from 'vitest'
import { CloudAgentClient } from '../src/cloud-agent/cloud-agent-client.js'
import { parseCloudAgentSse } from '../src/cloud-agent/cloud-agent-sse.js'

describe('CloudAgentClient', () => {
  it('sends authenticated JSON requests with an idempotency key', async () => {
    const fetchMock = vi.fn(async () => Response.json({ id: 'agent_1', version: 1 }))
    const client = new CloudAgentClient(
      'http://127.0.0.1:8090',
      'pt_test',
      fetchMock as typeof fetch
    )

    await client.post(
      '/api/v1/cloud/agents',
      { name: 'test' },
      { idempotencyKey: 'agent-key' }
    )

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:8090/api/v1/cloud/agents',
      expect.objectContaining({
        method: 'POST',
        headers: expect.any(Headers)
      })
    )
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    const headers = init.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer pt_test')
    expect(headers.get('Idempotency-Key')).toBe('agent-key')
  })

  it('parses document-compatible SSE frames', async () => {
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'id: evt_1\nevent: agent.message\ndata: {"type":"agent.message"}\n\n'
          )
        )
        controller.close()
      }
    })

    const frames = []
    for await (const frame of parseCloudAgentSse(stream)) frames.push(frame)
    expect(frames).toEqual([
      {
        id: 'evt_1',
        event: 'agent.message',
        data: '{"type":"agent.message"}'
      }
    ])
  })

  it('subscribes to assistant message deltas', async () => {
    const encoder = new TextEncoder()
    const fetchMock = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(
                encoder.encode(
                  'event: assistant-stream\ndata: {"type":"assistant-stream","frame":{"type":"chunk","chunk":{"type":"text-delta","text":"你好"}}}\n\n'
                )
              )
              controller.close()
            }
          }),
          { status: 200 }
        )
    )
    const client = new CloudAgentClient(
      'http://127.0.0.1:8080',
      'pt_test',
      fetchMock as typeof fetch
    )

    const stream = await client.streamEvents('sess_1', new AbortController().signal)
    const frames = []
    for await (const frame of stream) frames.push(frame)

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      'event_deltas%5B%5D=agent.message'
    )
    expect(frames[0]?.event).toBe('assistant-stream')
  })
})
