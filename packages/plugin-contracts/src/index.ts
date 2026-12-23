import { z } from 'zod'

export const DEFAULT_WEB_AGENT_ENDPOINT = '/api/v1/webmcp/mcp'
export const DEFAULT_CLOUD_AGENT_BFF_BASE_URL = '/api/v1/agent'

const textIdentifierSchema = z.string().trim().min(1).max(128)

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number)
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false
  }
  const [first, second] = parts
  return (
    first === 10 ||
    first === 127 ||
    (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  )
}

function isAllowedEndpoint(value: string): boolean {
  if (value.startsWith('/')) return true
  try {
    const url = new URL(value)
    if (url.protocol === 'https:') return true
    if (url.protocol !== 'http:') return false
    return (
      url.hostname === 'localhost' ||
      url.hostname === '[::1]' ||
      isPrivateIpv4(url.hostname)
    )
  } catch {
    return false
  }
}

const endpointSchema = z
  .string()
  .min(1)
  .refine(
    isAllowedEndpoint,
    'Endpoint must use HTTPS or a local/private-network HTTP origin'
  )

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema)
  ])
)

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export const pluginLimitsSchema = z.object({
  toolTimeoutMs: z.number().int().min(1_000).max(300_000).default(30_000),
  maxPatchBytes: z.number().int().min(1_024).max(1_048_576).default(262_144),
  maxMessageChars: z.number().int().min(1_000).max(200_000).default(20_000)
})

export type PluginLimits = z.infer<typeof pluginLimitsSchema>

export const authConfigSchema = z
  .object({
    mode: z.literal('none').optional(),
    apiKey: z.string().min(1).optional(),
    tokenProvider: z.function().optional()
  })
  .refine(
    (value) =>
      value.mode === 'none' || Boolean(value.apiKey) !== Boolean(value.tokenProvider),
    { message: 'Use auth mode none or exactly one credential source' }
  )
  .refine((value) => value.mode !== 'none' || (!value.apiKey && !value.tokenProvider), {
    message: 'auth mode none cannot include credentials'
  })

export type AuthConfig = {
  mode?: 'none'
  apiKey?: string
  tokenProvider?: () => string | Promise<string>
}

export const pageToolsModeSchema = z.enum(['generic', 'adapter', 'hybrid'])

export type PageToolsMode = z.infer<typeof pageToolsModeSchema>

export const pluginConfigSchema = z.object({
  tenantId: textIdentifierSchema,
  appId: textIdentifierSchema,
  locale: z.string().min(2).max(35).default('zh-CN'),
  agentEndpoint: endpointSchema.default(DEFAULT_WEB_AGENT_ENDPOINT),
  manifestEndpoint: endpointSchema.optional(),
  pageToolsMode: pageToolsModeSchema.default('hybrid'),
  limits: pluginLimitsSchema.default({
    toolTimeoutMs: 30_000,
    maxPatchBytes: 262_144,
    maxMessageChars: 20_000
  }),
  theme: z.record(z.string(), z.string()).optional()
})

export type PluginConfig = z.infer<typeof pluginConfigSchema> & {
  auth: AuthConfig
}

export const skillDescriptorSchema = z.object({
  id: textIdentifierSchema,
  version: z.string().min(1),
  entryUrl: endpointSchema,
  referenceUrls: z.array(endpointSchema).default([]),
  enabled: z.boolean().default(true),
  checksum: z
    .string()
    .regex(/^[a-fA-F0-9]{64}$/)
    .optional()
})

export type SkillDescriptor = z.infer<typeof skillDescriptorSchema>

export const remoteMcpServerSchema = z.object({
  id: textIdentifierSchema,
  transport: z.enum(['sse', 'streamableHttp']),
  endpoint: endpointSchema,
  enabled: z.boolean().default(true),
  toolAllowlist: z.array(z.string().min(1)).default([]),
  authHeaderName: z.string().min(1).default('Authorization')
})

export type RemoteMcpServer = z.infer<typeof remoteMcpServerSchema>

export const capabilityManifestSchema = z
  .object({
    schemaVersion: z.literal('1'),
    version: z.string().min(1),
    tenantId: textIdentifierSchema,
    appId: textIdentifierSchema,
    issuedAt: z.iso.datetime(),
    expiresAt: z.iso.datetime().optional(),
    agent: z.object({
      endpoint: endpointSchema,
      transport: z.enum(['sse', 'streamableHttp'])
    }),
    skills: z.array(skillDescriptorSchema).default([]),
    mcpServers: z.array(remoteMcpServerSchema).default([]),
    revision: z.string().optional()
  })
  .refine(
    (value) =>
      !value.expiresAt ||
      new Date(value.expiresAt).getTime() > new Date(value.issuedAt).getTime(),
    {
      message: 'expiresAt must be after issuedAt',
      path: ['expiresAt']
    }
  )

