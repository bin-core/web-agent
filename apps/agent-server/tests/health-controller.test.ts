import { describe, expect, it, vi } from 'vitest'
import type { AgentService } from '../src/agent/agent.service.js'
import { HealthController } from '../src/health/health.controller.js'

describe('HealthController official WebAgent health endpoints', () => {
  const controller = new HealthController({
    getConfig: vi.fn()
  } as unknown as AgentService)

  it('returns the official health envelope and endpoint list', () => {
    const result = controller.health()

    expect(result.success).toBe(true)
    expect(result.data).toEqual(
      expect.objectContaining({
        name: '@web-agent/agent-server',
        status: 'running',
        endpoints: expect.objectContaining({
          health: '/health',
          sessions: '/api/v1/webmcp/list',
          mcp: '/api/v1/webmcp/mcp',
          metrics: '/health/metrics'
        })
      })
    )
  })

  it('returns detailed runtime information', () => {
    const result = controller.detailed()

    expect(result).toEqual(
      expect.objectContaining({
        status: 'healthy',
        uptime: expect.any(Number),
        memory: expect.objectContaining({
          rss: expect.any(Number),
          heapTotal: expect.any(Number)
        }),
        cpu: expect.objectContaining({
          user: expect.any(Number),
          system: expect.any(Number)
        })
      })
    )
  })

  it('returns process metrics in the official metrics envelope', () => {
    const result = controller.metrics()

    expect(result.success).toBe(true)
    expect(result.data.system.process).toEqual(
      expect.objectContaining({
        pid: process.pid,
        platform: process.platform,
        arch: process.arch
      })
    )
  })
})
