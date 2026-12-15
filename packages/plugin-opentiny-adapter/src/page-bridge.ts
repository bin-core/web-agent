import type { LocalToolDefinition, LocalToolResult } from '@web-agent/plugin-contracts'
import { initializeBuiltinWebMCP, WebMcpClient } from '@opentiny/next-sdk/core'
import { registerPageAgentTool } from '@opentiny/next-sdk/dist/runtime.es.js'

export type OpenTinyPageBridgeOptions = {
  endpoint: string
  token?: string
  genericPageTool?: boolean
}

export class OpenTinyPageBridge {
  private readonly client = new WebMcpClient()
  private readonly registrations = new Map<string, AbortController>()
  private definitions: LocalToolDefinition[] = []
  private connected = false
  private genericToolController: AbortController | undefined

  constructor(private readonly options: OpenTinyPageBridgeOptions) {}

  async connect(): Promise<string> {
    if (typeof document === 'undefined') {
      throw new Error('OpenTiny WebMCP 只能在浏览器中运行')
    }

    initializeBuiltinWebMCP()
    if (this.options.genericPageTool !== false) {
      registerPageAgentTool({
        enableExecuteJavascript: false
      })
      this.genericToolController = (
        window as Window & { __pageAgentToolAbortController?: AbortController }
      ).__pageAgentToolAbortController
    }
    this.registerTools()

    const result = await this.client.connect({
      agent: true,
      builtin: true,
      url: this.options.endpoint,
      ...(this.options.token ? { token: this.options.token } : {})
    })
    this.connected = true
    return result.sessionId
  }

  updateLocalTools(tools: LocalToolDefinition[]): void {
    this.definitions = tools
    if (this.connected) this.registerTools()
  }

  async close(): Promise<void> {
    this.connected = false
    this.genericToolController?.abort()
    this.genericToolController = undefined
    for (const controller of this.registrations.values()) controller.abort()
    this.registrations.clear()
    await this.client.close()
  }

  private registerTools(): void {
    const context = (document as any).modelContext
    if (!context) throw new Error('OpenTiny WebMCP 初始化失败')

    for (const controller of this.registrations.values()) controller.abort()
    this.registrations.clear()

    for (const tool of this.definitions) {
      const controller = new AbortController()
      context.registerTool(
        {
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          execute: async (input: unknown) => {
            const result = await executeWithTimeout(tool, input, controller.signal)
            return toMcpResult(result)
          }
        },
        { signal: controller.signal }
      )
      this.registrations.set(tool.name, controller)
    }
  }
}

function toMcpResult(result: LocalToolResult) {
  if (!result.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: result.error ?? '本地工具执行失败' }]
    }
  }
  return {
    content: [
      {
        type: 'text',
        text:
          typeof result.content === 'string'
            ? result.content
            : JSON.stringify(result.content ?? null)
      }
    ]
  }
}

async function executeWithTimeout(
  tool: LocalToolDefinition,
  input: unknown,
  signal: AbortSignal
): Promise<LocalToolResult> {
  const timeout = tool.timeoutMs ?? 30_000
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    return await Promise.race([
      tool.execute(input as any, signal),
      new Promise<LocalToolResult>((resolve) => {
        timer = setTimeout(
          () => resolve({ ok: false, error: `本地工具执行超时：${tool.name}` }),
          timeout
        )
      })
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}
