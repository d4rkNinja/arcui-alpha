'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

type Node = { name: string; children?: Node[] }
const org: Node = { name: 'Company', children: [{ name: 'Product team', children: [{ name: 'Editor project', children: [{ name: 'Draft spec' }, { name: 'Review keyboard flow' }] }, { name: 'Billing project', children: [{ name: 'Ana Ruiz' }] }] }, { name: 'Platform team', children: [{ name: 'Registry project', children: [{ name: 'Publish items' }] }] }] }

/** A semantic zoom: fly into teams, projects and tasks, and back out. */
export function OrgZoom({ data = org }: { data?: Node }) {
  const [path, setPath] = useState<Node[]>([])
  const [dir, setDir] = useState(1)
  const here = path[path.length - 1] ?? data
  return (
    <Panel title="Company map">
      <Row wrap><nav aria-label="Zoom level" className={kit.row}>{[data, ...path].map((n, i) => <Button key={n.name} size="sm" variant="ghost" onClick={() => { setDir(-1); setPath(path.slice(0, i)) }}>{n.name}</Button>)}</nav></Row>
      <div style={{ position: 'relative', minHeight: '14rem', overflow: 'hidden' }}>
        <AnimatePresence initial={false} mode="popLayout" custom={dir}>
          <motion.div key={here.name} className={kit.grid} initial={{ opacity: 0, scale: dir > 0 ? 0.6 : 1.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: dir > 0 ? 1.4 : 0.6 }} transition={transitions.layout}>
            {here.children?.map((c) => <button key={c.name} type="button" className={kit.panel} disabled={!c.children} onClick={() => { setDir(1); setPath([...path, c]) }} style={{ textAlign: 'start', cursor: c.children ? 'zoom-in' : 'default', minHeight: '7rem', color: 'var(--foreground)' }}><span className={kit.heading}>{c.name}</span><span className={kit.muted}>{c.children ? `${c.children.length} inside` : 'Leaf item'}</span></button>)}
          </motion.div>
        </AnimatePresence>
      </div>
    </Panel>
  )
}
