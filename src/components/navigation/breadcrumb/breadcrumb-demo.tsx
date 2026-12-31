import { ChevronRight, FileText, Folder } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, useSyncExternalStore } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { distance, duration, easing, iconSize, spring } from '../../../design-system/tokens/tokens'
import { Breadcrumb } from './breadcrumb'
import s from './breadcrumb-demo.module.css'

type FileNode = { label: string; kind: 'folder' | 'file'; meta: string }
const tree: Record<string, FileNode[]> = {
  Projects: [
    { label: 'Atlas launch', kind: 'folder', meta: '3 items' },
    { label: 'Brand studio', kind: 'folder', meta: '8 items' },
    { label: 'Research', kind: 'folder', meta: '5 items' },
  ],
  'Atlas launch': [
    { label: 'Website refresh', kind: 'folder', meta: '4 items' },
    { label: 'Press kit', kind: 'file', meta: 'PDF, 2.4 MB' },
    { label: 'Launch plan', kind: 'file', meta: 'Document' },
  ],
  'Website refresh': [
    { label: 'Design review', kind: 'folder', meta: '4 files' },
    { label: 'Wireframes', kind: 'folder', meta: '3 files' },
    { label: 'Launch checklist', kind: 'file', meta: 'Document' },
    { label: 'Copy deck', kind: 'file', meta: 'Edited Monday' },
  ],
  'Design review': [
    { label: 'Motion pass', kind: 'file', meta: 'Edited 9:41' },
    { label: 'Final copy', kind: 'file', meta: 'Edited yesterday' },
    { label: 'Prototype recording', kind: 'file', meta: 'Video, 3:12' },
    { label: 'Measurement notes', kind: 'file', meta: 'Document' },
  ],
}

/* Going deeper arrives from the right, going back up from the left; the old folder clears first. */
const folder = {
  enter: (direction: number) => ({ opacity: 0, x: direction * distance.lg }),
  center: { opacity: 1, x: 0, transition: { x: spring.smooth, opacity: { duration: duration.standard, delay: duration.instant, ease: easing.enter } } },
  exit: (direction: number) => ({ opacity: 0, x: direction * -distance.md, transition: { duration: duration.instant, ease: easing.standard } }),
}

const phone = '(max-width: 420px)'
function watch(notify: () => void) {
  const query = window.matchMedia?.(phone)
  query?.addEventListener('change', notify)
  return () => query?.removeEventListener('change', notify)
}

export function BreadcrumbDemo() {
  // A phone keeps the first and current folder on one line and folds the rest into the menu.
  const narrow = useSyncExternalStore(watch, () => window.matchMedia?.(phone).matches ?? false, () => false)
  const [view, setView] = useState({ path: ['Projects', 'Atlas launch', 'Website refresh', 'Design review'], direction: 1 })
  const { path, direction } = view
  const go = (next: string[]) => setView({ path: next, direction: next.length > path.length ? 1 : -1 })
  const rows = tree[path[path.length - 1]!] ?? []
  return (
    <div className={s.scene}>
      <div className={s.card}>
        <div className={s.path}>
          <Breadcrumb maxItems={narrow ? 2 : 3} items={path.map((label, i) => (i === path.length - 1 ? { label } : { label, onClick: () => go(path.slice(0, i + 1)) }))} />
        </div>
        <div className={s.viewport}>
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <motion.ul key={path.join('/')} custom={direction} variants={folder} initial="enter" animate="center" exit="exit">
              <GlideHighlight hover="li[data-open]" className={s.highlight} />
              {rows.map((node) => {
                const open = node.kind === 'folder' && node.label in tree
                const body = <>
                  {node.kind === 'folder' ? <Folder size={iconSize.md} aria-hidden="true" /> : <FileText size={iconSize.md} aria-hidden="true" />}
                  <span>{node.label}</span><small>{node.meta}</small>
                  <span className={s.go}>{open && <ChevronRight size={iconSize.sm} aria-hidden="true" />}</span>
                </>
                return (
                  <li key={node.label} data-open={open || undefined}>
                    {/* reuse-ok: the whole file row is one hit area */}
                    {open ? <button type="button" className={s.row} onClick={() => go([...path, node.label])}>{body}</button> : <div className={s.row}>{body}</div>}
                  </li>
                )
              })}
            </motion.ul>
          </AnimatePresence>
        </div>
      </div>
      <p className={s.note}>Sample files.</p>
    </div>
  )
}
