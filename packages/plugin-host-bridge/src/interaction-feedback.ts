const STYLE_MARKER = 'data-web-agent-adapter-feedback-style'
const OVERLAY_MARKER = 'data-web-agent-adapter-feedback'
const cursorPositions = new WeakMap<Document, { x: number; y: number }>()

type SimulatorMask = {
  wrapper?: HTMLElement
  show: (options?: { showCursor?: boolean }) => void
  hide: () => void
  borderElement?: (element: Element) => void
  removeBorderElement?: () => void
}

export type InteractionFeedback = {
  finish: (success: boolean) => Promise<void>
}

export async function beginElementInteraction(
  element: Element
): Promise<InteractionFeedback | undefined> {
  const doc = element.ownerDocument
  const view = doc.defaultView
  if (!view || !element.isConnected) return undefined
  const initialRect = element.getBoundingClientRect()
  if (initialRect.width <= 0 || initialRect.height <= 0) return undefined

  const reducedMotion =
    typeof view.matchMedia === 'function' &&
    view.matchMedia('(prefers-reduced-motion: reduce)').matches
  await revealElement(element, view, reducedMotion)

  const mask = getOpenTinyMask(doc, view)
  if (mask) return beginSimulatorMaskFeedback(mask, element, view, reducedMotion)
  return beginFallbackFeedback(element, view, reducedMotion)
}

async function beginSimulatorMaskFeedback(
  mask: SimulatorMask,
  element: Element,
  view: Window,
  reducedMotion: boolean
): Promise<InteractionFeedback> {
  const point = elementCenter(element)
  mask.show({ showCursor: true })
  mask.borderElement?.(element)
  view.dispatchEvent(
    new CustomEvent('PageAgent::MovePointerTo', {
      detail: { x: point.x, y: point.y }
    })
  )
  await wait(reducedMotion ? 0 : 230)
  view.dispatchEvent(new CustomEvent('PageAgent::ClickPointer'))
  await wait(reducedMotion ? 0 : 90)

  let finished = false
  return {
    finish: async (success) => {
      if (finished) return
      finished = true
      await wait(reducedMotion ? 60 : success ? 360 : 520)
      if (element.isConnected) mask.borderElement?.(element)
      mask.removeBorderElement?.()
      mask.hide()
    }
  }
}

async function beginFallbackFeedback(
  element: Element,
  view: Window,
  reducedMotion: boolean
): Promise<InteractionFeedback> {
  const doc = element.ownerDocument
  ensureFallbackStyles(doc)
  const overlay = doc.createElement('div')
  overlay.setAttribute(OVERLAY_MARKER, '')
  overlay.className = 'wa-adapter-feedback'
  overlay.innerHTML = `
    <div class="wa-adapter-target-border"></div>
    <div class="wa-adapter-cursor" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false">
        <path d="M4 2.8 19.2 12l-6.4 1.7-3.4 6.1L4 2.8Z" fill="#fff" stroke="#171717" stroke-width="1.5" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="wa-adapter-click-ripple" aria-hidden="true"></div>
  `
  doc.body.append(overlay)

  const border = overlay.querySelector<HTMLElement>('.wa-adapter-target-border')!
  const cursor = overlay.querySelector<HTMLElement>('.wa-adapter-cursor')!
  const ripple = overlay.querySelector<HTMLElement>('.wa-adapter-click-ripple')!
  const rect = element.getBoundingClientRect()
  const point = elementCenter(element)
  const from = cursorPositions.get(doc) ?? {
    x: view.innerWidth / 2,
    y: view.innerHeight / 2
  }
  cursorPositions.set(doc, point)

  positionBorder(border, rect)
  cursor.style.opacity = '1'
  cursor.style.transform = translate(from.x, from.y)
  border.classList.add('is-visible')

  if (reducedMotion) {
    cursor.style.transform = translate(point.x, point.y)
  } else {
    const movement = cursor.animate(
      [
        { transform: translate(from.x, from.y) },
        { transform: translate(point.x, point.y) }
      ],
      {
        duration: 230,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      }
    )
    await movement.finished.catch(() => undefined)
  }

  ripple.style.left = `${point.x}px`
  ripple.style.top = `${point.y}px`
  if (!reducedMotion) {
    ripple.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0.9 },
        { transform: 'translate(-50%, -50%) scale(1.7)', opacity: 0 }
      ],
      { duration: 420, easing: 'ease-out' }
    )
  }
  await wait(reducedMotion ? 0 : 90)

  let finished = false
  return {
    finish: async (success) => {
      if (finished) return
      finished = true
      await wait(reducedMotion ? 60 : success ? 380 : 520)
      if (element.isConnected) positionBorder(border, element.getBoundingClientRect())
      border.classList.remove('is-visible')
      cursor.style.opacity = '0'
      await wait(reducedMotion ? 0 : 160)
      overlay.remove()
    }
  }
}

