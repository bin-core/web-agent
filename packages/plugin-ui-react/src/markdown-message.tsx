import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

const components: Components = {
  a({ href, children }) {
    const external = Boolean(href && /^https?:\/\//i.test(href))
    return (
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {children}
      </a>
    )
  },
  table({ children }) {
    return (
      <div
        className="wa-markdown-table"
        role="region"
        aria-label="可横向滚动的表格"
        tabIndex={0}
      >
        <table>{children}</table>
      </div>
    )
  },
  img({ src, alt }) {
    return <img src={src} alt={alt ?? ''} loading="lazy" />
  }
}

export type MarkdownMessageProps = {
  content: string
  streaming?: boolean
}

export function MarkdownMessage({ content, streaming = false }: MarkdownMessageProps) {
  return (
    <div className="wa-markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {content}
      </ReactMarkdown>
      {streaming ? <span className="wa-stream-cursor" aria-hidden="true" /> : null}
    </div>
  )
}
