import { Injectable } from '@nestjs/common'
import { useProxyHandles } from '@opentiny/agent'
import type { ClientInfo } from '@opentiny/agent'

@Injectable()
export class WebAgentService {
  readonly handles = useProxyHandles()

  ping() {
    return this.handles.ping()
  }

  reset() {
    return this.handles.reset()
  }

  hasClient(sessionId: string): boolean {
    return Boolean(this.handles.clients[sessionId])
  }

  info() {
    return {
      clientSessions: Object.keys(this.handles.clients),
      remoterSessions: Object.keys(this.handles.remoters)
    }
  }

  findClient(sessionId: string): { sessionId: string; info: ClientInfo } | undefined {
    const normalized = sessionId.trim()
    if (!normalized) return undefined
    const exact = this.handles.clients[normalized]
    if (exact) return { sessionId: normalized, info: exact }
    if (normalized.length !== 6) return undefined

    const matchedSessionId = Object.keys(this.handles.clients).find((candidate) =>
      candidate.endsWith(normalized)
    )
    const matchedInfo = matchedSessionId
      ? this.handles.clients[matchedSessionId]
      : undefined
    if (!matchedSessionId || !matchedInfo) return undefined
    return {
      sessionId: matchedSessionId,
      info: matchedInfo
    }
  }
}
