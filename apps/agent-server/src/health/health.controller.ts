import { Controller, Get, Inject } from '@nestjs/common'
import process from 'node:process'
import { AgentService } from '../agent/agent.service.js'

const SERVICE_NAME = '@web-agent/agent-server'
const SERVICE_VERSION = '0.1.0'

@Controller()
export class HealthController {
  constructor(@Inject(AgentService) private readonly agentService: AgentService) {}

  @Get('health')
  health() {
    return {
      success: true,
      data: {
        name: SERVICE_NAME,
        version: SERVICE_VERSION,
        status: 'running',
        uptime: process.uptime(),
        environment: process.env.NODE_ENV ?? 'development',
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        timestamp: new Date().toISOString(),
        endpoints: {
          health: '/health',
          sessions: '/api/v1/webmcp/list',
          remoters: '/api/v1/webmcp/remoter',
          tools: '/api/v1/webmcp/tools',
          sse: '/api/v1/webmcp/sse',
          messages: '/api/v1/webmcp/messages',
          mcp: '/api/v1/webmcp/mcp',
          metrics: '/health/metrics'
        }
      }
    }
  }

  @Get('health/detailed')
  detailed() {
    const memory = process.memoryUsage()
    const cpu = process.cpuUsage()
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: SERVICE_VERSION,
      environment: process.env.NODE_ENV ?? null,
      memory,
      cpu
    }
  }

  @Get('health/metrics')
  metrics() {
    const memoryUsage = process.memoryUsage()
    const cpuUsage = process.cpuUsage()
    const timestamp = new Date().toISOString()
    return {
      success: true,
      data: {
        performance: {},
        monitoring: {},
        system: {
          process: {
            pid: process.pid,
            uptime: process.uptime(),
            memoryUsage,
            cpuUsage,
            version: process.version,
            platform: process.platform,
            arch: process.arch
          },
          node: {
            versions: process.versions
          },
          timestamp
        },
        collectTime: timestamp
      }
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
