export async function* parseSseData(
  stream: ReadableStream<Uint8Array>
): AsyncGenerator<string> {
  for await (const frame of parseSseFrames(stream)) {
    if (frame.data) yield frame.data
  }
}

export type SseFrame = {
  event?: string
  data: string
}

export async function* parseSseFrames(
  stream: ReadableStream<Uint8Array>
): AsyncGenerator<SseFrame> {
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
        const chunk = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        const lines = chunk.split('\n')
        const event = lines
          .find((line) => line.startsWith('event:'))
          ?.slice(6)
          .trim()
        const data = lines
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n')
        if (data) yield { ...(event ? { event } : {}), data }
        boundary = buffer.indexOf('\n\n')
      }
    }

    buffer += decoder.decode()
    const lines = buffer.split('\n')
    const event = lines
      .find((line) => line.startsWith('event:'))
      ?.slice(6)
      .trim()
    const data = lines
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n')
    if (data) yield { ...(event ? { event } : {}), data }
  } finally {
    reader.releaseLock()
  }
}
