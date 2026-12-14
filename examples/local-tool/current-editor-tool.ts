import type { LocalToolDefinition } from '@web-agent/plugin-contracts'

export function createSelectionTool(getSelection: () => string): LocalToolDefinition {
  return {
    name: 'editor.get_selection',
    description: 'Read the current selected text from the host editor.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    policy: 'read',
    execute: async () => ({ ok: true, content: getSelection() })
  }
}
