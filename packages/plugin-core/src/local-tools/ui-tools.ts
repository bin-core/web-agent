import type {
  JsonValue,
  LocalToolDefinition,
  LocalToolResult
} from '@web-agent/plugin-contracts'
import { utf8ByteLength, uiPatchSchema } from '@web-agent/plugin-contracts'
import type { HostBridge } from '@web-agent/plugin-host-bridge'

export function createUiTools(options: {
  hostBridge: HostBridge
  maxPatchBytes: number
}): LocalToolDefinition[] {
  return [
    {
      name: 'ui.list_targets',
      description:
        'List writable host UI targets. Use the returned adapterId and targetId with ui.apply_patch.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      policy: 'read',
      execute: async (): Promise<LocalToolResult> => ({
        ok: true,
        content: (await options.hostBridge.listTargets()) as unknown as JsonValue
      })
    },
    {
      name: 'ui.apply_patch',
      description:
        'Apply a semantic value to one registered host UI target. Never use a CSS selector. For rich text marks such as bold or color, prefer the editor-independent rich_text.format tool.',
      inputSchema: {
        type: 'object',
        properties: {
          adapterId: { type: 'string' },
          targetId: { type: 'string' },
          operation: {
            type: 'string',
            enum: ['replace', 'append', 'insert', 'patch'],
            description:
              'Use replace/append for whole content or patch for semantic edits.'
          },
          value: {
            description: 'Structured semantic value interpreted by the target adapter.'
          }
        },
        required: ['adapterId', 'targetId', 'operation', 'value'],
        additionalProperties: false
      },
      policy: 'write',
      execute: async (input): Promise<LocalToolResult> => {
        const parsed = uiPatchSchema.safeParse(input)
        if (!parsed.success) {
          return { ok: false, error: '页面写入参数格式不正确' }
        }
        if (utf8ByteLength(parsed.data.value) > options.maxPatchBytes) {
          return { ok: false, error: '页面写入内容超过大小限制' }
        }

        const outcome = await options.hostBridge.applyPatch(parsed.data)
        return outcome.ok
          ? { ok: true, content: outcome.result as unknown as JsonValue }
          : { ok: false, error: outcome.error }
      }
    }
  ]
}
