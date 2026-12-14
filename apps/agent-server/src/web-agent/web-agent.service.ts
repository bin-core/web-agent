import { Injectable } from '@nestjs/common'
import { useProxyHandles } from '@opentiny/agent'

@Injectable()
export class WebAgentService {
  readonly handles = useProxyHandles()

  info() {
    return {
      clientSessions: Object.keys(this.handles.clients),
      remoterSessions: Object.keys(this.handles.remoters)
    }
  }
}
