import type { PluginEvent, PluginEventType } from '@web-agent/plugin-contracts'

const sensitiveKeyPattern = /api[-_]?key|authorization|credential|password|secret|token/i

export class EventBus {
  private readonly listeners = new Map<
    PluginEventType | '*',
    Set<(event: PluginEvent) => void>
  >()

  on(type: PluginEventType | '*', listener: (event: PluginEvent) => void): () => void {
    const bucket = this.listeners.get(type) ?? new Set()
    bucket.add(listener)
    this.listeners.set(type, bucket)
    return () => {
      bucket.delete(listener)
      if (bucket.size === 0) this.listeners.delete(type)
    }
  }

  emit(event: PluginEvent): void {
    const safeEvent = redactSecrets(event) as PluginEvent
    for (const listener of this.listeners.get(safeEvent.type) ?? []) {
      listener(safeEvent)
    }
    for (const listener of this.listeners.get('*') ?? []) {
      listener(safeEvent)
    }
  }

  clear(): void {
    this.listeners.clear()
  }
}

export function redactSecrets(value: unknown, key = ''): unknown {
  if (sensitiveKeyPattern.test(key)) {
    return '[REDACTED]'
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item))
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([entryKey, entryValue]) => [
        entryKey,
        redactSecrets(entryValue, entryKey)
      ])
    )
  }
  return value
}
