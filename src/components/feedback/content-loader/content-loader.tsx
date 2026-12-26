'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { item, list, fade } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { Initials, kit, Panel } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Skeleton } from '../skeleton/skeleton'

const rows = [['Ana Ruiz', 'Approved the budget'], ['Marc Bell', 'Uploaded three files'], ['Ines Okafor', 'Closed the sprint']]

/** Placeholders hand over to real rows one by one, keeping the same geometry. */
export function ContentLoader({ loading, delay = 1400 }: { loading?: boolean; delay?: number }) {
  const [inner, setInner] = useState(true)
  useInterval(() => setInner(false), loading === undefined && inner ? delay : null)
  const busy = loading ?? inner
  return (
    <Panel title="Activity" aria-busy={busy} actions={<Button size="sm" variant="ghost" onClick={() => setInner(true)}>Reload</Button>}>
      <AnimatePresence mode="wait" initial={false}>
        {busy ? (
          <motion.div key="skeleton" className={kit.stack} {...fade}>{rows.map((r) => <div key={r[0]} className={kit.item}><Skeleton loading avatar lines={1} label={`Loading ${r[0]}`} /></div>)}</motion.div>
        ) : (
          <motion.ul key="rows" className={kit.list} variants={list} initial="hidden" animate="shown">
            {rows.map(([name, what]) => (
              <motion.li key={name} variants={item} className={kit.item}><Initials name={name} /><span className={kit.grow}>{name}<span className={kit.muted} style={{ display: 'block' }}>{what}</span></span></motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </Panel>
  )
}
