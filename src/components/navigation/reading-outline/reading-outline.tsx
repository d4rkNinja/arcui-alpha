'use client'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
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

type Point = { x: number; y: number }
/** The line through every heading, stepping sideways at 45 degrees where the nesting changes. */
type Route = { points: Point[]; lengths: number[]; stops: number[] }

function routeThrough(nodes: Point[]): Route {
  const points: Point[] = []
  const stops: number[] = []
  const lengths: number[] = []
  const add = (p: Point) => {
    const last = points[points.length - 1]
    lengths.push(last ? lengths[lengths.length - 1] + Math.hypot(p.x - last.x, p.y - last.y) : 0)
    points.push(p)
  }
  nodes.forEach((node, i) => {
    const prev = nodes[i - 1]
    if (prev && prev.x !== node.x) {
      const mid = (prev.y + node.y) / 2
      const rise = Math.min(Math.abs(node.x - prev.x), node.y - prev.y) / 2
      add({ x: prev.x, y: mid - rise })
      add({ x: node.x, y: mid + rise })
    }
    add(node)
    stops.push(lengths[lengths.length - 1])
  })
  return { points, lengths, stops }
}

/** Distance along the line at a reading position such as 2.4: heading three, 40% of the way to heading four. */
function travelled({ stops }: Route, at: number) {
  if (!stops.length) return 0
  const i = clamp(Math.floor(at), 0, stops.length - 1)
  const next = stops[Math.min(i + 1, stops.length - 1)]
  return stops[i] + (next - stops[i]) * clamp(at - i, 0, 1)
}

function pointAt({ points, lengths }: Route, distance: number): Point {
  const i = lengths.findIndex((l) => l >= distance)
  if (i <= 0) return points[0] ?? { x: 0, y: 0 }
  const t = (distance - lengths[i - 1]) / Math.max(0.001, lengths[i] - lengths[i - 1])
  return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t }
}

