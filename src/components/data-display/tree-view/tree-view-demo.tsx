/** Demo scene: a small repository. Folders open, a file can be picked, and rows reorder among their siblings. */
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FileText } from 'lucide-react'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { fade, transitions } from '../../../design-system/motion/presets'
import { Button } from '../../actions/button/button'
import { TreeView, type TreeNode } from './tree-view'
import s from './tree-view-demo.module.css'

const file = (id: string, label: string, meta?: string): TreeNode => ({ id, label, meta, icon: <FileText size={iconSize.sm} /> })
const files: TreeNode[] = [
  { id: 'src', label: 'src', children: [
    { id: 'app', label: 'app', children: [file('layout', 'layout.tsx'), file('page', 'page.tsx')] },
    { id: 'components', label: 'components', children: [file('btn', 'button.tsx', 'Edited'), file('css', 'button.module.css'), file('grid', 'data-table.tsx', 'New')] },
    { id: 'lib', label: 'lib', children: [file('api', 'api-client.ts'), file('format', 'format.ts')] },
  ] },
  { id: 'public', label: 'public', children: [file('icon', 'favicon.svg')] },
  file('pkg', 'package.json'),
  file('readme', 'README.md'),
]

const details: Record<string, { path: string; size: string; edited: string; by: string }> = {
  btn: { path: 'src/components/button.tsx', size: '2.4 KB', edited: 'Today, 9:41 AM', by: 'Emma Collins' },
  css: { path: 'src/components/button.module.css', size: '1.1 KB', edited: 'Mar 2', by: 'Emma Collins' },
  grid: { path: 'src/components/data-table.tsx', size: '8.7 KB', edited: 'Today, 8:05 AM', by: 'Daniel Kim' },
  layout: { path: 'src/app/layout.tsx', size: '0.9 KB', edited: 'Feb 18', by: 'Ava Mitchell' },
  page: { path: 'src/app/page.tsx', size: '1.8 KB', edited: 'Mar 1', by: 'Ava Mitchell' },
  api: { path: 'src/lib/api-client.ts', size: '3.2 KB', edited: 'Feb 27', by: 'Marcus Johnson' },
  format: { path: 'src/lib/format.ts', size: '0.6 KB', edited: 'Jan 30', by: 'Marcus Johnson' },
  icon: { path: 'public/favicon.svg', size: '0.4 KB', edited: 'Jan 12', by: 'Sofia Ramirez' },
  pkg: { path: 'package.json', size: '1.3 KB', edited: 'Feb 24', by: 'Daniel Kim' },
  readme: { path: 'README.md', size: '2.0 KB', edited: 'Feb 9', by: 'Sofia Ramirez' },
}
const folders = ['src', 'app', 'components', 'lib', 'public']

export function TreeViewDemo() {
  const [nodes, setNodes] = useState(files)
  const [open, setOpen] = useState(['src', 'components'])
  const [picked, setPicked] = useState('btn')
  const detail = details[picked]!
  const allOpen = folders.every((id) => open.includes(id))
  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="atlas-web">
        <header className={s.head}>
          <div className={s.title}>
            <strong>atlas-web</strong>
            <span>Sample repository. Drag to reorder.</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setOpen(allOpen ? [] : folders)}>{allOpen ? 'Collapse all' : 'Expand all'}</Button>
        </header>
        <div className={s.panes}>
          <TreeView bare defaultSelectedId="btn" nodes={nodes} onReorder={setNodes} expandedIds={open} onExpandedChange={setOpen} onSelect={(node) => { if (!node.children) setPicked(node.id) }} aria-label="atlas-web files" />
          <div className={s.file} aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false}>
              {/* The old facts leave at once and the new ones follow, so the two never read on top of each other. */}
              <motion.div key={picked} className={s.facts} initial={fade.initial} animate={fade.animate} exit={{ opacity: 0, transition: transitions.instant }} transition={{ ...fade.transition, delay: duration.instant }}>
                <p className={s.fileName}>{detail.path.split('/').pop()}</p>
                <p className={s.path}>{detail.path}</p>
                <dl>
                  <div><dt>Size</dt><dd>{detail.size}</dd></div>
                  <div><dt>Last edit</dt><dd>{detail.edited}</dd></div>
                  <div><dt>Edited by</dt><dd>{detail.by}</dd></div>
                </dl>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>
    </div>
  )
}
