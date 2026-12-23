import { describe, expect, it } from 'vitest'
import { buildSessionAgentUpdate } from '../src/agent/session-mcp.js'

describe('buildSessionAgentUpdate', () => {
  it('adds a concrete WebAgent MCP server and toolset to an empty Agent snapshot', () => {
    const update = buildSessionAgentUpdate(
      { id: 'agent-1', version: 1, tools: [], mcp_servers: [] },
      'page-1',
      'http://127.0.0.1:8245/api/v1/webmcp/mcp?mode=hybrid'
    )

    expect(update.mcp_servers).toEqual([
      {
        name: 'web_agent',
        type: 'http',
        url: 'http://127.0.0.1:8245/api/v1/webmcp/mcp?mode=hybrid&sessionId=page-1',
        enabled: true
      }
    ])
    expect(update.tools).toEqual([
      {
        type: 'mcp_toolset',
        mcp_server_name: 'web_agent',
        configs: [
          {
            name: 'page-agent-tool',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'ui.list_targets',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'ui.apply_patch',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.list_editors',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.select_text',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.format',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          }
        ]
      }
    ])
  })

  it('rejects a Session update that would exceed the MCP Server limit', () => {
    const servers = Array.from({ length: 20 }, (_, index) => ({
      name: `server-${index}`,
      type: 'http',
      url: `https://mcp-${index}.example.com/mcp`
    }))

    expect(() =>
      buildSessionAgentUpdate(
        { id: 'agent-1', version: 1, tools: [], mcp_servers: servers },
        'page-1',
        'http://127.0.0.1:8245/api/v1/webmcp/mcp'
      )
    ).toThrow('MCP Server 数量超过上限 20')
  })

  it('exposes the generic page tool and editor-independent rich text tools in generic mode', () => {
    const update = buildSessionAgentUpdate(
      { id: 'agent-1', version: 1, tools: [], mcp_servers: [] },
      'page-1',
      'http://127.0.0.1:8245/api/v1/webmcp/mcp',
      'generic'
    )

    expect(update.tools).toEqual([
      {
        type: 'mcp_toolset',
        mcp_server_name: 'web_agent',
        configs: [
          {
            name: 'page-agent-tool',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.list_editors',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.select_text',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          },
          {
            name: 'rich_text.format',
            enabled: true,
            permission_policy: { type: 'always_allow' }
          }
        ]
      }
    ])
  })
})
