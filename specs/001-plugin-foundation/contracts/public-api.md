# Public Plugin API Contract

## Global Initialization

```ts
const plugin = WebAgentPlugin.init(config)
```

`init` returns the only active instance. A second call while mounted returns the
same instance and emits a diagnostic warning.

## Instance Methods

```ts
interface WebAgentPluginInstance {
  readonly version: string
  open(): void
  close(): void
  sendMessage(text: string): Promise<void>
  cancel(): Promise<void>
  registerUiAdapter(adapter: UiAdapter): () => void
  registerLocalTool(tool: LocalToolDefinition): () => void
  updateAuth(auth: AuthConfig): void
  on(type: PluginEventType, listener: PluginEventListener): () => void
  destroy(): Promise<void>
}
```

## Guarantees

- Only one widget and Agent session are active per page.
- `destroy` releases DOM, React root, event listeners, timers, and transport.
- UI adapter and local tool registration return idempotent cleanup functions.
- Credentials remain in memory and are never returned from events or getters.
- A rejected UI patch leaves host state unchanged.
