import type {
  JsonValue,
  LocalToolDefinition,
  LocalToolResult
} from '@web-agent/plugin-contracts'

export class LocalToolRegistry {
  private readonly tools = new Map<string, LocalToolDefinition>()

  register(tool: LocalToolDefinition): () => void {
    const name = tool.name.trim()
    if (!name) throw new Error('必须提供本地工具名称')
    if (this.tools.has(name)) {
      throw new Error(`本地工具已注册：${name}`)
    }

    const normalized = { ...tool, name }
    this.tools.set(name, normalized)
    return () => {
      if (this.tools.get(name) === normalized) {
        this.tools.delete(name)
      }
    }
  }

  list(): LocalToolDefinition[] {
    return [...this.tools.values()]
  }

  async execute(
    name: string,
    input: JsonValue,
    defaultTimeoutMs: number
  ): Promise<LocalToolResult> {
    const tool = this.tools.get(name)
    if (!tool) {
      return { ok: false, error: `未知的本地工具：${name}` }
    }

    const timeoutMs = tool.timeoutMs ?? defaultTimeoutMs
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined

    try {
      return await Promise.race([
        tool.execute(input, controller.signal),
        new Promise<LocalToolResult>((resolve) => {
          timer = setTimeout(() => {
            controller.abort()
            resolve({ ok: false, error: `本地工具执行超时：${name}` })
          }, timeoutMs)
        })
      ])
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : '本地工具执行失败'
      }
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  clear(): void {
    this.tools.clear()
  }
}
