import { All, Controller, Get, Inject, Post, Query, Req, Res } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import { WebAgentService } from './web-agent.service.js'

@Controller('api/v1/webmcp')
export class WebAgentController {
  constructor(@Inject(WebAgentService) private readonly webAgent: WebAgentService) {}

  @Get('ping')
  ping() {
    return this.webAgent.ping()
  }

  @Get('sse')
  async sse(@Req() request: Request, @Res() response: Response) {
    const sessionId = this.resolveSession(request)
    if (sessionId) {
      this.attachSession(request, sessionId)
      await this.webAgent.handles.handleSseInspector(
        request,
        response,
        '/api/v1/webmcp/messages'
      )
    } else {
      await this.webAgent.handles.handleSseProxy(
        request,
        response,
        '/api/v1/webmcp/messages'
      )
    }
  }

  @Post('messages')
  async messages(@Req() request: Request, @Res() response: Response) {
    await this.webAgent.handles.handleSseMessage(request, response)
  }

  @All('mcp')
  async mcp(@Req() request: Request, @Res() response: Response) {
    response.setHeader('X-MCP-Request-ID', randomUUID())
    response.setHeader('X-Processing-Start', String(Date.now()))
    response.setHeader(
      'X-MCP-Method',
      typeof request.body?.method === 'string' ? request.body.method : request.method
    )
    const sessionId = this.resolveSession(request)
    if (sessionId) {
      this.attachSession(request, sessionId)
      await this.webAgent.handles.handleStreamInspector(request, response)
    } else {
      this.ensureStreamSessionId(request)
      await this.webAgent.handles.handleStreamRequest(request, response)
    }
  }

  @Get('list')
  list() {
    const sessions: Record<string, unknown> = {}
    for (const [sessionId, info] of Object.entries(this.webAgent.handles.clients)) {
      sessions[sessionId] = {
        user: info.user,
        device: info.device,
        type: info.type
      }
    }
    return sessions
  }

  @Get('remoter')
  remoter() {
    const sessions: Record<string, unknown> = {}
    for (const [sessionId, info] of Object.entries(this.webAgent.handles.remoters)) {
      sessions[sessionId] = {
        user: info.user,
        client: info.client,
        device: info.device,
        type: info.type
      }
    }
    return sessions
  }

  @Get('reset')
  reset() {
    return this.webAgent.reset()
  }

  @Get('tools')
  async tools(@Query('sessionId') sessionId: string) {
    const client = this.webAgent.handles.clients[sessionId]?.client
    if (!client) return { result: `No client found for session ID ${sessionId}` }
    return { result: await client.listTools() }
  }

  @Get('client')
  client(@Query('sessionId') sessionId: string) {
    if (typeof sessionId !== 'string' || !sessionId.trim()) {
      return {
        status: 400,
        error: 'MISSING_SESSION_ID',
        message: 'sessionId is required'
      }
    }
    const client = this.webAgent.findClient(sessionId)
    if (!client) {
      return {
        status: 404,
        error: 'SESSION_NOT_FOUND',
        message: `No client found for session ID ${sessionId}`
      }
    }
    return {
      status: 0,
      data: {
        sessionId: client.sessionId,
        user: client.info.user,
        device: client.info.device,
        type: client.info.type
      }
    }
  }

  private resolveSession(request: Request): string | undefined {
    if (typeof request.query.sessionId === 'string') {
      return request.query.sessionId.trim() || undefined
    }
    return undefined
  }

  private ensureStreamSessionId(request: Request): void {
    if (
      request.header('stream-session-id')?.trim() ||
      request.header('mcp-session-id')?.trim()
    ) {
      return
    }
    request.headers['stream-session-id'] = randomUUID()
  }

  private attachSession(request: Request, sessionId: string): void {
    Object.defineProperty(request, 'query', {
      configurable: true,
      value: { ...request.query, sessionId },
      writable: true
    })
  }
}
