'use client'
import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useSpring, useTransform } from 'motion/react'
import { Check } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import s from './reading-outline.module.css'

/** One heading in the table of contents. `id` is the id of the heading element in the article. */
export type TocProgressItem = { id: string; label: string; level?: 1 | 2 | 3 }
/** One section of the sample article. Paragraphs in `body` are separated by a blank line. */
export type Section = { id: string; title: string; body: string; level?: 1 | 2 | 3 }

type ScrollTarget = RefObject<HTMLElement | null> | HTMLElement | null
type Geometry = { d: string; cum: number[]; total: number; height: number; points: { x: number; y: number }[] }

const LANE = 6
const STEP = 12
const laneX = (level: number) => LANE + (level - 1) * STEP

const scrollParent = (el: HTMLElement | null): HTMLElement | null => {
  let node = el?.parentElement ?? null
  while (node) {
    const overflow = getComputedStyle(node).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) return node
    node = node.parentElement
  }
  return null
}

const segmentLength = (d: string, fallback: number) => {
  try {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    const len = path.getTotalLength?.()
    return Number.isFinite(len) && len > 0 ? len : fallback
  } catch {
    return fallback
  }
}

/** A table of contents that reads along with you: a line bends through the headings, fills as you scroll and carries a marker. */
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
  /** Called with the heading id when the marker reaches a new heading. */
  onActiveChange?: (id: string) => void
  /** Called with the heading id when a heading in the list is chosen, before the article scrolls. */
  onNavigate?: (id: string) => void
  /** Reading time of the whole article in minutes. Defaults to an estimate at 230 words a minute. */
  readingTime?: number
  /** Heading above the list and the accessible name of the navigation. Pass an empty string to hide it. */
  title?: string
  /** Shows the minutes left beside the title, ending on Finished. */
  showTimeLeft?: boolean
  /** Accessible name of the navigation when title is empty. */
  label?: string
  /** Class on the root element. Set --toc-accent to recolor the read line and the marker. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const list = useRef<HTMLOListElement>(null)
  const rows = useRef<(HTMLLIElement | null)[]>([])
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const fill = useRef<SVGPathElement>(null)
  const marker = useRef<SVGCircleElement>(null)
  const geom = useRef<Geometry | null>(null)
  const container = useRef<HTMLElement | null>(null)
  const manual = useRef<string | null>(null)
  const [geometry, setGeometry] = useState<Geometry | null>(null)
  const [reading, setReading] = useState(items[0]?.id ?? '')
  const [left, setLeft] = useState<number | null>(null)
  const [total, setTotal] = useState(0)
  const [finished, setFinished] = useState(false)
  const index = useMotionValue(0)
  const smooth = useSpring(index, spring.responsive)
  const driver = reduced ? index : smooth
  const lengthFraction = useTransform(driver, (v) => {
    const g = geom.current
    if (!g || g.total === 0 || g.cum.length < 2) return 0
    const i = clamp(Math.floor(v), 0, g.cum.length - 2)
    const t = clamp(v - i, 0, 1)
    return (g.cum[i] + (g.cum[i + 1] - g.cum[i]) * t) / g.total
  })
  const current = activeId ?? reading

  const place = (fraction: number) => {
    const path = fill.current
    const dot = marker.current
    const g = geom.current
    if (!path || !dot || !g) return
    const at = path.getPointAtLength?.(fraction * g.total)
    if (at) {
      dot.setAttribute('cx', String(at.x))
      dot.setAttribute('cy', String(at.y))
    } else if (g.points[0]) {
      dot.setAttribute('cx', String(g.points[0].x))
      dot.setAttribute('cy', String(g.points[0].y))
    }
  }
  useMotionValueEvent(lengthFraction, 'change', place)

  // Measure rows and rebuild the line whenever the list or its labels resize.
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const build = () => {
      const points = items.map((item, i) => {
        const row = rows.current[i]
        return { x: laneX(item.level ?? 1), y: row ? row.offsetTop + row.offsetHeight / 2 : 0, h: row?.offsetHeight ?? 0 }
      })
      if (points.length === 0) return
      let d = `M ${points[0].x} ${points[0].y}`
      const cum = [0]
      points.slice(1).forEach((p, i) => {
        const a = points[i]
        const q = a.h * 0.3
        const seg =
          a.x === p.x
            ? `M ${a.x} ${a.y} L ${p.x} ${p.y}`
            : `M ${a.x} ${a.y} L ${a.x} ${a.y + q} C ${a.x} ${(a.y + p.y) / 2} ${p.x} ${(a.y + p.y) / 2} ${p.x} ${p.y - q} L ${p.x} ${p.y}`
        d += seg.slice(seg.indexOf('L'))
        cum.push(cum[i] + segmentLength(seg, Math.abs(p.y - a.y) + Math.abs(p.x - a.x)))
      })
      const next = { d, cum, total: cum[cum.length - 1], height: el.offsetHeight, points }
      geom.current = next
      setGeometry(next)
    }
    build()
    const ro = new ResizeObserver(build)
    ro.observe(el)
    return () => ro.disconnect()
  }, [items])
  useEffect(() => {
    place(lengthFraction.get())
  })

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
    const map: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }
    if (!(e.key in map)) return
    e.preventDefault()
    links.current[clamp(map[e.key], 0, items.length - 1)]?.focus()
  }

  const activeIndex = Math.max(0, items.findIndex((i) => i.id === current))
  const name = title || label
  return (
    <nav aria-label={name} className={cx(s.toc, className)} style={style}>
      {(title || showTimeLeft) && (
        <div className={s.head}>
          {title && <h3 className={s.title}>{title}</h3>}
          {showTimeLeft && left !== null && (
            <span className={s.time}>
              <AnimatePresence initial={false} mode="popLayout">
                {finished ? (
                  <motion.span key="done" className={s.finished} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.press}>
                    <Check size={14} aria-hidden="true" />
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
      <div className={s.body} onKeyDown={onKey}>
        <svg className={s.line} width="100%" height={geometry?.height ?? 0} aria-hidden="true">
          {geometry && (
            <>
              <path d={geometry.d} className={s.track} fill="none" />
              <motion.path ref={fill} d={geometry.d} className={s.read} fill="none" style={{ pathLength: lengthFraction }} />
              <circle ref={marker} r="4" className={s.marker} />
            </>
          )}
        </svg>
        <ol ref={list} className={s.list}>
          {items.map((item, i) => (
            <li
              key={item.id}
              ref={(n) => {
                rows.current[i] = n
              }}
              className={s.row}
            >
              <a
                ref={(n) => {
                  links.current[i] = n
                }}
                href={`#${item.id}`}
                className={s.link}
                data-state={i < activeIndex ? 'read' : i === activeIndex ? 'current' : 'next'}
                aria-current={item.id === current ? 'location' : undefined}
                style={{ paddingInlineStart: `calc(var(--space-6) + var(--space-3) * ${(item.level ?? 1) - 1})` }}
                onClick={(e) => go(e, item.id)}
              >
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
    id: 'cold-starts',
    title: 'Cold starts',
    body: 'Checkout waits for a price before opening the payment sheet. That took 38 ms on a warm instance and up to 1.9 seconds on a cold one.\n\nMost delays came just after a deploy or on the first order of the day.',
  },
  {
    id: 'measuring-startup',
    title: 'Measuring startup',
    body: 'We logged when the process started, the runtime was ready, the first import resolved and the first response went out.\n\nSampling every cold request, instead of one in a hundred like the rest of our traces, gave us 40,000 boots in the first three days. That was enough to split the numbers by region, by deploy and by version.',
  },
  {
    id: 'tracing-every-phase',
    title: 'Tracing every phase',
    level: 2,
    body: 'Each boot recorded four timestamps. The gaps between them showed where the time went, and the largest gap was never the one we expected.\n\nRuntime setup took about 120 ms. Importing our own code took the rest.',
  },
  {
    id: 'module-resolution',
    title: 'Module resolution',
    level: 3,
    body: 'Resolving a module meant touching the disk several times. A single import of the pricing package opened 212 files before any of our code ran.',
  },
  {
    id: 'loading-on-demand',
    title: 'Loading on demand',
    body: 'Most requests never need the tax tables, the invoice renderer or the currency converter. We moved each of them behind a dynamic import and loaded them the first time a request asked.\n\nThe first request that needs one pays a few milliseconds. Every other request pays nothing.',
  },
  {
    id: 'splitting-the-bundle',
    title: 'Splitting the bundle',
    level: 2,
    body: 'The server bundle went from one 6 MB file to a core of 410 KB and eleven lazy chunks. Chunks are named by feature, so a slow one points at its owner at once.\n\nWe also stopped shipping source maps in the hot path, which cut another 90 ms from parsing.',
  },
  {
    id: 'results',
    title: 'Results',
    body: 'Median cold start fell from 1.9 seconds to 740 ms, a drop of 61 percent. The slowest one in a hundred fell from 3.4 seconds to 1.3.\n\nWarm requests did not change. That was the point: we paid for the cold path once, in the place it was spent.\n\nThe next step is keeping a small pool of instances ready around deploys, so the first order of the day never meets a cold process at all.',
  },
]

const sampleItems: TocProgressItem[] = sampleSections.map((x) => ({ id: x.id, label: x.title, level: x.level ?? 1 }))

/** An article with a table of contents that tracks the visible section, fills as you read and counts the time left. */
export function ReadingOutline({
  sections = sampleSections,
  heading = 'Cutting cold starts by 61%',
  byline = 'Maya Lindqvist \u00b7 Sep 18, 2026',
}: {
  /** Sections of the article, in order. */
  sections?: Section[]
  /** Title of the article. */
  heading?: string
  /** Author and date under the title. */
  byline?: string
}) {
  const uid = useId()
  const ids = sections.map((x) => ({ ...x, dom: `${uid}-${x.id}` }))
  const items: TocProgressItem[] = ids.map((x) => ({ id: x.dom, label: x.title, level: x.level ?? 1 }))
  return (
    <div className={s.root}>
    <div className={s.demo}>
      <article className={s.article} aria-label={heading} tabIndex={0}>
        <h2 className={s.articleTitle}>{heading}</h2>
        <p className={s.byline}>{byline}</p>
        <hr className={s.rule} />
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
      <aside className={s.aside}>
        <TocProgress items={items} offset={24} />
      </aside>
    </div>
    </div>
  )
}
