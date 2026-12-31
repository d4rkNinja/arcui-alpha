import { AnimatePresence, motion } from 'motion/react'
import { Copy, FileText, FolderInput, Link2, MoreHorizontal, Pin, PinOff, Sheet, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { collapse } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { Button } from '../../actions/button/button'
import { ContextMenu, type ContextMenuItem } from './context-menu'
import s from './context-menu-demo.module.css'

type FileRow = { id: string; name: string; meta: string; kind: 'doc' | 'sheet'; folder: string; pinned?: boolean }
const start: FileRow[] = [
  { id: 'plan', name: 'Launch plan', meta: 'Edited 2 hours ago by Maya', kind: 'doc', folder: 'Product' },
  { id: 'budget', name: 'Q3 budget', meta: 'Edited yesterday by Theo', kind: 'sheet', folder: 'Finance' },
  { id: 'notes', name: 'Interview notes', meta: 'Edited 12 May by Sana', kind: 'doc', folder: 'Research' },
]
const folders = ['Product', 'Finance', 'Research', 'Archive']

export function ContextMenuDemo() {
  const [files, setFiles] = useState(start)
  const [said, setSaid] = useState('')
  const copies = useRef(0)
  const list = useRef<HTMLUListElement>(null)
  const ordered = [...files].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
  const change = (id: string, patch: Partial<FileRow>) => setFiles((all) => all.map((f) => (f.id === id ? { ...f, ...patch } : f)))
  const items = (file: FileRow): ContextMenuItem[] => [
    { id: 'pin', label: file.pinned ? 'Unpin' : 'Pin to top', icon: file.pinned ? <PinOff size={iconSize.sm} /> : <Pin size={iconSize.sm} />, shortcut: 'P', onSelect: () => { change(file.id, { pinned: !file.pinned }); setSaid(`${file.name} ${file.pinned ? 'unpinned' : 'pinned'}`) } },
    { id: 'link', label: 'Copy link', icon: <Link2 size={iconSize.sm} />, onSelect: () => { change(file.id, { meta: 'Link copied' }); setSaid(`Link to ${file.name} copied`) } },
    { id: 'dup', label: 'Duplicate', icon: <Copy size={iconSize.sm} />, shortcut: 'D', onSelect: () => { copies.current += 1; setFiles((all) => all.flatMap((f) => (f.id === file.id ? [f, { ...f, id: `${f.id}-${copies.current}`, name: `${f.name} copy`, meta: 'Just now', pinned: false }] : [f]))); setSaid(`${file.name} duplicated`) } },
    {
      id: 'move', label: 'Move to', icon: <FolderInput size={iconSize.sm} />,
      submenu: folders.map((folder) => ({ id: folder, label: folder, disabled: folder === file.folder, onSelect: () => { change(file.id, { folder, meta: `Moved to ${folder}` }); setSaid(`${file.name} moved to ${folder}`) } })),
    },
    {
      id: 'delete', label: 'Delete', icon: <Trash2 size={iconSize.sm} />, destructive: true, separatorBefore: true,
      onSelect: () => {
        const at = ordered.findIndex((f) => f.id === file.id)
        const neighbour = ordered[at + 1] ?? ordered[at - 1]
        setFiles((all) => all.filter((f) => f.id !== file.id))
        setSaid(`${file.name} deleted`)
        // The row that held focus is leaving, so hand it to its neighbour once the menu has given focus back.
        if (neighbour) setTimeout(() => list.current?.querySelector<HTMLElement>(`[role="group"][aria-label="${neighbour.name}"]`)?.focus(), 0)
      },
    },
  ]
  const changed = files.length !== start.length || files.some((f, i) => f !== start[i])
  return (
    <div className={s.scene}>
      <div className={s.files}>
        <div className={s.head}>
          <div>
            <h3>Project files</h3>
            <p>{`${files.length} ${files.length === 1 ? 'file' : 'files'}`}</p>
          </div>
          {changed && <Button size="sm" variant="ghost" onClick={() => { setFiles(start); setSaid('') }}>Reset</Button>}
        </div>
        <ul ref={list}>
          <GlideHighlight hover="li" className={s.highlight} />
          <AnimatePresence initial={false}>
            {ordered.map((file) => (
              <motion.li key={file.id} layout="position" {...collapse}>
                <ContextMenu title={file.name} label={file.name} items={items(file)}>
                  <div className={s.file}>
                    {file.kind === 'sheet' ? <Sheet size={iconSize.md} aria-hidden="true" /> : <FileText size={iconSize.md} aria-hidden="true" />}
                    <span className={s.text}><span>{file.name}</span><span className={s.quiet}>{file.meta}</span></span>
                    {file.pinned && <Pin size={iconSize.sm} aria-label="Pinned" />}
                    <MoreHorizontal size={iconSize.md} aria-hidden="true" />
                  </div>
                </ContextMenu>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <span className={s.srOnly} role="status">{said}</span>
      </div>
      <p className={s.note}>Sample files. Right-click or press Enter on one.</p>
    </div>
  )
}
