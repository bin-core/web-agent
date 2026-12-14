import { All, Controller, Get, Inject, Post, Query, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { WebAgentService } from './web-agent.service.js'

@Controller('api/v1/webmcp')
export class WebAgentController {
  constructor(@Inject(WebAgentService) private readonly webAgent: WebAgentService) {}

  @Get('ping')
  ping() {
    return this.webAgent.info()
  }

  @Get('sse')
  async sse(@Req() request: Request, @Res() response: Response) {
    const sessionId =
      typeof request.query.sessionId === 'string' ? request.query.sessionId : undefined
    if (sessionId) {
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
    response.setHeader('X-MCP-Request-ID', crypto.randomUUID())
    if (request.query.sessionId) {
      await this.webAgent.handles.handleStreamInspector(request, response)
    } else {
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
    return this.webAgent.handles.reset()
  }

  @Get('tools')
  async tools(@Query('sessionId') sessionId: string) {
    const client = this.webAgent.handles.clients[sessionId]?.client
    if (!client) return { result: `No client found for session ID ${sessionId}` }
    return { result: await client.listTools() }
  }

  @Get('client')
  client(@Query('sessionId') sessionId: string) {
    const entry = this.webAgent.handles.clients[sessionId]
    if (!entry) {
      return {
        status: 404,
        error: 'SESSION_NOT_FOUND',
        message: `No client found for session ID ${sessionId}`
      }
    }
    return {
      status: 0,
      data: {
        sessionId,
        user: entry.user,
        device: entry.device,
        type: entry.type
      }
    }
  }
}
