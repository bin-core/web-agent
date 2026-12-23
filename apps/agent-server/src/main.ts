import 'reflect-metadata'
import { randomUUID } from 'node:crypto'
import { NestFactory } from '@nestjs/core'
import { json, urlencoded } from 'express'
import type { NextFunction, Request, Response } from 'express'
import { AppModule } from './app.module.js'
import { loadServerConfig } from './config/server-config.js'

async function bootstrap(): Promise<void> {
  const config = loadServerConfig()
  const app = await NestFactory.create(AppModule, { bodyParser: false })
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('X-Request-ID', randomUUID())
    next()
  })
  const allowAllOrigins = config.corsOrigins.includes('*')
  app.enableCors({
    origin: allowAllOrigins
      ? (
          origin: string | undefined,
          callback: (error: Error | null, allowOrigin?: string) => void
        ) => callback(null, origin || '*')
      : config.corsOrigins,
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Accept',
      'Authorization',
      'X-Agent-Key',
      'stream-session-id',
      'Mcp-Session-Id',
      'mcp-protocol-version',
      'Last-Event-ID'
    ],
    exposedHeaders: [
      'mcp-session-id',
      'mcp-protocol-version',
      'X-Request-ID',
      'X-MCP-Request-ID',
      'X-MCP-Method',
      'X-Processing-Start'
    ]
  })
  const defaultJson = json({ limit: '1mb' })
  const mcpJson = json({ limit: '5mb' })
  app.use((request: Request, response: Response, next: NextFunction) => {
    const parser = request.path.startsWith('/api/v1/webmcp/mcp') ? mcpJson : defaultJson
    parser(request, response, next)
  })
  app.use(urlencoded({ extended: true, limit: '1mb' }))
  app.enableShutdownHooks()
  await app.listen(config.port, '0.0.0.0')
  console.log(`Agent Server running on http://localhost:${config.port}`)
}

void bootstrap()
