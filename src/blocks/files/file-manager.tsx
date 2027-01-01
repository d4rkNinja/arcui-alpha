'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { File, FileArchive, FileImage, FileSpreadsheet, FileText, FileVideo, Folder, FolderOpen, Trash2, Upload } from 'lucide-react'
import { useId, useRef, useState, type DragEvent } from 'react'
import { cascade, collapse, draw, enter, page, pop, transitions } from '../../design-system/motion/presets'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { useInterval } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Fit } from '../../components/kit/fit'
import { Button } from '../../components/actions/button/button'
import { Progress } from '../../components/feedback/progress/progress'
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
  { id: 'contract', name: 'Supplier contract.docx', folder: 'Documents', mb: 1, progress: 100 },
  { id: 'hero', name: 'Product photo.png', folder: 'Media', mb: 37, progress: 100 },
  { id: 'demo', name: 'Launch video.mp4', folder: 'Media', mb: 120, progress: 100 },
]

const kinds: Array<[RegExp, typeof File]> = [
  [/\.(png|jpe?g|gif|webp|svg|avif)$/i, FileImage],
  [/\.(mp4|mov|webm|avi)$/i, FileVideo],
  [/\.(csv|tsv|xlsx?|numbers)$/i, FileSpreadsheet],
  [/\.(zip|tar|gz|7z)$/i, FileArchive],
  [/\.(pdf|docx?|txt|md|rtf)$/i, FileText],
]
const glyph = (name: string) => kinds.find(([test]) => test.test(name))?.[1] ?? File
const extension = (name: string) => (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? 'file').toUpperCase()

