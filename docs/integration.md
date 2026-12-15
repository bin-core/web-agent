# Integration Guide

This is the short overview. For a complete third-party guide with UMD usage,
framework examples, Cloud Agent configuration, and troubleshooting, see
[第三方页面接入指南](third-party-integration.md).

## 1. Initialize

```ts
const plugin = WebAgentPlugin.init({
  tenantId: 'tenant-a',
  appId: 'your-application',
  pageToolsMode: 'adapter',
  agentEndpoint: 'https://web-agent.example.com/api/v1/webmcp/mcp',
  locale: 'zh-CN',
  auth: {
    tokenProvider: () => yourPluginBffToken()
  },
  cloudAgent: {
    bffBaseUrl: 'https://your-app.example.com/api/v1/agent',
    webAgentToken: 'short-lived-web-agent-token'
  }
})
```

`auth` authenticates browser requests to the self-developed Cloud Agent BFF.
`cloudAgent.webAgentToken` authenticates the WebAgent page connection. Model
credentials and the Cloud Agent bearer token remain on the BFF.

## 2. Register UI Adapters

```ts
plugin.registerUiAdapter({
  id: 'article-editor',
  async listTargets() {
    return [
      {
        id: 'article.title',
        label: 'Article title',
        description: 'Current article title',
        kinds: ['text'],
        writable: true
      },
      {
        id: 'article.body',
        label: 'Article body',
        description: 'Current rich-text article body',
        kinds: ['richText', 'text'],
        writable: true
      }
    ]
  },
  async apply(patch) {
    if (patch.targetId === 'article.title') {
      store.setTitle(String(patch.value))
    } else if (patch.targetId === 'article.body') {
      store.setBody(patch.value as RichTextValue)
    } else {
      return { success: false, message: 'Unknown target' }
    }
    return { success: true }
  }
})
```

Register targets that exist only while their editor is active. Remove the
adapter when the editor unmounts.

## 3. Register Local Tools

Built-in local tools are available automatically:

- `ui.list_targets`
- `ui.apply_patch`

Add product-specific tools with `registerLocalTool`. Keep tools narrow and
declare write tools accurately.

## 4. Events

```ts
plugin.on('ui-patch', (event) => {
  console.info('Agent write', event.data)
})

plugin.on('error', (event) => {
  reportError(event.data)
})
```

Events are redacted but should still be treated as diagnostic data.

## 5. Lifecycle

```ts
window.addEventListener('pagehide', () => {
  void plugin.destroy()
})
```

`destroy` releases the React root, Shadow DOM element, transport, listeners,
adapter registration, and local tools.
