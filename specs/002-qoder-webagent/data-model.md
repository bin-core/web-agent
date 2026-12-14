# Data Model

## PageBridgeSession

| Field         | Type   | Rules                                  |
| ------------- | ------ | -------------------------------------- |
| pageSessionId | string | Returned by WebAgent                   |
| webAgentUrl   | string | Streamable HTTP endpoint               |
| state         | enum   | `idle`, `connected`, `closed`, `error` |

## QoderBindingRequest

| Field         | Type   | Rules                       |
| ------------- | ------ | --------------------------- |
| tenantId      | string | Required                    |
| appId         | string | Required                    |
| pageSessionId | string | Required                    |
| metadata      | object | Optional non-secret context |

## QoderBindingResponse

| Field     | Type   | Rules                      |
| --------- | ------ | -------------------------- |
| sessionId | string | Required                   |
| eventPath | string | Optional relative BFF path |

## Normalized BFF Event

| Field   | Type   | Rules                                                                             |
| ------- | ------ | --------------------------------------------------------------------------------- |
| type    | enum   | `run.started`, `assistant.delta`, `assistant.completed`, `run.failed`, `degraded` |
| runId   | string | Required except degraded                                                          |
| text    | string | Required for text events                                                          |
| message | string | Required for failure/degraded                                                     |

No Qoder PAT/SAT or WebAgent token is present in any browser event.
