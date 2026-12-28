'use client'
import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { kit, Panel } from '../../kit/kit'
import { cx } from '../../../utilities/cx'
import s from './virtual-list.module.css'

/** Rows kept mounted above and below the window, so a fast scroll never shows a blank edge. */
const OVERSCAN = 4

/**
 * Fixed row-height virtualisation: renders only what is visible, so 100,000 rows stay smooth. The header can jump to any row,
 * and the footer says where you are.
 */
export function VirtualList({ count = 10000, rowHeight, height = 240, renderRow = (i: number) => `Record ${i + 1}`, label = 'Records', jumpable = true }: {
  count?: number
  /** Row height in pixels. Follows the density token when not set. */
  rowHeight?: number
  height?: number
  renderRow?: (index: number) => ReactNode
  label?: string
  /** Shows the "Go to row" field. */
  jumpable?: boolean
}) {
  const [top, setTop] = useState(0)
  const [measured, setMeasured] = useState(40)
  const [target, setTarget] = useState<number | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLSpanElement>(null)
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

  const start = Math.max(0, Math.floor(top / row) - OVERSCAN)
  const end = Math.min(count, Math.ceil((top + height) / row) + OVERSCAN)
  const first = count ? Math.min(count, Math.floor(top / row) + 1) : 0
  const last = Math.min(count, Math.ceil((top + height) / row))
  const travelled = count * row > height ? Math.min(1, top / (count * row - height)) : 0

  const jump = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number(new FormData(event.currentTarget).get('row'))
    if (!Number.isFinite(value) || value < 1 || !count) return
    const index = Math.min(count, Math.round(value)) - 1
    const next = Math.max(0, index * row - (height - row) / 2)
    setTarget(index)
    setTop(next)
    if (scroller.current) scroller.current.scrollTop = next
  }

  return (
    <Panel
      className={s.panel}
      title={label}
      description={`${count.toLocaleString('en-US')} rows`}
      actions={jumpable && count > 0 ? (
        <form className={s.jump} onSubmit={jump} noValidate>
          <input className={cx(kit.input, s.field)} name="row" type="number" inputMode="numeric" min={1} max={count} placeholder="Go to row" aria-label={`Go to row in ${label}`} />
        </form>
      ) : undefined}
    >
      <span ref={probe} className={s.probe} aria-hidden="true" />
      <div className={s.frame}>
        <div ref={scroller} className={cx(kit.scroll, s.scroller)} tabIndex={0} role="list" aria-label={label} onScroll={(e) => setTop(e.currentTarget.scrollTop)} style={{ height }}>
          <div role="presentation" className={s.track} style={{ height: count * row }}>
            <GlideHighlight className={s.glide} hover="[role=listitem]" selector="[data-target]" />
            {Array.from({ length: end - start }, (_, i) => start + i).map((i) => (
              <div key={i} role="listitem" aria-setsize={count} aria-posinset={i + 1} data-target={target === i || undefined} className={s.row} style={{ top: i * row, height: row }}>{renderRow(i)}</div>
            ))}
          </div>
        </div>
        {count === 0 && <p className={s.empty}>No rows yet</p>}
      </div>
      <div className={s.foot}>
        <span>Rows {first.toLocaleString('en-US')} to {last.toLocaleString('en-US')}</span>
        <span className={s.rail} aria-hidden="true"><span style={{ scale: `${travelled} 1` }} /></span>
      </div>
    </Panel>
  )
}

export { VirtualListDemo } from './virtual-list-demo'
