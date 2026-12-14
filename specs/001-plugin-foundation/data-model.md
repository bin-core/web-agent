# Data Model

## PluginConfig

| Field            | Type         | Rules                                           |
| ---------------- | ------------ | ----------------------------------------------- |
| tenantId         | string       | Required; 1-128 visible characters              |
| appId            | string       | Required; 1-128 visible characters              |
| locale           | string       | Optional BCP 47 string; default `zh-CN`         |
| theme            | object       | Optional presentation tokens                    |
| auth             | AuthConfig   | Required                                        |
| agentEndpoint    | string       | Required HTTPS URL except localhost development |
| manifestEndpoint | string       | Optional HTTPS URL except localhost development |
| limits           | PluginLimits | Required defaults                               |

## AuthConfig

| Field         | Type     | Rules                                              |
| ------------- | -------- | -------------------------------------------------- |
| apiKey        | string   | Optional; non-empty; memory only                   |
| tokenProvider | function | Optional async function returning non-empty string |

Exactly one of `apiKey` or `tokenProvider` is required. Credentials are never
included in serializable configuration, events, cache, or logs.

## PluginLimits

| Field           | Type    | Rules                              |
| --------------- | ------- | ---------------------------------- |
| toolTimeoutMs   | integer | Default 30000; range 1000-300000   |
| maxPatchBytes   | integer | Default 262144; range 1024-1048576 |
| maxMessageChars | integer | Default 20000; range 1000-200000   |

## AgentSession

| Field             | Type          | Rules                                                        |
| ----------------- | ------------- | ------------------------------------------------------------ |
| id                | string        | Required                                                     |
| state             | enum          | `idle`, `connecting`, `ready`, `degraded`, `closed`, `error` |
| capabilityVersion | string        | Required immutable manifest version                          |
| startedAt         | ISO date-time | Required                                                     |

A page may have at most one open `AgentSession`.

## CapabilityManifest

| Field         | Type              | Rules                                 |
| ------------- | ----------------- | ------------------------------------- |
| schemaVersion | string            | Must equal supported contract version |
| version       | string            | Immutable semantic version            |
| tenantId      | string            | Must equal PluginConfig.tenantId      |
| appId         | string            | Must equal PluginConfig.appId         |
| issuedAt      | ISO date-time     | Required                              |
| expiresAt     | ISO date-time     | Optional; later than issuedAt         |
| agent         | AgentCapability   | Required                              |
| skills        | SkillDescriptor[] | Default empty                         |
| mcpServers    | RemoteMcpServer[] | Default empty                         |
| revision      | string            | Optional integrity revision           |

## AgentCapability

| Field     | Type   | Rules                     |
| --------- | ------ | ------------------------- |
| endpoint  | string | Required URL              |
| transport | enum   | `sse` or `streamableHttp` |

## SkillDescriptor

| Field         | Type     | Rules                            |
| ------------- | -------- | -------------------------------- |
| id            | string   | Required; unique within manifest |
| version       | string   | Required                         |
| entryUrl      | string   | Required URL                     |
| referenceUrls | string[] | Default empty                    |
| enabled       | boolean  | Default true                     |
| checksum      | string   | Optional SHA-256 hex             |

## RemoteMcpServer

| Field          | Type     | Rules                                      |
| -------------- | -------- | ------------------------------------------ |
| id             | string   | Required; unique within manifest           |
| transport      | enum     | `sse` or `streamableHttp`                  |
| endpoint       | string   | Required URL                               |
| enabled        | boolean  | Default true                               |
| toolAllowlist  | string[] | Default empty meaning no tools are exposed |
| authHeaderName | string   | Default `Authorization`                    |

## LocalToolDefinition

| Field       | Type     | Rules                                   |
| ----------- | -------- | --------------------------------------- |
| name        | string   | Required; namespaced identifier; unique |
| description | string   | Required; 1-1000 characters             |
| inputSchema | object   | Required JSON Schema-compatible object  |
| execute     | function | Required                                |
| timeoutMs   | integer  | Optional override within PluginLimits   |
| policy      | enum     | `read`, `write`                         |

## UiAdapterRegistration

| Field         | Type     | Rules                                            |
| ------------- | -------- | ------------------------------------------------ |
| id            | string   | Required; stable unique identifier               |
| listTargets   | function | Required                                         |
| apply         | function | Required                                         |
| targetPattern | string   | Optional documentation only; never sent to Agent |

## UiTarget

| Field       | Type    | Rules                                                            |
| ----------- | ------- | ---------------------------------------------------------------- |
| id          | string  | Required; unique within adapter                                  |
| label       | string  | Required; 1-200 characters                                       |
| description | string  | Required; 1-1000 characters                                      |
| kinds       | enum[]  | Non-empty subset of `text`, `richText`, `image`, `table`, `json` |
| writable    | boolean | Required                                                         |

## UiPatch

| Field     | Type       | Rules                                                   |
| --------- | ---------- | ------------------------------------------------------- |
| adapterId | string     | Required; must match registered adapter                 |
| targetId  | string     | Required; must match writable target                    |
| operation | enum       | `replace`, `append`, `insert`, `patch`                  |
| value     | JSON value | Required; serialized size must not exceed maxPatchBytes |

No selector, script, HTML document, or executable field is permitted.

## PluginEvent

| Field     | Type          | Rules                                                                                        |
| --------- | ------------- | -------------------------------------------------------------------------------------------- |
| type      | enum          | `ready`, `opened`, `closed`, `message`, `tool`, `ui-patch`, `error`, `degraded`, `destroyed` |
| timestamp | ISO date-time | Required                                                                                     |
| runId     | string        | Optional                                                                                     |
| data      | JSON object   | Redacted; no credentials                                                                     |