function getOpenTinyMask(doc: Document, view: Window): SimulatorMask | undefined {
  if (doc !== document) return undefined
  const mask = (
    view as Window & {
      __pageAgentSimulatorMask?: SimulatorMask
    }
  ).__pageAgentSimulatorMask
  if (!mask || !mask.wrapper?.isConnected) return undefined
  return mask
}

async function revealElement(
  element: Element,
  view: Window,
  reducedMotion: boolean
): Promise<void> {
  const rect = element.getBoundingClientRect()
  const fullyVisible =
    rect.top >= 0 &&
    rect.left >= 0 &&
    rect.bottom <= view.innerHeight &&
    rect.right <= view.innerWidth
  if (fullyVisible) return
  element.scrollIntoView({
    block: 'center',
    inline: 'center',
    behavior: reducedMotion ? 'auto' : 'smooth'
  })
  await wait(reducedMotion ? 0 : 220)
}

function positionBorder(border: HTMLElement, rect: DOMRect): void {
  border.style.left = `${rect.left - 4}px`
  border.style.top = `${rect.top - 4}px`
  border.style.width = `${rect.width + 8}px`
  border.style.height = `${rect.height + 8}px`
}

function elementCenter(element: Element): { x: number; y: number } {
  const rect = element.getBoundingClientRect()
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2
  }
}

function ensureFallbackStyles(doc: Document): void {
  if (doc.querySelector(`style[${STYLE_MARKER}]`)) return
  const style = doc.createElement('style')
  style.setAttribute(STYLE_MARKER, '')
  style.textContent = `
    .wa-adapter-feedback {
      position: fixed;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      z-index: 2147483001;
    }
    .wa-adapter-cursor {
      position: fixed;
      top: 0;
      left: 0;
      width: 22px;
      height: 22px;
      z-index: 2;
      opacity: 0;
      filter: drop-shadow(0 2px 4px rgb(0 0 0 / 28%));
      transition: opacity 140ms ease;
      will-change: transform;
    }
    .wa-adapter-cursor svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .wa-adapter-target-border {
      position: fixed;
      border: 2px solid #6366f1;
      border-radius: 10px;
      background: rgb(99 102 241 / 8%);
      box-shadow:
        0 0 0 4px rgb(99 102 241 / 12%),
        0 0 24px rgb(99 102 241 / 28%);
      opacity: 0;
      transform: scale(1.015);
      transition:
        opacity 160ms ease,
        transform 180ms ease,
        left 180ms ease,
        top 180ms ease,
        width 180ms ease,
        height 180ms ease;
    }
    .wa-adapter-target-border.is-visible {
      opacity: 1;
      transform: scale(1);
    }
    .wa-adapter-click-ripple {
      position: fixed;
      width: 34px;
      height: 34px;
      border: 2px solid #6366f1;
      border-radius: 50%;
      opacity: 0;
      transform: translate(-50%, -50%);
    }
  `
  doc.head.append(style)
}

function translate(x: number, y: number): string {
  return `translate3d(${x}px, ${y}px, 0)`
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}
