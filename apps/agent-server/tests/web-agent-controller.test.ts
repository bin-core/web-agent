import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { WebAgentController } from '../src/web-agent/web-agent.controller.js'
import { WebAgentService } from '../src/web-agent/web-agent.service.js'

function requestStub(options: {
  query?: Record<string, string>
  headers?: Record<string, string>
  body?: Record<string, unknown>
  method?: string
}) {
  const headers = Object.fromEntries(
    Object.entries(options.headers ?? {}).map(([name, value]) => [
      name.toLowerCase(),
      value
    ])
  )
  return {
    query: options.query ?? {},
    headers,
    body: options.body ?? {},
    method: options.method ?? 'POST',
    header: (name: string) => headers[name.toLowerCase()]
  }
}

function responseStub() {
  const response = {
    setHeader: vi.fn(),
    status: vi.fn(),
    json: vi.fn(),
    send: vi.fn()
  }
  response.status.mockReturnValue(response)
  return response
}

describe('WebAgentController official API behavior', () => {
  it('allows MCP initialization without sessionId and generates a stream session', async () => {
    const service = new WebAgentService()
    const handleStreamRequest = vi.fn(async () => undefined)
    service.handles.handleStreamRequest = handleStreamRequest
    const controller = new WebAgentController(service)
    const request = requestStub({
      body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }
    })
    const response = responseStub()

    await controller.mcp(request as unknown as Request, response as unknown as Response)

    expect(handleStreamRequest).toHaveBeenCalledOnce()
    expect(request.headers['stream-session-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    )
    expect(response.status).not.toHaveBeenCalled()
    expect(response.setHeader).toHaveBeenCalledWith(
      'X-MCP-Request-ID',
      expect.any(String)
    )
    expect(response.setHeader).toHaveBeenCalledWith('X-MCP-Method', 'initialize')
  })

  it('keeps an existing stream-session-id unchanged', async () => {
    const service = new WebAgentService()
    const handleStreamRequest = vi.fn(async () => undefined)
    service.handles.handleStreamRequest = handleStreamRequest
    const controller = new WebAgentController(service)
    const request = requestStub({
      headers: { 'stream-session-id': 'stream-1' }
    })

    await controller.mcp(
      request as unknown as Request,
      responseStub() as unknown as Response
    )

    expect(handleStreamRequest).toHaveBeenCalledOnce()
    expect(request.headers['stream-session-id']).toBe('stream-1')
  })

  it('routes a remote MCP call with sessionId to the inspected client', async () => {
    const service = new WebAgentService()
    const handleStreamInspector = vi.fn(async () => undefined)
    service.handles.handleStreamInspector = handleStreamInspector
    const controller = new WebAgentController(service)
    const request = requestStub({
      query: { sessionId: ' page-1 ' }
    })

    await controller.mcp(
      request as unknown as Request,
      responseStub() as unknown as Response
    )

    expect(handleStreamInspector).toHaveBeenCalledOnce()
    expect(request.query).toEqual({ sessionId: 'page-1' })
  })

  it('returns official missing-session and suffix-match responses for /client', () => {
    const service = new WebAgentService()
    service.handles.clients['session-abcdef'] = {
      user: 'demo',
      device: { ip: '127.0.0.1' },
      type: 'StreamableHTTP'
    } as never
    const controller = new WebAgentController(service)

    expect(controller.client('')).toEqual({
      status: 400,
      error: 'MISSING_SESSION_ID',
      message: 'sessionId is required'
    })
    expect(controller.client('abcdef')).toEqual({
      status: 0,
      data: {
        sessionId: 'session-abcdef',
        user: 'demo',
        device: { ip: '127.0.0.1' },
        type: 'StreamableHTTP'
      }
    })
  })
})
