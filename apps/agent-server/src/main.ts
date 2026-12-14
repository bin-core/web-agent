import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module.js'
import { loadServerConfig } from './config/server-config.js'

async function bootstrap(): Promise<void> {
  const config = loadServerConfig()
  const app = await NestFactory.create(AppModule)
  app.enableCors({
    origin: config.corsOrigins,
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
    exposedHeaders: ['mcp-session-id', 'mcp-protocol-version']
  })
  app.enableShutdownHooks()
  await app.listen(config.port, '0.0.0.0')
  console.log(`Agent Server running on http://localhost:${config.port}`)
}

void bootstrap()
