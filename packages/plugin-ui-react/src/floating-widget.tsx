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
                <p
                  className="wa-status"
                  data-status={snapshot.activeRunId ? 'running' : snapshot.status}
                >
                  {statusLabel(snapshot)}
                  {snapshot.capabilityVersion && snapshot.capabilityVersion !== 'none'
                    ? ` · ${snapshot.capabilityVersion}`
                    : ''}
                </p>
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
                    className={`wa-message wa-message-${message.role}${
                      message.status === 'error' ? ' wa-message-error' : ''
                    }`}
                    key={message.id}
                  >
                    <div className="wa-message-content">
                      <span className="wa-role">{roleLabel(message.role)}</span>
                      {message.role === 'assistant' && message.process?.length ? (
                        <ProcessTimeline
                          steps={message.process}
                          streaming={message.status === 'streaming'}
                        />
                      ) : null}
                      {message.role === 'assistant' && message.status === 'error' ? (
                        <MessageError message={message.content || '智能助手执行失败'} />
                      ) : message.role === 'assistant' && message.content ? (
                        <MarkdownMessage
                          content={message.content}
                          streaming={message.status === 'streaming'}
                        />
                      ) : (
                        message.role !== 'assistant' && (
                          <p className="wa-plain-message">{message.content}</p>
                        )
                      )}
                      {message.role === 'assistant' && message.status === 'streaming' ? (
                        <LiveProgress
                          label={
                            snapshot.progressMessage ||
                            progressLabel(message.process) ||
                            '正在思考'
                          }
                        />
                      ) : null}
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
                  : snapshot.status === 'error'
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
  if (snapshot.activeRunId) return '正在生成'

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

function MessageError({ message }: { message: string }) {
  return (
    <div className="wa-message-error-line" role="alert">
      <span className="wa-message-error-icon" aria-hidden="true">
        !
      </span>
      <span>{message}</span>
    </div>
  )
}

function LiveProgress({ label }: { label: string }) {
  const startedAt = useRef(Date.now())
  const [now, setNow] = useState(startedAt.current)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const seconds = Math.max(0, Math.floor((now - startedAt.current) / 1000))
  return (
    <div className="wa-live-progress" role="status">
      <span className="wa-progress-shimmer">{label}</span>
      <span className="wa-elapsed">已用 {seconds} 秒</span>
    </div>
  )
}

function progressLabel(
  process: NonNullable<RuntimeSnapshot['messages'][number]['process']> | undefined
): string {
  const last = process?.at(-1)
  if (!last) return ''
  if (last.kind === 'tool_call') {
    return `正在调用 ${last.title.replace(/^调用工具[：:]\s*/, '') || '工具'}`
  }
  if (last.kind === 'tool_result') return '已收到工具结果，正在生成回复'
  if (last.kind === 'thinking') return '正在思考'
  return ''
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
