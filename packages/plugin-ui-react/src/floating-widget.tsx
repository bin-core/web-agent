import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { PluginRuntime, RuntimeSnapshot } from '@web-agent/plugin-core'
import { MarkdownMessage } from './markdown-message'
import { ProcessTimeline } from './process-timeline'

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
  const [following, setFollowing] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  const canSend =
    !snapshot.isDestroyed &&
    !snapshot.activeRunId &&
    (snapshot.status === 'ready' || snapshot.status === 'degraded')

  useLayoutEffect(() => {
    if (!snapshot.isOpen || !following) return
    scrollMessagesToBottom(messagesRef.current, 'auto')
  }, [following, snapshot.isOpen, snapshot.messages, snapshot.progressMessage])

  useEffect(() => {
    if (!snapshot.isOpen) setFollowing(true)
  }, [snapshot.isOpen])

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
            <div className="wa-header-identity">
              <span className="wa-brand-mark" aria-hidden="true">
                AI
              </span>
              <div>
                <p className="wa-eyebrow">{title}</p>
                <p className="wa-status" data-status={snapshot.status}>
                  {statusLabel(snapshot)}
                  {snapshot.capabilityVersion && snapshot.capabilityVersion !== 'none'
                    ? ` · ${snapshot.capabilityVersion}`
                    : ''}
                </p>
                {snapshot.progressMessage ? (
                  <p className="wa-progress">{snapshot.progressMessage}</p>
                ) : null}
              </div>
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

          <div className="wa-messages-shell">
            <div
              className="wa-messages"
              role="log"
              aria-live="polite"
              ref={messagesRef}
              onScroll={(event) => {
                setFollowing(isNearBottom(event.currentTarget))
              }}
            >
              {snapshot.messages.length === 0 ? (
                <div className="wa-empty">
                  <span className="wa-empty-mark" aria-hidden="true">
                    AI
                  </span>
                  <strong>
                    {snapshot.lastError
                      ? '连接出现问题'
                      : snapshot.status === 'connecting'
                        ? '正在连接'
                        : '有什么可以帮你？'}
                  </strong>
                  <span>
                    {snapshot.lastError ??
                      (snapshot.status === 'connecting'
                        ? '正在连接业务智能助手…'
                        : '让这个世界再疯狂一些')}
                  </span>
                </div>
              ) : (
                snapshot.messages.map((message) => (
                  <article
                    className={`wa-message wa-message-${message.role}`}
                    key={message.id}
                  >
                    {message.role === 'assistant' ? (
                      <span className="wa-message-avatar" aria-hidden="true">
                        AI
                      </span>
                    ) : null}
                    <div className="wa-message-content">
                      <span className="wa-role">{roleLabel(message.role)}</span>
                      {message.role === 'assistant' && message.process?.length ? (
                        <ProcessTimeline
                          steps={message.process}
                          streaming={message.status === 'streaming'}
                        />
                      ) : null}
                      {message.role === 'assistant' && message.content ? (
                        <MarkdownMessage content={message.content} />
                      ) : (
                        <p className="wa-plain-message">
                          {message.content ||
                            (message.status === 'streaming' ? '正在处理…' : '')}
                        </p>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
            {!following ? (
              <button
                className="wa-follow-button"
                type="button"
                aria-label="恢复跟随最新消息"
                onClick={() => {
                  setFollowing(true)
                  scrollMessagesToBottom(messagesRef.current, 'smooth')
                }}
              >
                恢复跟随
                <span aria-hidden="true">↓</span>
              </button>
            ) : null}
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
                aria-label="停止生成"
                title="停止生成"
                onClick={() => void runtime.cancel()}
              >
                <span className="wa-stop-icon" aria-hidden="true" />
              </button>
            ) : (
              <button
                className="wa-send"
                type="submit"
                disabled={!input.trim() || !canSend}
                aria-label="发送消息"
                title="发送消息"
              >
                <span aria-hidden="true">↑</span>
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
        <span className="wa-launcher-mark">AI</span>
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

function isNearBottom(element: HTMLElement): boolean {
  return element.scrollHeight - element.scrollTop - element.clientHeight <= 48
}

function scrollMessagesToBottom(
  element: HTMLElement | null,
  behavior: ScrollBehavior
): void {
  if (!element) return
  if (typeof element.scrollTo === 'function') {
    element.scrollTo({ top: element.scrollHeight, behavior })
    return
  }
  element.scrollTop = element.scrollHeight
}
