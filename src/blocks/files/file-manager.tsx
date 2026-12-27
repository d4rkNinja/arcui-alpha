'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { File, FileArchive, FileImage, FileSpreadsheet, FileText, FileVideo, Trash2, Upload } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { enter, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { useInterval } from '../../hooks/use-timers'
import { AnimatedList, kit, Meter, Panel } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { InlineEdit } from '../../components/inputs/inline-edit/inline-edit'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { UsageMeter } from '../../components/feedback/usage-meter/usage-meter'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import s from './file-manager.module.css'

export type ManagedFile = { id: string; name: string; folder: string; mb: number; progress: number }
const sample: ManagedFile[] = [
  { id: 'brief', name: 'Project brief.pdf', folder: 'Documents', mb: 2, progress: 100 },
  { id: 'budget', name: 'Budget.csv', folder: 'Documents', mb: 1, progress: 100 },
  { id: 'hero', name: 'Hero render.png', folder: 'Media', mb: 38, progress: 100 },
  { id: 'demo', name: 'Demo reel.mp4', folder: 'Media', mb: 120, progress: 100 },
]

const kinds: Array<[RegExp, typeof File]> = [
  [/\.(png|jpe?g|gif|webp|svg|avif)$/i, FileImage],
  [/\.(mp4|mov|webm|avi)$/i, FileVideo],
  [/\.(csv|tsv|xlsx?|numbers)$/i, FileSpreadsheet],
  [/\.(zip|tar|gz|7z)$/i, FileArchive],
  [/\.(pdf|docx?|txt|md|rtf)$/i, FileText],
]
const glyph = (name: string) => kinds.find(([test]) => test.test(name))?.[1] ?? File

/** Folders, search, list or grid view, drop or pick to upload, in place rename, delete with undo and storage use. Each file shows its share of the folder. */
export function FileManager({ initial = sample, limitMb = 500, onUpload }: { initial?: ManagedFile[]; limitMb?: number; onUpload?: (files: File[]) => void }) {
  const [files, setFiles] = useState(initial)
  const [folder, setFolder] = useState('Documents')
  const [view, setView] = useState('list')
  const [order, setOrder] = useState('name')
  const [query, setQuery] = useState('')
  const [removed, setRemoved] = useState<ManagedFile | null>(null)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const folders = [...new Set([...initial.map((f) => f.folder), ...files.map((f) => f.folder)])]
  useInterval(() => setFiles((list) => list.map((f) => (f.progress < 100 ? { ...f, progress: Math.min(100, f.progress + 25) } : f))), files.some((f) => f.progress < 100) ? 300 : null)

  const inFolder = files.filter((f) => f.folder === folder)
  const shown = inFolder
    .filter((f) => f.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (order === 'size' ? b.mb - a.mb : a.name.localeCompare(b.name)))
  const largest = Math.max(1, ...inFolder.map((f) => f.mb))
  const used = (name: string) => files.filter((f) => f.folder === name).reduce((sum, f) => sum + f.mb, 0)

  const upload = (list: File[]) => {
    if (!list.length) return
    const total = files.reduce((sum, f) => sum + f.mb, 0)
    const next = list.map((f, i) => ({ id: `${f.name}-${files.length + i}`, name: f.name, folder, mb: Math.max(1, Math.round(f.size / 1048576)), progress: 0 }))
    if (total + next.reduce((sum, f) => sum + f.mb, 0) > limitMb) return setError('Not enough storage for that upload.')
    setError('')
    setFiles([...files, ...next])
    onUpload?.(list)
  }

  const drag = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setDragging(true)
  }
  const drop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    upload([...event.dataTransfer.files])
  }

  return (
    <Panel title="Files">
      <div className={s.zone} data-dragging={dragging || undefined} onDragEnter={drag} onDragOver={drag} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }} onDrop={drop}>
        <div className={s.bar}>
          <SegmentedControl label="Folder" value={folder} onValueChange={setFolder} options={folders.map((f) => ({ value: f, label: f, accessory: <span className={s.count}>{files.filter((x) => x.folder === f).length}</span> }))} />
          <SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }]} />
          <SegmentedControl label="Sort" value={order} onValueChange={setOrder} options={[{ value: 'name', label: 'Name' }, { value: 'size', label: 'Largest' }]} />
        </div>
        <div className={s.tools}>
          <div className={s.search}><SearchField label="Search files" placeholder="Name of a file" value={query} onValueChange={setQuery} /></div>
          <Button variant="secondary" onClick={() => picker.current?.click()}><Upload size={iconSize.md} aria-hidden="true" />Upload</Button>
          {/* reuse-ok: hidden picker behind Upload; the whole block is already the drop target and owns the file list */}
          <input ref={picker} type="file" multiple className={kit.srOnly} tabIndex={-1} aria-hidden="true" onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = '' }} />
        </div>
        {error && <p role="alert" className={kit.danger}>{error}</p>}
        <LayoutGroup>
          <div className={s.files} data-view={view}>
            <GlideHighlight hover="[data-file]" className={s.glide} />
            <AnimatedList items={shown} getKey={(f) => f.id} label={`${folder} files`} className={s.list}>
              {(file) => {
                const Glyph = glyph(file.name)
                return (
                  <motion.div layout transition={transitions.layout} className={s.file} data-file="">
                    <span className={s.tile} aria-hidden="true"><Glyph size={iconSize.lg} /></span>
                    <span className={s.name}>
                      <InlineEdit label={`Rename ${file.name}`} value={file.name} onSave={(name) => setFiles((list) => list.map((f) => (f.id === file.id ? { ...f, name } : f)))} />
                      {file.progress < 100 ? <Meter label={`Uploading ${file.name}`} value={file.progress} /> : (
                        <span className={s.size}>
                          {file.mb} MB
                          <span className={s.share} aria-hidden="true"><motion.span initial={false} animate={{ scaleX: file.mb / largest }} transition={transitions.spring} /></span>
                        </span>
                      )}
                    </span>
                    <Button size="sm" iconOnly variant="ghost" className={s.remove} aria-label={`Delete ${file.name}`} onClick={() => { setFiles(files.filter((f) => f.id !== file.id)); setRemoved(file) }}>
                      <Trash2 size={iconSize.sm} aria-hidden="true" />
                    </Button>
                  </motion.div>
                )
              }}
            </AnimatedList>
          </div>
        </LayoutGroup>
        {!shown.length && <EmptyState title="No files here" description={query ? 'Try a different search.' : 'Upload a file to fill this folder.'} />}
        <AnimatePresence>
          {dragging && <motion.div className={s.drop} {...enter}><Upload size={iconSize.lg} aria-hidden="true" />Drop to add to {folder}</motion.div>}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {removed && (
          <motion.div key={removed.id} className={s.undo} {...enter}>
            <span role="status">Deleted {removed.name}</span>
            <Button size="sm" variant="soft" onClick={() => { setFiles([...files, removed]); setRemoved(null) }}>Undo</Button>
          </motion.div>
        )}
      </AnimatePresence>
      <UsageMeter label="Storage (MB)" limit={limitMb} segments={folders.map((f) => ({ id: f, label: f, value: used(f) }))} />
    </Panel>
  )
}
