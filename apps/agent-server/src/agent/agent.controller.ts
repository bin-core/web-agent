import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException
} from '@nestjs/common'
import type { Request, Response } from 'express'
import { AgentService, type StreamAgentRequest } from './agent.service.js'
import { normalizePageToolsMode } from './session-mcp.js'

@Controller('api/v1/agent')
export class AgentController {
  constructor(@Inject(AgentService) private readonly agentService: AgentService) {}

  @Get('runtime')
  runtime(@Req() request: Request) {
    this.assertAuthorized(request)
    return this.agentService.getRuntimeInfo()
  }

  @Post('chat')
  async chat(@Body() body: StreamAgentRequest, @Req() request: Request) {
    this.assertAuthorized(request)
    this.validateRequest(body)
    return { content: await this.agentService.chat(body) }
  }

  @Post('chat/stream')
  async stream(
    @Body() body: StreamAgentRequest,
    @Req() request: Request,
    @Res() response: Response
  ): Promise<void> {
    this.assertAuthorized(request)
    this.validateRequest(body)

    response.status(200)
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    response.setHeader('Cache-Control', 'no-cache, no-transform')
    response.setHeader('Connection', 'keep-alive')
    response.setHeader('X-Accel-Buffering', 'no')
    response.flushHeaders()
    writeEvent(response, 'status', { message: 'Cloud Agent 正在处理' })

    const controller = new AbortController()
    const heartbeat = setInterval(() => {
      if (!response.writableEnded) response.write(': heartbeat\n\n')
    }, 10_000)
    request.on('aborted', () => controller.abort())
    response.on('close', () => {
      if (!response.writableEnded) controller.abort()
    })

    try {
      const content = await this.agentService.stream(
        body,
        (delta) => writeEvent(response, 'delta', { text: delta }),
        (message) => writeEvent(response, 'status', { message }),
        controller.signal,
        (step) => writeEvent(response, 'process', step)
      )
      writeEvent(response, 'done', { content })
    } catch (error) {
      writeEvent(response, 'error', {
        message: error instanceof Error ? error.message : 'Agent 执行失败'
      })
    } finally {
      clearInterval(heartbeat)
      response.end()
    }
  }

  @Post('sessions/:sessionId/close')
  async closeSession(@Param('sessionId') sessionId: string, @Req() request: Request) {
    this.assertAuthorized(request)
    await this.agentService.closePageSession(sessionId)
    return { closed: true }
  }

  @Post('sessions/:sessionId/prepare')
  async prepareSession(
    @Param('sessionId') sessionId: string,
    @Body() body: { pageToolsMode?: unknown },
    @Req() request: Request
  ) {
    this.assertAuthorized(request)
    if (!sessionId.trim()) {
      throw new BadRequestException('sessionId 不能为空')
    }
    if (sessionId.length > 256) {
      throw new BadRequestException('sessionId 不能超过 256 个字符')
    }
    try {
      const cloudAgentSessionId = await this.agentService.preparePageSession(
        sessionId,
        normalizePageToolsMode(body?.pageToolsMode)
      )
      return { sessionId: cloudAgentSessionId }
    } catch (error) {
      throw new BadGatewayException(
        error instanceof Error ? error.message : 'Cloud Agent Session 准备失败'
      )
    }
  }

  private assertAuthorized(request: Request): void {
    const expected = this.agentService.getConfig().apiKey
    if (!expected) return
    if (request.header('x-agent-key') !== expected) {
      throw new UnauthorizedException('Agent 服务鉴权失败')
    }
  }

  private validateRequest(body: StreamAgentRequest): void {
    if (!body?.message?.trim()) {
      throw new BadRequestException('message 不能为空')
    }
    if (!body?.sessionId?.trim()) {
      throw new BadRequestException('sessionId 不能为空')
    }
  }
}

function writeEvent(response: Response, event: string, data: unknown): void {
  if (response.writableEnded) return
  response.write(`event: ${event}\n`)
  response.write(`data: ${JSON.stringify(data)}\n\n`)
}
