import { Controller, Get, Inject } from '@nestjs/common'
import { AgentService } from '../agent/agent.service.js'

@Controller()
export class HealthController {
  constructor(@Inject(AgentService) private readonly agentService: AgentService) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'web-agent-server',
      configured: this.agentService.isConfigured(),
      timestamp: new Date().toISOString()
    }
  }

  @Get('api/v1/plugin/manifests/current')
  manifest() {
    const config = this.agentService.getConfig()
    const now = new Date()
    const expiresAt = new Date(now)
    expiresAt.setFullYear(expiresAt.getFullYear() + 1)

    return {
      schemaVersion: '1',
      version: config.manifest.version,
      tenantId: config.manifest.tenantId,
      appId: config.manifest.appId,
      issuedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      agent: {
        endpoint: config.webAgent.url,
        transport: 'streamableHttp'
      },
      skills: [],
      mcpServers: config.remoteMcpServers.map((server) => ({
        id: server.id,
        transport: server.type,
        endpoint: server.url,
        enabled: true,
        toolAllowlist: server.toolAllowlist ?? [],
        authHeaderName: 'Authorization'
      }))
    }
  }
}
