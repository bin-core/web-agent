export type CloudAgentSseFrame = {
  id?: string
  event?: string
  data: string
}

export async function* parseCloudAgentSse(
  stream: ReadableStream<Uint8Array>
): AsyncGenerator<CloudAgentSseFrame> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')

      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        const frame = parseFrame(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        if (frame) yield frame
        boundary = buffer.indexOf('\n\n')
      }
    }

    buffer += decoder.decode()
    const frame = parseFrame(buffer)
    if (frame) yield frame
  } finally {
    reader.releaseLock()
  }
}

function parseFrame(raw: string): CloudAgentSseFrame | undefined {
  let id: string | undefined
  let event: string | undefined
  const dataLines: string[] = []

  for (const line of raw.split('\n')) {
    if (line.startsWith(':')) continue
    if (line.startsWith('id:')) id = line.slice(3).trim()
    else if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
  }

  const data = dataLines.join('\n')
  if (!data) return undefined
  return {
    ...(id ? { id } : {}),
    ...(event ? { event } : {}),
    data
  }
}
