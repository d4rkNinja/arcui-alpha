'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Spinner, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const doc = [{ field: 'Supplier', text: 'From: Northwind Supplies', value: 'Northwind Supplies' }, { field: 'Invoice number', text: 'Invoice INV-2210', value: 'INV-2210' }, { field: 'Due date', text: 'Payable by 30 April 2026', value: '2026-04-30' }, { field: 'Total', text: 'Amount due: $1,840.00', value: '1840.00' }]

/** Typed fields fill as a document is read; hovering a value lights its source line. */
export function DocumentExtract() {
  const [read, setRead] = useState(0)
  const [focus, setFocus] = useState(-1)
  useInterval(() => setRead(read + 1), read < doc.length ? 600 : null)
  return (
    <Panel title="Extract invoice" actions={<Button size="sm" variant="ghost" onClick={() => setRead(0)}>Read again</Button>}>
      <div className={kit.split}>
        <div className={kit.tile} aria-label="Source document">{doc.map((d, i) => <motion.p key={d.field} animate={{ backgroundColor: focus === i ? 'var(--accent-subtle)' : read === i ? 'var(--surface)' : 'rgba(0,0,0,0)' }} transition={transitions.enter}>{d.text}</motion.p>)}</div>
        <dl className={kit.stack} style={{ margin: 0 }}>{doc.map((d, i) => <div key={d.field} className={kit.item} tabIndex={0} onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(-1)} onFocus={() => setFocus(i)} onBlur={() => setFocus(-1)}><dt className={kit.grow}>{d.field}</dt><dd>{i < read ? <Swap id={d.value}>{d.value}</Swap> : <Spinner label={`Reading ${d.field}`} />}</dd></div>)}</dl>
      </div>
    </Panel>
  )
}
