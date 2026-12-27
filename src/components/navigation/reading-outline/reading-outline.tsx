'use client'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { Check } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import s from './reading-outline.module.css'

/** One heading in the table of contents. `id` is the id of the heading element in the article. */
export type TocProgressItem = { id: string; label: string; level?: 1 | 2 | 3 }
/** One section of the sample article. Paragraphs in `body` are separated by a blank line. */
export type Section = { id: string; title: string; body: string; level?: 1 | 2 | 3 }

type ScrollTarget = RefObject<HTMLElement | null> | HTMLElement | null

const scrollParent = (el: HTMLElement | null): HTMLElement | null => {
  let node = el?.parentElement ?? null
  while (node) {
    const overflow = getComputedStyle(node).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) return node
    node = node.parentElement
  }
  return null
}

/** A horizontal strip that reads along with you. Each heading is a numbered dot on a rail. The rail fills as you scroll, dots behind you turn solid, and the dot you are on gets a ring. The current heading and the minutes left sit above the rail. */
export function TocProgress({
  items = sampleItems,
  scrollContainer,
  offset = 96,
  activeId,
  onActiveChange,
  onNavigate,
  readingTime,
  title = 'Recovery steps',
  showTimeLeft = true,
  label = 'Recovery steps',
  className,
  style,
}: {
  /** Headings in document order, each { id, label, level }. */
  items?: TocProgressItem[]
  /** The element that scrolls the article. Defaults to the nearest scrolling ancestor of the first heading, or the page. */
  scrollContainer?: ScrollTarget
  /** Distance in px from the top of the scroll viewport at which a heading counts as reached. */
  offset?: number
  /** The current heading, controlled. By default it follows the reading position. */
  activeId?: string
  /** Called with the heading id when the reading position reaches a new heading. */
  onActiveChange?: (id: string) => void
  /** Called with the heading id when a dot is chosen, before the article scrolls. */
  onNavigate?: (id: string) => void
  /** Reading time of the whole article in minutes. Defaults to an estimate at 230 words a minute. */
  readingTime?: number
  /** Heading at the start of the strip and the accessible name of the navigation. Pass an empty string to hide it. */
  title?: string
  /** Shows the minutes left at the end of the strip, ending on Packed away. */
  showTimeLeft?: boolean
  /** Accessible name of the navigation when title is empty. */
  label?: string
  /** Class on the root element. Set --toc-accent to recolor the rail and the dots. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const container = useRef<HTMLElement | null>(null)
  const manual = useRef<string | null>(null)
  const [reading, setReading] = useState(items[0]?.id ?? '')
  const [peek, setPeek] = useState<number | null>(null)
  const [left, setLeft] = useState<number | null>(null)
  const [total, setTotal] = useState(0)
  const [finished, setFinished] = useState(false)
  const index = useMotionValue(0)
  const smooth = useSpring(index, spring.responsive)
  const driver = reduced ? index : smooth
  const span = Math.max(1, items.length - 1)
  const railFill = useTransform(driver, (v) => clamp(v / span, 0, 1))
  const current = activeId ?? reading

  // Follow the reading position.
  useEffect(() => {
    const first = document.getElementById(items[0]?.id ?? '')
    const target = scrollContainer === undefined ? scrollParent(first) : scrollContainer && 'current' in scrollContainer ? scrollContainer.current : scrollContainer
    container.current = target
    const scroller: HTMLElement | Window = target ?? window
    const words = (target ?? document.body).textContent?.trim().split(/\s+/).length ?? 0
    const minutes = readingTime ?? Math.max(1, Math.ceil(words / 230))
    setTotal(minutes)
    let frame = 0
    const read = () => {
      frame = 0
      const heads = items.map((item) => document.getElementById(item.id))
      if (heads.some((h) => !h)) return
      const view = target ? target.getBoundingClientRect() : { top: 0, bottom: window.innerHeight }
      const viewH = view.bottom - view.top
      const scrollTop = target ? target.scrollTop : window.scrollY
      const max = Math.max(1, (target ? target.scrollHeight - target.clientHeight : document.documentElement.scrollHeight - window.innerHeight))
      const remaining = max - scrollTop
      const blend = clamp(1 - remaining / Math.max(1, viewH), 0, 1)
      const line = offset + (viewH - offset) * blend * blend
      const tops = heads.map((h) => (h as HTMLElement).getBoundingClientRect().top - view.top)
      let at = 0
      tops.forEach((t, i) => {
        if (t <= line + 0.5) at = i
      })
      const end = at + 1 < tops.length ? tops[at + 1] : viewH
      const frac = clamp((line - tops[at]) / Math.max(1, end - tops[at]), 0, 1)
      const value = tops[0] > line ? 0 : at + frac
      index.set(value)
      const next = manual.current ?? items[at]?.id
      if (next) setReading((prev) => (prev === next ? prev : next))
      const overall = scrollTop / max
      setLeft(Math.max(0, Math.ceil(minutes * (1 - overall))))
      setFinished(overall > 0.985)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    const release = () => {
      manual.current = null
    }
    read()
    scroller.addEventListener('scroll', schedule, { passive: true })
    scroller.addEventListener('wheel', release, { passive: true })
    scroller.addEventListener('touchmove', release, { passive: true })
    window.addEventListener('resize', schedule)
    const ro = new ResizeObserver(schedule)
    ro.observe(target ?? document.body)
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', schedule)
      scroller.removeEventListener('wheel', release)
      scroller.removeEventListener('touchmove', release)
      window.removeEventListener('resize', schedule)
      ro.disconnect()
    }
  }, [items, scrollContainer, offset, readingTime, reduced, index])

  const last = useRef(current)
  useEffect(() => {
    if (last.current === current) return
    last.current = current
    onActiveChange?.(current)
  }, [current, onActiveChange])

  const go = (e: MouseEvent, id: string) => {
    e.preventDefault()
    onNavigate?.(id)
    const head = document.getElementById(id)
    if (!head) return
    manual.current = id
    setReading(id)
    const box = container.current
    const behavior = reduced ? 'auto' : 'smooth'
    const view = box ? box.getBoundingClientRect().top : 0
    const delta = head.getBoundingClientRect().top - view - offset
    if (box) box.scrollTo?.({ top: box.scrollTop + delta, behavior })
    else window.scrollTo?.({ top: window.scrollY + delta, behavior })
    if (!head.hasAttribute('tabindex')) head.setAttribute('tabindex', '-1')
    head.focus({ preventScroll: true })
  }
  const onKey = (e: KeyboardEvent) => {
    const at = links.current.indexOf(document.activeElement as HTMLAnchorElement)
    const map: Record<string, number> = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }
    if (!(e.key in map)) return
    e.preventDefault()
    links.current[clamp(map[e.key], 0, items.length - 1)]?.focus()
  }

  const activeIndex = Math.max(0, items.findIndex((i) => i.id === current))
  const shown = items[peek ?? activeIndex]
  const name = title || label
  return (
    <nav data-house="" aria-label={name} className={cx(s.toc, className)} style={style}>
      <div className={s.top}>
        {title && <h3 className={s.title}>{title}</h3>}
        <p className={s.now}>
          <span className={s.nowCount}>{(peek ?? activeIndex) + 1} of {items.length}</span>
          <span className={s.nowLabel}>{shown?.label}</span>
        </p>
        {showTimeLeft && left !== null && (
          <span className={s.time}>
            <AnimatePresence initial={false} mode="popLayout">
              {finished ? (
                <motion.span key="done" className={s.finished} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.press}>
                  <Check size={iconSize.sm} aria-hidden="true" />
                  Packed away
                </motion.span>
              ) : (
                <motion.span key="left" initial={false} exit={{ opacity: 0 }} transition={transitions.instant}>
                  <InlineCounter value={Math.min(left, total)} suffix="&nbsp;min left" />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        )}
      </div>
      <ol className={s.steps} onKeyDown={onKey} onPointerLeave={() => setPeek(null)}>
        <li className={s.rail} aria-hidden="true">
          <motion.span className={s.railFill} style={{ scaleX: railFill }} />
        </li>
        {items.map((item, i) => (
          <li key={item.id} className={s.step}>
            <a
              ref={(n) => {
                links.current[i] = n
              }}
              href={`#${item.id}`}
              className={s.dot}
              data-state={i < activeIndex ? 'read' : i === activeIndex ? 'current' : 'next'}
              data-level={item.level ?? 1}
              aria-current={item.id === current ? 'location' : undefined}
              aria-label={`${i + 1}. ${item.label}`}
              onClick={(e) => go(e, item.id)}
              onPointerEnter={() => setPeek(i)}
              onFocus={() => setPeek(i)}
              onBlur={() => setPeek(null)}
            >
              {i + 1}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

const sampleSections: Section[] = [
  {
    id: 'landing-field',
    title: 'Walking the landing field',
    body: 'The recovery crew reaches the field before the envelope is down. Two people walk the grass and mark fences, ditches and loose stock with orange flags.\n\nThe chase driver waits at the gate until the pilot confirms the basket is on the ground.',
  },
  {
    id: 'cooling',
    title: 'Letting the envelope cool',
    body: 'A hot envelope is never rolled. The crew holds the crown line, opens the vent and lets the last warm air walk out along the fabric.\n\nThis takes about ten minutes. Use it to count lines and coil the fuel hose.',
  },
  {
    id: 'fabric-checks',
    title: 'Fabric checks',
    level: 2,
    body: 'Run a gloved hand along each gore from the throat to the crown. Mark scorch, pinholes and any patch that feels stiff with a strip of tape.\n\nThe marks go into the logbook before the envelope is folded.',
  },
  {
    id: 'load-tape',
    title: 'Seam and load tape',
    level: 3,
    body: 'Load tape carries the basket weight, so it gets a closer look than the fabric. Frayed edges or a pulled stitch mean the envelope is grounded until the repair bay signs it off.',
  },
  {
    id: 'rolling',
    title: 'Rolling the envelope',
    body: 'Two people walk the envelope flat from the crown to the throat, pressing out air. A third rolls it toward the bag, keeping the seams straight.\n\nA tight, even roll fits the bag the first time. A loose one takes three tries.',
  },
  {
    id: 'burner-lines',
    title: 'Burner and fuel lines',
    level: 2,
    body: 'Close the tank valves, bleed the hose and cap every fitting. The burner frame is lifted into the trailer last, so nothing rests on its coils.\n\nAny smell of fuel is reported before the trailer door shuts.',
  },
  {
    id: 'sign-off',
    title: 'The trailer and sign-off',
    body: 'The bag, basket and fuel tanks are strapped in that order. The recovery lead reads the checklist aloud and each crew member answers for their own item.\n\nOnly then is the logbook signed and the field gate opened to the public.\n\nPilots who want a copy of the log ask at the crew tent, where Ingrid keeps the carbon sheets.',
  },
]

const sampleItems: TocProgressItem[] = sampleSections.map((x) => ({ id: x.id, label: x.title, level: x.level ?? 1 }))

/** A recovery handbook in one scrolling frame. A strip of numbered dots stays at the top of the frame while the text runs full width below it. The strip tracks the section in view, fills as you read and counts the minutes left. */
export function ReadingOutline({
  sections = sampleSections,
  heading = 'Packing a balloon away after the evening glow',
  byline = 'Ingrid Salvesen, recovery lead. Sample handbook',
}: {
  /** Sections of the handbook, in order. */
  sections?: Section[]
  /** Title of the handbook. */
  heading?: string
  /** Author line under the title. */
  byline?: string
}) {
  const uid = useId()
  const ids = sections.map((x) => ({ ...x, dom: `${uid}-${x.id}` }))
  const items: TocProgressItem[] = ids.map((x) => ({ id: x.dom, label: x.title, level: x.level ?? 1 }))
  return (
    <div data-house="" className={s.root}>
      <article className={s.article} aria-label={heading} tabIndex={0}>
        <header className={s.articleHead}>
          <h2 className={s.articleTitle}>{heading}</h2>
          <p className={s.byline}>{byline}</p>
        </header>
        <div className={s.sticky}>
          <TocProgress items={items} offset={72} />
        </div>
        <div className={s.articleBody}>
          {ids.map((x) => {
            const Tag = (x.level ?? 1) === 1 ? 'h3' : 'h4'
            return (
              <section key={x.id} className={s.section} data-level={x.level ?? 1}>
                <Tag id={x.dom} className={s.sectionTitle}>{x.title}</Tag>
                {x.body.split('\n\n').map((p, i) => (
                  <p key={i} className={s.paragraph}>{p}</p>
                ))}
              </section>
            )
          })}
        </div>
      </article>
    </div>
  )
}
