import { useRef, useState, useSyncExternalStore } from 'react'
import type { PluginRuntime, RuntimeSnapshot } from '@web-agent/plugin-core'

export type FloatingWidgetProps = {
  runtime: PluginRuntime
  title?: string
}

export function FloatingWidget({ runtime, title = '智能助手' }: FloatingWidgetProps) {
  const snapshot = useSyncExternalStore(
    runtime.subscribe,
    runtime.getSnapshot,
    runtime.getSnapshot
  )
  const [input, setInput] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const canSend =
    !snapshot.isDestroyed &&
    !snapshot.activeRunId &&
    (snapshot.status === 'ready' || snapshot.status === 'degraded')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const text = input.trim()
    if (!text || !canSend) return
    setInput('')
    await runtime.sendMessage(text)
    inputRef.current?.focus()
  }

  return (
    <div className="wa-root" data-web-agent-plugin="">
      {snapshot.isOpen ? (
        <section className="wa-panel" aria-label={title}>
          <header className="wa-header">
            <div>
              <p className="wa-eyebrow">{title}</p>
              <p className="wa-status">
                {statusLabel(snapshot)}
                {snapshot.capabilityVersion && snapshot.capabilityVersion !== 'none'
                  ? ` · ${snapshot.capabilityVersion}`
                  : ''}
              </p>
              {snapshot.progressMessage ? (
                <p className="wa-progress">{snapshot.progressMessage}</p>
              ) : null}
            </div>
            <button
              className="wa-icon-button"
              type="button"
              aria-label="关闭智能助手"
              onClick={() => runtime.close()}
            >
              ×
            </button>
          </header>

          <div className="wa-messages" role="log" aria-live="polite">
            {snapshot.messages.length === 0 ? (
              <div className="wa-empty">
                {snapshot.lastError ??
                  (snapshot.status === 'connecting'
                    ? '正在连接业务智能助手…'
                    : '请让智能助手把结果写入已注册的页面区域。')}
              </div>
            ) : (
              snapshot.messages.map((message) => (
                <article
                  className={`wa-message wa-message-${message.role}`}
                  key={message.id}
                >
                  <span className="wa-role">{roleLabel(message.role)}</span>
                  <p>
                    {message.content ||
                      (message.status === 'streaming' ? '正在处理…' : '')}
                  </p>
                </article>
              ))
            )}
          </div>

          <form className="wa-composer" onSubmit={submit}>
            <input
              ref={inputRef}
              className="wa-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={
                snapshot.status === 'connecting'
                  ? '正在连接服务…'
                  : snapshot.lastError
                    ? '服务当前不可用'
                    : '请描述需要生成的内容和目标位置'
              }
              maxLength={20_000}
              aria-label="消息内容"
              disabled={!canSend}
            />
            {snapshot.activeRunId ? (
              <button
                className="wa-send"
                type="button"
                onClick={() => void runtime.cancel()}
              >
                停止
              </button>
            ) : (
              <button
                className="wa-send"
                type="submit"
                disabled={!input.trim() || !canSend}
              >
                发送
              </button>
            )}
          </form>
        </section>
      ) : null}

      <button
        className="wa-launcher"
        type="button"
        aria-label={snapshot.isOpen ? '关闭智能助手' : '打开智能助手'}
        onClick={() => (snapshot.isOpen ? runtime.close() : runtime.open())}
      >
        <span className="wa-launcher-mark">助手</span>
      </button>
    </div>
  )
}

function statusLabel(snapshot: RuntimeSnapshot): string {
  if (snapshot.isDestroyed) return '已关闭'
  if (snapshot.degraded) return '降级模式'

  const labels: Record<RuntimeSnapshot['status'], string> = {
    idle: '空闲',
    connecting: '正在连接',
    ready: '就绪',
    degraded: '降级模式',
    closed: '已关闭',
    error: '异常'
  }
  return labels[snapshot.status]
}

function roleLabel(role: 'user' | 'assistant' | 'system'): string {
  return role === 'user' ? '我' : role === 'assistant' ? '智能助手' : '系统'
}
