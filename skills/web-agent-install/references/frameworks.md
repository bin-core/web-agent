# Framework patterns

## Static HTML

`generic` mode:

```html
<script src="/web-agent-plugin.umd.js"></script>
<script>
  const plugin = WebAgentPlugin.init({
    tenantId: 'tenant-a',
    appId: 'marketing-site',
    locale: 'zh-CN',
    pageToolsMode: 'generic',
    agentEndpoint: 'https://web-agent.example.com/api/v1/webmcp/mcp',
    auth: {
      tokenProvider: () => getPluginToken()
    },
    cloudAgent: {
      bffBaseUrl: 'https://app.example.com/api/v1/agent'
    }
  })

  plugin.ready.then(() => plugin.open())

  window.addEventListener('pagehide', () => {
    void plugin.destroy()
  })
</script>
```

With `adapter` or `hybrid`, register the adapter before or after `ready`:

```js
const unregister = plugin.registerUiAdapter(articleAdapter)
```

## React

Keep the plugin outside page-specific component state. Initialize it once in
the application shell or a shared hook:

```tsx
import { useEffect } from 'react'

export function WebAgentBridge() {
  useEffect(() => {
    const WebAgentPlugin = window.WebAgentPlugin
    if (!WebAgentPlugin) {
      throw new Error('Load web-agent-plugin.umd.js before starting the app')
    }

    const plugin = WebAgentPlugin.init({
      tenantId: 'tenant-a',
      appId: 'article-editor',
      locale: 'zh-CN',
      pageToolsMode: 'generic',
      agentEndpoint: '/api/v1/webmcp/mcp',
      auth: {
        tokenProvider: () => fetchPluginToken()
      },
      cloudAgent: {
        bffBaseUrl: '/api/v1/agent'
      }
    })

    void plugin.ready.catch((error) => {
      console.error('Web Agent initialization failed', error)
    })

    return () => {
      void plugin.destroy()
    }
  }, [])

  return null
}
```

For adapter mode, register the adapter in the component that owns the form and
update React state inside `apply(patch)`. Unregister the adapter in the effect
cleanup. Do not call `destroy()` when only a route-local component unmounts.

## Vue

Use a composable or application-level plugin module:

```js
import { onMounted, onUnmounted } from 'vue'

export function useWebAgent() {
  let plugin

  onMounted(async () => {
    plugin = window.WebAgentPlugin.init({
      tenantId: 'tenant-a',
      appId: 'article-editor',
      locale: 'zh-CN',
      pageToolsMode: 'generic',
      agentEndpoint: '/api/v1/webmcp/mcp',
      auth: {
        tokenProvider: () => fetchPluginToken()
      },
      cloudAgent: {
        bffBaseUrl: '/api/v1/agent'
      }
    })
    await plugin.ready
    plugin.open()
  })

  onUnmounted(() => {
    void plugin?.destroy()
  })
}
```

In adapter mode, update the Vue reactive state inside `apply(patch)` and
unregister the adapter when the editor component unmounts.

## Micro-frontends and multiple adapters

Initialize the plugin once in the host shell. Sub-apps receive the shared
instance and register or unregister only their own UI adapters and local tools.

Adapter IDs and target IDs must be unique while registered. Remove a route's
adapter before navigating away so the Agent never writes into stale or hidden
page elements.
