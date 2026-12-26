'use client'
import { LayoutGroup, motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const count = 18
const styles: Record<string, (i: number) => React.CSSProperties> = {
  grid: () => ({ width: '4.5rem', height: '4.5rem' }),
  masonry: (i) => ({ width: '4.5rem', height: `${3 + (i % 3) * 1.5}rem` }),
  list: () => ({ width: '100%', height: '1.25rem' }),
  carousel: () => ({ width: '8rem', height: '10rem', flex: 'none' }),
}

/** The same cards flying between grid, masonry, list and carousel arrangements. */
export function GalleryLayouts() {
  const [view, setView] = useState('grid')
  return (
    <Panel title="Gallery" actions={<SegmentedControl label="Layout" value={view} onValueChange={setView} options={Object.keys(styles).map((k) => ({ value: k, label: k }))} />}>
      <LayoutGroup>
        <ul className={kit.scroll} tabIndex={0} aria-label={`${count} cards as ${view}`} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: view === 'carousel' ? 'nowrap' : 'wrap', flexDirection: view === 'list' ? 'column' : 'row', alignItems: 'flex-start', gap: 'var(--space-2)', maxHeight: '22rem' }}>
          {Array.from({ length: count }, (_, i) => <motion.li layout key={i} transition={transitions.layout} style={{ ...styles[view](i), flex: 'none', borderRadius: 'var(--radius-control)', background: `color-mix(in oklab, var(--series-${(i % 4) + 1}) 45%, var(--surface))` }} aria-label={`Card ${i + 1}`} />)}
        </ul>
      </LayoutGroup>
    </Panel>
  )
}
