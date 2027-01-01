'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { collapse } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { iconSize } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter, kit } from '../../kit/kit'
import s from './virtual-list.module.css'

/** Rows kept mounted above and below the window, so a fast scroll never shows a blank edge. */
const OVERSCAN = 4

const fmt = (n: number) => n.toLocaleString('en-US')

/**
 * Fixed row-height virtualisation: renders only what is visible, so 100,000 rows stay smooth. Jump to any row from the header,
 * or drag the position slider under the list to travel through it.
 */
export function VirtualList({ count = 10000, rowHeight, height = 240, renderRow = (i: number) => `Record ${i + 1}`, label = 'Records', jumpable = true, loading = false }: {
  /** Number of rows. */
  count?: number
  /** Row height in pixels. Follows the density token when not set. */
  rowHeight?: number
  /** Height of the scrolling window in pixels. */
  height?: number
  /** Draws one row. Only visible rows are asked for. */
  renderRow?: (index: number) => ReactNode
  /** Title of the card and the name of the list. */
  label?: string
  /** Shows the "Go to row" field. */
  jumpable?: boolean
  /** Shows placeholder rows while the data loads. */
  loading?: boolean
}) {
  const [top, setTop] = useState(0)
  const [measured, setMeasured] = useState(40)
  const [target, setTarget] = useState<number | null>(null)
  const [invalid, setInvalid] = useState(false)
  const reduced = useReducedMotion()
  const scroller = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLSpanElement>(null)
  const titleId = useId()
  const errorId = useId()
  const row = rowHeight ?? measured

  // The density token is a CSS length; a hidden probe turns it into the pixels the maths needs.
  useLayoutEffect(() => {
    const node = probe.current
    if (!node) return
    const read = () => { if (node.offsetHeight) setMeasured(node.offsetHeight) }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Plain text is cut with an ellipsis, since a virtual row cannot grow taller to hold it.
  const line = (content: ReactNode) => typeof content === 'string' || typeof content === 'number' ? <span className={s.text} title={String(content)}>{content}</span> : content
  const reach = Math.max(0, count * row - height)
  const start = Math.max(0, Math.floor(top / row) - OVERSCAN)
  const end = Math.min(count, Math.ceil((top + height) / row) + OVERSCAN)
  const first = count ? Math.min(count, Math.floor(top / row) + 1) : 0
  const last = Math.min(count, Math.ceil((top + height) / row))
  const travelled = reach ? Math.min(1, top / reach) : 0

  const scrollTo = (next: number) => {
    const value = Math.max(0, Math.min(reach, next))
    setTop(value)
    if (scroller.current) scroller.current.scrollTop = value
  }

  const jump = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number(new FormData(event.currentTarget).get('row'))
    if (!Number.isFinite(value) || value < 1 || !count) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    const index = Math.min(count, Math.round(value)) - 1
    setTarget(index)
    scrollTo(index * row - (height - row) / 2)
  }

  return (
    <section className={s.card} aria-labelledby={titleId} aria-busy={loading || undefined}>
      <header className={s.head}>
        <div className={s.titles}>
          <h3 id={titleId} className={s.title}>{label}</h3>
          <p className={s.count}>{loading ? 'Loading rows' : <><InlineCounter value={count} label="Rows" /> {count === 1 ? 'row' : 'rows'}</>}</p>
        </div>
        {jumpable && count > 0 && !loading ? (
          <form className={s.jump} onSubmit={jump} noValidate>
            <input className={cx(kit.input, s.field)} name="row" type="number" inputMode="numeric" min={1} max={count} placeholder="Go to row" aria-label={`Go to row in ${label}`} aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} onChange={() => setInvalid(false)} />
            <Button type="submit" variant="secondary" size="sm" iconOnly aria-label="Go">
              <ArrowRight size={iconSize.md} aria-hidden="true" />
            </Button>
          </form>
        ) : null}
      </header>
      <AnimatePresence initial={false}>
        {invalid ? (
          <motion.div key="error" className={s.clip} {...collapse} {...(reduced ? { initial: false, transition: { duration: 0 } } : null)}>
            <p id={errorId} className={s.error} role="alert">Enter a row from 1 to {fmt(count)}.</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <span ref={probe} className={s.probe} aria-hidden="true" />
      <div className={s.frame}>
        {loading ? (
          <div className={s.skeleton} style={{ height }} aria-hidden="true">
            {Array.from({ length: Math.ceil(height / row) }, (_, i) => <span key={i} style={{ height: row }} />)}
          </div>
        ) : (
          <div ref={scroller} className={cx(kit.scroll, s.scroller)} tabIndex={0} role="list" aria-label={label} data-more-above={top > 1 || undefined} data-more-below={top < reach - 1 || undefined} onScroll={(e) => setTop(e.currentTarget.scrollTop)} style={{ height }}>
            <div role="presentation" className={s.track} style={{ height: count * row }}>
              <GlideHighlight className={s.glide} hover="[role=listitem]" />
              {Array.from({ length: end - start }, (_, i) => start + i).map((i) => (
                <div key={i} role="listitem" aria-setsize={count} aria-posinset={i + 1} data-target={target === i || undefined} className={s.row} style={{ top: i * row, height: row }}>{line(renderRow(i))}</div>
              ))}
            </div>
          </div>
        )}
        {count === 0 && !loading && <p className={s.empty}>No rows yet</p>}
      </div>
      {count > 0 && !loading ? (
        <div className={s.foot}>
          <span className={s.where}>Rows {fmt(first)} to {fmt(last)}</span>
          <input
            type="range"
            className={s.scrub}
            style={{ '--travelled': `${travelled * 100}%` } as CSSProperties}
            min={1}
            max={count}
            value={Math.round(travelled * (count - 1)) + 1}
            disabled={!reach}
            aria-label={`Position in ${label}`}
            aria-valuetext={`Rows ${fmt(first)} to ${fmt(last)} of ${fmt(count)}`}
            onChange={(event) => { setInvalid(false); scrollTo(count > 1 ? ((Number(event.target.value) - 1) / (count - 1)) * reach : 0) }}
          />
        </div>
      ) : null}
    </section>
  )
}

export { VirtualListDemo } from './virtual-list-demo'