/** A table of contents that reads along with you. A line steps in and out with the nesting, fills as you scroll and carries a marker, with smooth jumps and the minutes left. */
export function TocProgress({
  items = sampleItems,
  scrollContainer,
  offset = 96,
  activeId,
  onActiveChange,
  onNavigate,
  readingTime,
  title = 'On this page',
  showTimeLeft = true,
  label = 'On this page',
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
  /** Called with the heading id when a heading is chosen, before the article scrolls. */
  onNavigate?: (id: string) => void
  /** Reading time of the whole article in minutes. Defaults to an estimate at 230 words a minute. */
  readingTime?: number
  /** Heading over the list and the accessible name of the navigation. Pass an empty string to hide it. */
  title?: string
  /** Shows the minutes left beside the title, ending on Finished. */
  showTimeLeft?: boolean
  /** Accessible name of the navigation when title is empty. */
  label?: string
  /** Class on the root element. Set --toc-accent to recolor the line and the marker. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const container = useRef<HTMLElement | null>(null)
  const manual = useRef<string | null>(null)
  const [reading, setReading] = useState(items[0]?.id ?? '')
  const list = useRef<HTMLDivElement>(null)
  const [route, setRoute] = useState<Route>(() => routeThrough([]))
  const [left, setLeft] = useState<number | null>(null)
  const [total, setTotal] = useState(0)
  const [finished, setFinished] = useState(false)
  const index = useMotionValue(0)
  const smooth = useSpring(index, spring.responsive)
  const driver = reduced ? index : smooth
  const length = route.lengths[route.lengths.length - 1] ?? 0
  const rest = useTransform(() => length - travelled(route, driver.get()))
  const markerX = useTransform(() => pointAt(route, travelled(route, driver.get())).x)
  const markerY = useTransform(() => pointAt(route, travelled(route, driver.get())).y)
  const current = activeId ?? reading

  // Measure where the line has to pass. CSS places one node per row, so indentation stays a style decision.
  useLayoutEffect(() => {
    const host = list.current
    if (!host) return
    const measure = () => {
      const nodes = [...host.querySelectorAll<HTMLElement>('[data-node]')].map((node) => {
        let x = 0
        let y = 0
        for (let at: HTMLElement | null = node; at && at !== host; at = at.offsetParent as HTMLElement | null) {
          x += at.offsetLeft
          y += at.offsetTop
        }
        return { x, y }
      })
      setRoute(routeThrough(nodes))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [items])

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
    scroller.addEventListener('pointerdown', release, { passive: true })
    scroller.addEventListener('keydown', release)
    window.addEventListener('resize', schedule)
    const ro = new ResizeObserver(schedule)
    ro.observe(target ?? document.body)
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', schedule)
      scroller.removeEventListener('wheel', release)
      scroller.removeEventListener('touchmove', release)
      scroller.removeEventListener('pointerdown', release)
      scroller.removeEventListener('keydown', release)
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
  const name = title || label
  const d = route.points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ')
  return (
    <nav data-house="" aria-label={name} className={cx(s.toc, className)} style={style}>
      {(title || showTimeLeft) && (
        <div className={s.top}>
          {title && <p className={s.title}>{title}</p>}
          {showTimeLeft && left !== null && (
            <span className={s.time}>
              <AnimatePresence initial={false} mode="popLayout">
                {finished ? (
                  <motion.span key="done" className={s.finished} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.press}>
                    <Check size={iconSize.sm} aria-hidden="true" />
                    Finished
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
      )}
      <div ref={list} className={s.list}>
        <GlideHighlight hover={`.${s.link}`} className={s.hover} />
        <svg className={s.line} aria-hidden="true">
          <path d={d} className={s.track} />
          <motion.path d={d} className={s.fill} strokeDasharray={`${length} ${length + 4}`} style={{ strokeDashoffset: rest }} />
        </svg>
        <motion.span className={s.marker} aria-hidden="true" style={{ x: markerX, y: markerY }} />
        <ol className={s.items} onKeyDown={onKey}>
          {items.map((item, i) => (
            <li key={item.id}>
              <a
                ref={(n) => {
                  links.current[i] = n
                }}
                href={`#${item.id}`}
                className={s.link}
                data-state={i < activeIndex ? 'read' : i === activeIndex ? 'current' : 'next'}
                data-level={item.level ?? 1}
                aria-current={item.id === current ? 'location' : undefined}
                onClick={(e) => go(e, item.id)}
              >
                <span className={s.node} data-node="" aria-hidden="true" />
                {item.label}
              </a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  )
}

const sampleSections: Section[] = [
  {
    id: 'why',
    title: 'Why we are moving',
    body: 'Invoice runs share one queue with password emails and exports. On the first of the month the queue backs up and sign-in emails arrive minutes late.\n\nThe new setup gives billing its own workers and a retry policy that fits payments.',
  },
  {
    id: 'plan',
    title: 'Rollout plan',
    body: 'We move one job type at a time behind a flag. Each step runs for a full day before the next one starts.\n\nThe old workers stay deployed until the last job type has moved.',
  },
  {
    id: 'dual-write',
    title: 'Writing to both queues',
    level: 2,
    body: 'The producer sends every invoice job to both queues. Only the old workers act on it, while the new ones record what they would have done.\n\nWe compare the two records each morning.',
  },
  {
    id: 'idempotency',
    title: 'Idempotency keys',
    level: 3,
    body: 'Each charge carries a key built from the invoice number and the billing period. A second attempt with the same key returns the first result instead of charging again.',
  },
  {
    id: 'alerts',
    title: 'What we watch',
    body: 'Queue age, failed charges and the gap between the two records are on one dashboard. The on-call engineer is paged when queue age passes five minutes.\n\nSupport gets the same view so they can answer customers without asking us.',
  },
  {
    id: 'rollback',
    title: 'Rolling back',
    level: 2,
    body: 'Turning the flag off sends new jobs to the old queue at once. Jobs already on the new queue finish there, so nothing is charged twice or dropped.\n\nNo deploy is needed to roll back.',
  },
  {
    id: 'after',
    title: 'After the move',
    body: 'We delete the old workers two weeks after the last job type has moved. The flag and the comparison job go with them.\n\nPriya owns the cleanup ticket and will post the date in the platform channel.',
  },
]

const sampleItems: TocProgressItem[] = sampleSections.map((x) => ({ id: x.id, label: x.title, level: x.level ?? 1 }))

/** An article in its own scroll frame with the outline beside it, or above it when narrow. The outline tracks the section in view and counts the minutes left. */
export function ReadingOutline({
  sections = sampleSections,
  heading = 'Moving invoices to their own queue',
  byline = 'Priya Raman, platform team. Sample document',
}: {
  /** Sections of the article, in order. */
  sections?: Section[]
  /** Title of the article. */
  heading?: string
  /** Author line under the title. */
  byline?: string
}) {
  const uid = useId()
  const ids = sections.map((x) => ({ ...x, dom: `${uid}-${x.id}` }))
  const items: TocProgressItem[] = ids.map((x) => ({ id: x.dom, label: x.title, level: x.level ?? 1 }))
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState<string>()
  return (
    <div data-house="" className={s.root}>
      <div className={s.surface}>
        <div className={s.aside}>
          <button type="button" className={s.toggle} aria-expanded={open} aria-controls={`${uid}-outline`} onClick={() => setOpen((value) => !value)}>
            <span className={s.toggleLabel}>On this page</span>
            <span className={s.toggleCurrent}>{items.find((item) => item.id === current)?.label ?? items[0]?.label}</span>
            <ChevronDown size={iconSize.md} aria-hidden="true" />
          </button>
          <div id={`${uid}-outline`} className={s.reveal} data-open={open || undefined} onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); (event.currentTarget.previousElementSibling as HTMLElement | null)?.focus() } }}>
            <div>
              <TocProgress items={items} offset={32} onActiveChange={setCurrent} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </div>
        <article className={s.article} aria-label={heading} tabIndex={0}>
          <h2 className={s.articleTitle}>{heading}</h2>
          <p className={s.byline}>{byline}</p>
          {ids.map((x) => {
            const Tag = (x.level ?? 1) === 1 ? 'h3' : 'h4'
            return (
              <section key={x.id} className={s.section}>
                <Tag id={x.dom} className={s.sectionTitle}>{x.title}</Tag>
                {x.body.split('\n\n').map((p, i) => (
                  <p key={i} className={s.paragraph}>{p}</p>
                ))}
              </section>
            )
          })}
        </article>
      </div>
    </div>
  )
}
