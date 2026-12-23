# Framework Integration

The distributable has no host framework peer dependency. React is bundled inside
the floating widget.

The Adapter examples on this page work with the default `hybrid` mode or an
explicit `pageToolsMode: 'adapter'`. The `generic` mode does not register UI
Adapters. All modes register the editor-independent `rich_text.*` tools.

Adapters can implement optional `resolveElement(targetId)` to return the DOM
node that represents a semantic target. The plugin then shows cursor movement
and target highlighting during `ui.apply_patch`, regardless of business domain.

## Plain JavaScript

```html
<script src="https://cdn.example.com/web-agent-plugin.umd.js"></script>
<script>
  const plugin = WebAgentPlugin.init(windowConfig)
</script>
```

## Vue

```ts
import { onMounted, onUnmounted } from 'vue'

let plugin

onMounted(() => {
  plugin = WebAgentPlugin.init(windowConfig)
  plugin.registerUiAdapter(articleAdapter)
})

onUnmounted(() => {
  void plugin?.destroy()
})
```

Vue must not import or manage the plugin's React UI.

## React Host

```tsx
useEffect(() => {
  const plugin = WebAgentPlugin.init(windowConfig)
  const unregister = plugin.registerUiAdapter(articleAdapter)
  return () => {
    unregister()
    void plugin.destroy()
  }
}, [])
```

The host React version is independent of the bundled plugin React version.

## Angular

Mount in a root service or application shell after the main component appears.
Destroy from the shell teardown path.

```ts
private plugin = WebAgentPlugin.init(windowConfig)

registerEditor(adapter: UiAdapter) {
  return this.plugin.registerUiAdapter(adapter)
}

ngOnDestroy() {
  void this.plugin.destroy()
}
```

## Multiple Applications

On a single page, use one plugin instance and dynamically register or unregister
adapters as routes and editors change. Do not create a second widget for each
micro-frontend.

## Shadow DOM and CSP

Plugin CSS is inserted into its Shadow Root and does not alter host CSS. A host
with a strict CSP must allow the plugin's script origin and inline style insertion
or provide a future nonce-aware build option.
