import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { resolve } from 'node:path'
import { AgentController } from './agent/agent.controller.js'
import { AgentService } from './agent/agent.service.js'
import { HealthController } from './health/health.controller.js'
import { WebAgentController } from './web-agent/web-agent.controller.js'
import { WebAgentService } from './web-agent/web-agent.service.js'

function environmentFiles(): string[] {
  const appEnv = process.env.APP_ENV?.trim() || 'development'
  const root = resolve(process.cwd(), '../..')
  const local = process.cwd()
  return [
    resolve(root, `.env.${appEnv}.local`),
    resolve(root, `.env.${appEnv}`),
    resolve(root, '.env.local'),
    resolve(root, '.env'),
    resolve(local, `.env.${appEnv}.local`),
    resolve(local, `.env.${appEnv}`),
    resolve(local, '.env.local'),
    resolve(local, '.env')
  ]
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: environmentFiles()
    })
  ],
  controllers: [AgentController, HealthController, WebAgentController],
  providers: [AgentService, WebAgentService]
})
export class AppModule {}