/** Folders, search, list or grid view, drop or pick to upload with progress, rename in place, delete with undo and storage use. */
export function FileManager({ initial = sample, limitMb = 500, onUpload }: { initial?: ManagedFile[]; limitMb?: number; onUpload?: (files: File[]) => void }) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const [files, setFiles] = useState(initial)
  const [folder, setFolder] = useState(() => initial[0]?.folder ?? 'Documents')
  const [direction, setDirection] = useState<1 | -1>(1)
  const [view, setView] = useState('list')
  const [order, setOrder] = useState('name')
  const [query, setQuery] = useState('')
  const [removed, setRemoved] = useState<ManagedFile | null>(null)
  const [uploaded, setUploaded] = useState<ReadonlySet<string>>(() => new Set())
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const count = useRef(0)
  const folders = [...new Set([folder, ...initial.map((f) => f.folder), ...files.map((f) => f.folder)])].sort()
  const busy = files.filter((f) => f.progress < 100).length
  useInterval(() => setFiles((list) => list.map((f) => (f.progress < 100 ? { ...f, progress: Math.min(100, f.progress + 20) } : f))), busy ? 300 : null)

  const shown = files
    .filter((f) => f.folder === folder && f.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (order === 'size' ? b.mb - a.mb : a.name.localeCompare(b.name)))
  const used = (name: string) => files.filter((f) => f.folder === name).reduce((sum, f) => sum + f.mb, 0)
  const total = files.reduce((sum, f) => sum + f.mb, 0)

  const open = (name: string) => {
    if (name === folder) return
    setDirection(folders.indexOf(name) > folders.indexOf(folder) ? 1 : -1)
    setFolder(name)
  }
  const upload = (list: File[]) => {
    if (!list.length) return
    const next = list.map((f) => ({ id: `${f.name}-${++count.current}`, name: f.name, folder, mb: Math.max(1, Math.round(f.size / 1048576)), progress: 0 }))
    if (total + next.reduce((sum, f) => sum + f.mb, 0) > limitMb) return setError('Not enough storage for that upload. Delete some files and try again.')
    setError('')
    setQuery('')
    setFiles([...files, ...next])
    setUploaded(new Set([...uploaded, ...next.map((f) => f.id)]))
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
  const remove = (file: ManagedFile) => {
    setFiles((list) => list.filter((f) => f.id !== file.id))
    setRemoved(file)
    setError('')
  }
  const restore = (file: ManagedFile) => {
    setFiles((list) => [...list, file])
    open(file.folder)
    setRemoved(null)
  }
  const fold = reduced ? transitions.instant : transitions.collapse
  const move = page(direction)

  return (
    <section
      data-house=""
      className={s.root}
      aria-labelledby={titleId}
      data-dragging={dragging || undefined}
      onDragEnter={drag}
      onDragOver={drag}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }}
      onDrop={drop}
    >
      <header className={s.head}>
        <div className={s.headText}>
          <h2 id={titleId} className={s.title}>Files</h2>
          <p className={s.sub} role="status">{busy ? `Uploading ${busy} ${busy === 1 ? 'file' : 'files'}` : `Drop files anywhere here to add them to ${folder}.`}</p>
        </div>
        <Button onClick={() => picker.current?.click()}><Upload size={iconSize.sm} aria-hidden="true" /> Upload</Button>
        {/* reuse-ok: hidden picker behind Upload; the whole block is already the drop target and owns the file list */}
        <input ref={picker} type="file" multiple className={s.sr} tabIndex={-1} aria-hidden="true" onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = '' }} />
      </header>

      <div className={s.folders} role="group" aria-label="Folder">
        <ElasticIndicator selector='[aria-pressed="true"]' className={s.picked} />
        {folders.map((name) => {
          const current = name === folder
          const amount = files.filter((f) => f.folder === name).length
          const Glyph = current ? FolderOpen : Folder
          return (
            // reuse-ok: a two line folder tile under a travelling selection mark; Button centres a single label
            <button key={name} type="button" className={s.folder} aria-pressed={current} onClick={() => open(name)}>
              <Glyph size={iconSize.lg} aria-hidden="true" />
              <span className={s.folderText}>
                <span className={s.folderName}>{name}</span>{' '}
                <span className={s.meta}>{amount} {amount === 1 ? 'file' : 'files'}, {used(name)} MB</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className={s.tools}>
        <div className={s.search}><SearchField label="Search files" placeholder={`Search in ${folder}`} value={query} onValueChange={setQuery} resultCount={query ? shown.length : undefined} /></div>
        <div className={s.switches}>
          <SegmentedControl label="Sort" value={order} onValueChange={setOrder} options={[{ value: 'name', label: 'Name' }, { value: 'size', label: 'Size' }]} />
          <SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }]} />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {error && (
          <motion.div key="error" className={s.clip} {...collapse} transition={fold}>
            <p role="alert" className={s.error}>{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* A folder slides in from the side it sits on, and the frame follows its height. */}
      <Fit>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={folder} className={s.files} data-view={view} initial={move.initial} animate={move.animate} exit={move.exit} transition={reduced ? transitions.instant : move.transition}>
            <ul className={s.list} aria-label={`${folder} files`} hidden={!shown.length}>
              <GlideHighlight hover="li" className={s.glide} />
              {/* Rows open and close their own height, so neighbours move with them and never overlap. */}
              <AnimatePresence initial={false}>
                {shown.map((file, index) => {
                  const Glyph = glyph(file.name)
                  const loading = file.progress < 100
                  const fresh = !loading && uploaded.has(file.id)
                  return (
                    <motion.li
                      key={file.id}
                      layout={reduced ? false : 'position'}
                      className={s.row}
                      {...(view === 'list' ? collapse : pop)}
                      transition={reduced ? transitions.instant : { ...(view === 'list' ? transitions.collapse : transitions.layout), layout: { ...transitions.layout, delay: cascade(index).delay } }}
                    >
                      <div className={s.file}>
                        <span className={s.tile} data-fresh={fresh || undefined} aria-hidden="true">
                          {fresh ? (
                            <svg width={iconSize.lg} height={iconSize.lg} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <motion.path d="M4 12.5l5 5L20 6.5" {...draw} initial={reduced ? false : draw.initial} />
                            </svg>
                          ) : <Glyph size={iconSize.lg} />}
                        </span>
                        <span className={s.name}>
                          <InlineEdit
                            className={s.rename}
                            variant="body"
                            label={`Rename ${file.name}`}
                            value={file.name}
                            validate={(next) => (!next.trim() ? 'Enter a file name.' : files.some((f) => f.id !== file.id && f.folder === file.folder && f.name === next.trim()) ? 'A file here already has that name.' : null)}
                            onSave={(name) => setFiles((list) => list.map((f) => (f.id === file.id ? { ...f, name } : f)))}
                          />
                          {loading
                            ? <Progress size="sm" aria-label={`Uploading ${file.name}`} value={file.progress} />
                            : <span className={s.meta}>{extension(file.name)} · {file.mb} MB{fresh ? ' · Uploaded' : ''}</span>}
                        </span>
                        <Button size="sm" iconOnly variant="ghost" className={s.remove} aria-label={`Delete ${file.name}`} onClick={() => remove(file)}>
                          <Trash2 size={iconSize.sm} aria-hidden="true" />
                        </Button>
                      </div>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
            {!shown.length && <EmptyState size="compact" title={query ? 'No matching files' : 'This folder is empty'} description={query ? 'Try a different search.' : 'Upload a file or drop one here.'} />}
          </motion.div>
        </AnimatePresence>
      </Fit>

      <AnimatePresence initial={false}>
        {removed && (
          <motion.div key="undo" className={s.clip} {...collapse} transition={fold}>
            <div className={s.undo}>
              <span role="status">Deleted {removed.name}</span>
              <Button size="sm" variant="secondary" onClick={() => restore(removed)}>Undo</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={s.storage}>
        <UsageMeter label="Storage" unit="MB" decimals={0} limit={limitMb} segments={folders.map((f) => ({ id: f, label: f, value: used(f) }))} />
      </div>

      <AnimatePresence>
        {dragging && (
          <motion.div className={s.drop} {...enter}>
            <motion.span className={s.dropIcon} initial={reduced ? false : { y: '40%' }} animate={{ y: 0 }} transition={transitions.gesture}><Upload size={iconSize.xl} aria-hidden="true" /></motion.span>
            Drop to add to {folder}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