export type CapabilityManifest = z.infer<typeof capabilityManifestSchema>

export const uiTargetKindSchema = z.enum(['text', 'richText', 'image', 'table', 'json'])

export type UiTargetKind = z.infer<typeof uiTargetKindSchema>

export const uiTargetSchema = z.object({
  id: z.string().trim().min(1).max(200),
  label: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(1_000),
  kinds: z.array(uiTargetKindSchema).min(1),
  writable: z.boolean()
})

export type UiTarget = z.infer<typeof uiTargetSchema>

export const uiPatchOperationSchema = z.enum(['replace', 'append', 'insert', 'patch'])

export type UiPatchOperation = z.infer<typeof uiPatchOperationSchema>

export const uiPatchSchema = z.object({
  adapterId: z.string().trim().min(1).max(200),
  targetId: z.string().trim().min(1).max(200),
  operation: uiPatchOperationSchema,
  value: jsonValueSchema
})

export type UiPatch = z.infer<typeof uiPatchSchema>

export const pluginEventTypeSchema = z.enum([
  'ready',
  'opened',
  'closed',
  'message',
  'tool',
  'ui-patch',
  'error',
  'degraded',
  'destroyed'
])

export type PluginEventType = z.infer<typeof pluginEventTypeSchema>

export type PluginEvent = {
  type: PluginEventType
  timestamp: string
  runId?: string
  data: Record<string, unknown>
}

export type AgentSessionState =
  'idle' | 'connecting' | 'ready' | 'degraded' | 'closed' | 'error'

export type AgentMessage = {
  id: string
  runId?: string
  role: 'user' | 'assistant' | 'system'
  content: string
  status?: 'streaming' | 'complete' | 'error'
  process?: AgentProcessStep[]
}

export type AgentProcessStepKind = 'thinking' | 'status' | 'tool_call' | 'tool_result'

export type AgentProcessStep = {
  id: string
  kind: AgentProcessStepKind
  title: string
  content?: string
  input?: JsonValue
  output?: string
  isError?: boolean
  createdAt: string
}

export type LocalToolResult = {
  ok: boolean
  content?: JsonValue
  error?: string
}

export type AgentTransportEvent =
  | { type: 'run.started'; runId: string }
  | { type: 'assistant.delta'; runId: string; delta: string }
  | { type: 'assistant.completed'; runId: string; content: string }
  | { type: 'status'; runId: string; message: string }
  | { type: 'process'; runId: string; step: AgentProcessStep }
  | { type: 'run.failed'; runId: string; message: string }
  | {
      type: 'local-tool.call'
      runId: string
      callId: string
      name: string
      arguments: JsonValue
      complete: (result: LocalToolResult) => void
    }
  | { type: 'degraded'; message: string }

export type AgentConnectConfig = {
  tenantId: string
  appId: string
  endpoint: string
  locale: string
  pageToolsMode?: PageToolsMode
  credential?: string
  capabilityVersion?: string
  mcpServers?: RemoteMcpServer[]
}

export type AgentMessageInput = {
  text: string
  runId: string
}

export type LocalToolDefinition = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  execute: (input: JsonValue, signal: AbortSignal) => Promise<LocalToolResult>
  timeoutMs?: number
  policy: 'read' | 'write'
}

export type UiApplyResult = {
  success: boolean
  message?: string
  value?: JsonValue
}

export type UiAdapter = {
  id: string
  listTargets: () => Promise<UiTarget[]>
  resolveElement?: (targetId: string) => Element | null | Promise<Element | null>
  apply: (patch: UiPatch) => Promise<UiApplyResult>
}

export type UiTargetWithAdapter = UiTarget & {
  adapterId: string
}

export type CapabilitySnapshot = {
  version: string
  skills: SkillDescriptor[]
  mcpServers: RemoteMcpServer[]
  source: 'remote' | 'cache' | 'empty'
}

export function isJsonValue(value: unknown): value is JsonValue {
  return jsonValueSchema.safeParse(value).success
}

export function utf8ByteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength
}
