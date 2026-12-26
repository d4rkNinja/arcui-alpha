'use client'
import { motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { enter } from '../../../design-system/motion/presets'
import { kit, Panel } from '../../kit/kit'

/** Fixed row-height virtualisation: renders only what is visible, so 100,000 rows stay smooth. */
export function VirtualList({ count = 10000, rowHeight = 40, height = 240, renderRow = (i: number) => `Record ${i + 1}`, label = 'Records' }: { count?: number; rowHeight?: number; height?: number; renderRow?: (index: number) => ReactNode; label?: string }) {
  const [top, setTop] = useState(0)
  const start = Math.max(0, Math.floor(top / rowHeight) - 4)
  const end = Math.min(count, Math.ceil((top + height) / rowHeight) + 4)
  return (
    // The list enters once; rows never animate while scrolling.
    <motion.div {...enter}>
    <Panel title={label} description={`${count.toLocaleString('en-US')} rows`}>
      <div className={kit.scroll} tabIndex={0} role="list" aria-label={label} onScroll={(e) => setTop(e.currentTarget.scrollTop)} style={{ height }}>
        <div role="presentation" style={{ height: count * rowHeight, position: 'relative' }}>
          {Array.from({ length: end - start }, (_, i) => start + i).map((i) => (
            <div key={i} role="listitem" aria-setsize={count} aria-posinset={i + 1} className={kit.row} style={{ position: 'absolute', insetInline: 0, top: i * rowHeight, height: rowHeight, borderBottom: 'var(--border-width) solid var(--border)' }}>{renderRow(i)}</div>
          ))}
        </div>
      </div>
    </Panel>
    </motion.div>
  )
}
