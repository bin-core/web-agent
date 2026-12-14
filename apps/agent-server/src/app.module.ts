import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { resolve } from 'node:path'
import { AgentController } from './agent/agent.controller.js'
import { AgentService } from './agent/agent.service.js'
import { HealthController } from './health/health.controller.js'
import { WebAgentController } from './web-agent/web-agent.controller.js'
import { WebAgentService } from './web-agent/web-agent.service.js'

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [resolve(process.cwd(), '../../.env'), resolve(process.cwd(), '.env')]
    })
  ],
  controllers: [AgentController, HealthController, WebAgentController],
  providers: [AgentService, WebAgentService]
})
export class AppModule {}
