import { parseCloudAgentSse, type CloudAgentSseFrame } from './cloud-agent-sse.js'

export class CloudAgentApiError extends Error {
  constructor(
    readonly status: number,
    readonly requestId: string | null,
    message: string
  ) {
    super(message)
    this.name = 'CloudAgentApiError'
  }
}

export class CloudAgentClient {
  constructor(
    private readonly baseURL: string,
    private readonly token: string,
    private readonly fetcher: typeof fetch = globalThis.fetch
  ) {}

  get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return this.request<T>(path, {
      method: 'GET',
      ...(signal ? { signal } : {})
    })
  }

  post<T>(
    path: string,
    body: unknown,
    options: {
      idempotencyKey?: string
      signal?: AbortSignal
    } = {}
  ): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.idempotencyKey
        ? {
            headers: { 'Idempotency-Key': options.idempotencyKey }
          }
        : {})
    })
  }

  async streamEvents(
    sessionId: string,
    signal: AbortSignal,
    lastEventId?: string
  ): Promise<AsyncIterable<CloudAgentSseFrame>> {
    const headers = new Headers({
      Authorization: `Bearer ${this.token}`,
      Accept: 'text/event-stream'
    })
    if (lastEventId) headers.set('Last-Event-ID', lastEventId)

    const streamUrl = new URL(
      this.url(`/api/v1/cloud/sessions/${encodeURIComponent(sessionId)}/events/stream`)
    )
    streamUrl.searchParams.append('event_deltas[]', 'agent.message')
    const response = await this.fetcher(streamUrl.toString(), {
      method: 'GET',
      headers,
      signal
    })
    if (!response.ok || !response.body) {
      throw await this.errorFromResponse(response)
    }
    return parseCloudAgentSse(response.body)
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${this.token}`)
    if (init.body) headers.set('Content-Type', 'application/json')

    const response = await this.fetcher(this.url(path), {
      ...init,
      headers
    })
    if (!response.ok) throw await this.errorFromResponse(response)
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  }

  private async errorFromResponse(response: Response): Promise<CloudAgentApiError> {
    const requestId = response.headers.get('X-Request-Id')
    let message = `Cloud Agent HTTP ${response.status}`

    try {
      const body = (await response.json()) as {
        request_id?: string
        error?: { message?: string }
      }
      message = body.error?.message ?? message
      return new CloudAgentApiError(
        response.status,
        body.request_id ?? requestId,
        message
      )
    } catch {
      return new CloudAgentApiError(response.status, requestId, message)
    }
  }

  private url(path: string): string {
    return `${this.baseURL.replace(/\/$/, '')}${path}`
  }
}
