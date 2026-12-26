'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { AnimatedList, kit, Panel, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'

/** A floating batch action bar that appears with a selection. */
export function SelectionToolbar({ files = ['Brief.pdf', 'Research.doc', 'Mockup.fig', 'Budget.csv'] }: { files?: string[] }) {
  const [rows, setRows] = useState(files)
  const [sel, setSel] = useState<string[]>([])
  const [note, setNote] = useState('')
  const act = (verb: string) => { if (verb !== 'Shared') setRows(rows.filter((r) => !sel.includes(r))); setNote(`${verb} ${sel.length} item${sel.length > 1 ? 's' : ''}`); setSel([]) }
  return (
    <Panel title="Documents" style={{ position: 'relative' }}>
      <AnimatedList items={rows} getKey={(r) => r}>{(r) => <div className={kit.item}><Checkbox aria-label={`Select ${r}`} checked={sel.includes(r)} onCheckedChange={(v) => setSel(v === true ? [...sel, r] : sel.filter((x) => x !== r))} /><span>{r}</span></div>}</AnimatedList>
      <AnimatePresence>
        {sel.length > 0 && (
          <motion.div role="toolbar" aria-label="Batch actions" onKeyDown={(e) => e.key === 'Escape' && setSel([])} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={transitions.spring} className={kit.item} style={{ position: 'sticky', bottom: 0, boxShadow: 'var(--shadow-floating)', flexWrap: 'wrap' }}>
            <span className={kit.grow}><Swap id={sel.length}>{sel.length} selected</Swap></span>
            <Button size="sm" variant="secondary" onClick={() => act('Shared')}>Share</Button><Button size="sm" variant="secondary" onClick={() => act('Archived')}>Archive</Button><Button size="sm" variant="danger" onClick={() => act('Deleted')}>Delete</Button><Button size="sm" variant="ghost" onClick={() => setSel([])}>Clear</Button>
          </motion.div>
        )}
      </AnimatePresence>
      <Row><span role="status" className={kit.muted}>{note}</span>{rows.length < files.length && <Button size="sm" variant="ghost" onClick={() => setRows(files)}>Restore</Button>}</Row>
    </Panel>
  )
}
