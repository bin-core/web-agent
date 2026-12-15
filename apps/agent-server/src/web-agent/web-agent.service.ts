import { Injectable } from '@nestjs/common'
import { useProxyHandles } from '@opentiny/agent'

@Injectable()
export class WebAgentService {
  readonly handles = useProxyHandles()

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
}
