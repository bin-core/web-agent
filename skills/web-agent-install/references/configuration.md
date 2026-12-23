# Configuration and API

## UMD global

Loading `assets/web-agent-plugin.umd.js` exposes:

```js
window.WebAgentPlugin.init(config)
window.WebAgentPlugin.getActiveInstance()
```

`init()` returns the singleton `WebAgentPluginInstance` for the document.

## Configuration

```js
const plugin = WebAgentPlugin.init({
  tenantId: 'tenant-id',
  appId: 'application-id',
  locale: 'zh-CN',
  title: '内容智能助手',
  pageToolsMode: 'generic',
  auth: {
    tokenProvider: () => getShortLivedPluginToken()
  }
})
```

Required:

- `tenantId`
- `appId`
- `auth`

Optional:

- `pageToolsMode`: `generic`, `adapter`, or `hybrid`; API default is `hybrid`
- `locale`: defaults to `zh-CN`
- `title`: floating panel title
- `manifestEndpoint`: tenant capability manifest
- `mountElement`: host element; defaults to `document.body`
- `agentEndpoint`: defaults to the UMD build value from
  `VITE_PLUGIN_WEB_AGENT_ENDPOINT`
- `cloudAgent.bffBaseUrl`: defaults to the UMD build value from
  `VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL`
- `cloudAgent.webAgentToken`: short-lived WebAgent token when required
- `limits`: message, tool, and patch limits

The two endpoint values must be absolute URLs reachable from the third-party
browser. Do not use relative URLs that resolve to the third-party page origin.
Build the UMD with:

```env
VITE_PLUGIN_WEB_AGENT_ENDPOINT=https://web-agent.example.com/api/v1/webmcp/mcp
VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL=https://web-agent.example.com/api/v1/agent
CORS_ORIGINS=*
```

Pass runtime overrides in `WebAgentPlugin.init()` only when a particular host
page needs different service addresses.

## Authentication

Production browser configuration should use a host endpoint that returns a
short-lived plugin credential:

```js
auth: {
  tokenProvider: async () => {
    const response = await fetch('/api/plugin-token', {
      credentials: 'include'
    })
    if (!response.ok) throw new Error('Plugin token request failed')
    return (await response.json()).token
  }
}
```

Do not put the Cloud Agent MCP bearer token in HTML or JavaScript. Use
`auth: { mode: 'none' }` only when the BFF intentionally has no API key.

## Page modes

### generic

- Exposes `page-agent-tool`
- No UI adapter registration
- Agent uses `browserState`, `searchTree`, `fill`, `select`, `click`, `scroll`,
  and `hover`
- `executeJavascript` stays disabled

### adapter

- Exposes `ui.list_targets` and `ui.apply_patch`
- Requires at least one registered UI adapter
- Best when page state must be changed through framework-owned setters

### hybrid

- Exposes page-agent and adapter tools
- Register adapters only for fields that require deterministic writes

## UI adapter

```js
const unregister = plugin.registerUiAdapter({
  id: 'article-editor',

  async listTargets() {
    return [
      {
        id: 'article.title',
        label: '文章标题',
        description: '当前文章标题',
        kinds: ['text'],
        writable: true
      }
    ]
  },

  async apply(patch) {
    if (patch.operation !== 'replace' && patch.operation !== 'append') {
      return { success: false, message: 'Unsupported operation' }
    }
    if (typeof patch.value !== 'string') {
      return { success: false, message: 'Expected string content' }
    }

    updateArticleState(patch.targetId, patch.operation, patch.value)
    return { success: true }
  }
})
```

`listTargets()` must return only targets that currently exist and are writable.
Unregister an adapter when its route, editor, or modal unmounts.

`apply()` must update the application's source of truth. Changing only an input
node is insufficient for React, Vue, Angular, or other controlled components.

## Local page tools

`registerLocalTool()` exposes host-specific actions separately from UI writes:

```js
const unregister = plugin.registerLocalTool({
  name: 'article.save_draft',
  description: '保存当前文章草稿',
  policy: 'write',
  inputSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false
  },
  async execute() {
    await saveDraft()
    return { ok: true, content: { saved: true } }
  }
})
```

Tools return `{ ok: true, content }` or `{ ok: false, error }`. Never return
tokens, cookies, credentials, or complete request headers.

## Lifecycle and events

```js
await plugin.ready
plugin.open()

plugin.on('ui-patch', (event) => {
  console.log('UI patch result', event.data)
})

plugin.on('error', (event) => {
  console.error('Web Agent error', event.data.message)
})

await plugin.destroy()
```

Useful instance methods:

- `open()`, `close()`
- `sendMessage(text)`, `cancel()`
- `registerUiAdapter(adapter)`
- `registerLocalTool(tool)`
- `on(type, listener)`
- `destroy()`
