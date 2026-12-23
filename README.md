# Web Agent Plugin Foundation

Framework-neutral Web Agent plugin using the self-developed Cloud Agent for
remote reasoning,
OpenTiny WebMCP for page tools, WebAgent for MCP routing, and a self-developed
React conversation surface and UI adapter system.

> Status: foundation/milestone build. The browser calls a self-developed Cloud
> Agent BFF. The Cloud Agent bearer token never enters the browser bundle.

## What Is Included

- Shadow DOM isolated floating conversation widget.
- OpenTiny `initializeBuiltinWebMCP()` and `WebMcpClient` integration.
- Self-developed Cloud Agent reasoning through a server-side NestJS BFF.
- Self-hosted WebAgent MCP routing inside the same NestJS BFF.
- Qoder-style Session snapshot updates that write the current OpenTiny page
  `sessionId` into the Session's WebAgent MCP configuration.
- Single-instance plugin lifecycle with deterministic teardown.
- Host-registered credentials using an API key or token provider.
- Host UI adapters with semantic target discovery.
- Optional adapter target resolution (`resolveElement`) with cursor, target
  highlight, and click feedback for adapter writes.
- Editor-independent rich-text tools using browser Selection/Range:
  `rich_text.list_editors`, `rich_text.select_text`, and `rich_text.format`.
- Local tools `ui.list_targets` and `ui.apply_patch`.
- Schema validation and payload size limits before UI writes.
- Tenant-scoped capability manifests, skill loading, cache fallback, and remote
  MCP policy resolution.
- Bundled React UMD and ESM outputs.
- Plain JavaScript host playground.

## Install and Validate

```bash
pnpm install
pnpm check
pnpm dev
```

`pnpm dev` starts both the Playground and the NestJS Cloud Agent BFF in parallel.

To call the real OpenTiny integration, configure the variables documented in
[real API setup](docs/real-api-setup.md). Without them, the Playground does not
initialize a fake Agent unless `VITE_USE_FIXTURE=true` is explicit.

Frontend and NestJS BFF environment variables are consolidated in the root
`.env`.

The playground opens at the URL printed by Vite. Try:

```text
把标题设置为西湖冬景
把正文设置为一篇安静的西湖漫游指南
```

## Environment Modes

The repository supports three environments:

- Development: `.env`
- Test: `.env.test`
- Production: `.env.production`

Copy the matching example before running:

```bash
cp .env.test.example .env.test
cp .env.production.example .env.production
```

The server loads `.env.<APP_ENV>` first and then falls back to `.env`.
Vite and the plugin build load `.env.<mode>` through the `development`,
`test`, and `production` modes.

Commands:

```bash
pnpm dev
pnpm dev:test
pnpm dev:production

pnpm build:plugin-skill:development
pnpm build:plugin-skill:test
pnpm build:plugin-skill:production
```

Environment-specific skill packages are written to:

```text
artifacts/development/web-agent-skills.zip
artifacts/test/web-agent-skills.zip
artifacts/production/web-agent-skills.zip
```

## UMD Usage

```html
<script src="/web-agent-plugin.umd.js"></script>
<script>
  const plugin = WebAgentPlugin.init({
    tenantId: 'tenant-a',
    appId: 'article-editor',
    pageToolsMode: 'adapter',
    auth: {
      tokenProvider: () => yourPluginBffToken()
    }
  })

  plugin.registerUiAdapter({
    id: 'article-editor',
    async listTargets() {
      return [
        {
          id: 'article.title',
          label: 'Article title',
          description: 'The current article title',
          kinds: ['text'],
          writable: true
        }
      ]
    },
    resolveElement(targetId) {
      return document.querySelector(`[data-web-agent-target="${CSS.escape(targetId)}"]`)
    },
    async apply(patch) {
      document.querySelector('#article-title').value = String(patch.value)
      return { success: true }
    }
  })
</script>
```

For third-party embedding, configure the UMD build with absolute service URLs:

```dotenv
VITE_PLUGIN_WEB_AGENT_ENDPOINT=https://web-agent.example.com/api/v1/webmcp/mcp
VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL=https://web-agent.example.com/api/v1/agent
CORS_ORIGINS=*
```

The build injects these addresses as defaults. Runtime
`agentEndpoint`/`cloudAgent.bffBaseUrl` values can override them per host page.

The host adapter may use selectors internally. The Agent receives only
`adapterId` and target metadata and cannot inject selectors or executable code.

## Third-Party Integration Skills

The third-party integration pack contains two skills:

- `web-agent-install`: install and verify the plugin in a target project
- `web-agent-doc`: read the bundled integration, framework, security, backend,
  compatibility, and troubleshooting documentation

The source and complete usage guide are under [skills](skills). Read
[skills/README.md](skills/README.md) for installation, invocation examples,
page modes, security requirements, updates, and removal.

Rebuild the UMD asset and distribution ZIP with:

```bash
pnpm build:plugin-skill
```

This updates:

- `skills/web-agent-install/assets/web-agent-plugin.umd.js`
- `skills/web-agent-install/assets/manifest.json`
- `skills/web-agent-doc/references/*.md`
- `artifacts/web-agent-skills.zip`

## Packages

- `@web-agent/plugin-contracts`: Versioned schemas and public types.
- `@web-agent/plugin-host-bridge`: Adapter registry and validated patch engine.
- `@web-agent/plugin-core`: Agent transport port, local tools, runtime state.
- `@web-agent/plugin-opentiny-adapter`: OpenTiny WebMCP and WebAgent bridge.
- `@web-agent/plugin-cloud-agent-adapter`: Cloud Agent BFF chat and SSE adapter.
- `@web-agent/plugin-remote-runtime`: Tenant manifests, skills, cache policy.
- `@web-agent/plugin-ui-react`: Floating React UI.
- `@web-agent/plugin`: Composition, public API, UMD/ESM build.

The BFF exposes the owned WebAgent at `/api/v1/webmcp`; no hosted third-party
WebAgent endpoint is used.

See [architecture](docs/architecture.md), [security](docs/security.md), and
[integration](docs/integration.md).

For a complete guide aimed at integrating the UMD bundle into a third-party
page, see [第三方页面接入指南](docs/third-party-integration.md).

For the production multi-user MCP binding design, see
[多用户 WebAgent MCP 绑定设计](docs/multi-user-mcp-design.md).

For the implemented OpenTiny WebAgent API behavior, see
[WebAgent API 兼容说明](docs/web-agent-api-compatibility.md).
