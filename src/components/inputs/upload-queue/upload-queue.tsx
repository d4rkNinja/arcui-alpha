'use client'
export { UploadQueueDemo } from './upload-queue-demo'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, Check, FileText, File as FileIcon, Film, Image as ImageIcon, Music, Pause, Play, Plus, RotateCw, TriangleAlert, Upload, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type CSSProperties, type DragEvent } from 'react'
import { collapse, fade, pop, success, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import s from './upload-queue.module.css'

export type UploadStatus = 'uploading' | 'paused' | 'done' | 'error'

export interface UploadQueueItem {
  /** Stable identifier of the row. */
  id: string
  /** File name shown in the row. */
  name: string
  /** Size in bytes. */
  size: number
  /** Progress from 0 to 1. */
  progress: number
  /** Where the upload is. */
  status: UploadStatus
  /** The browser file, present for rows added by the user. Sample rows have none and are always simulated. */
  file?: File
}

export interface UploadQueueProps {
  /** Rows present on first render. Sample rows are simulated and show the different states. */
  defaultItems?: UploadQueueItem[]
  /** Sends one file. Report progress as a fraction from 0 to 1, stop when the signal aborts, and reject to fail. Without it uploads are simulated. Pausing aborts the signal and resuming starts the file again. */
  onUpload?: (file: File, onProgress: (fraction: number) => void, signal: AbortSignal) => Promise<unknown>
  /** Called with every row whenever a row is added, removed or changes state. */
  onChange?: (items: UploadQueueItem[]) => void
  /** Accepted file types, as in the accept attribute of a file input. */
  accept?: string
  /** Files above this many bytes are turned away with a reason. */
  maxSize?: number
  /** Heading of the queue. */
  title?: string
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

const sampleItems: UploadQueueItem[] = [
  { id: 'sample-1', name: 'Q3 board deck.pdf', size: 4_800_000, progress: 0.42, status: 'uploading' },
  { id: 'sample-2', name: 'Onboarding walkthrough.mp4', size: 48_000_000, progress: 0.18, status: 'paused' },
  { id: 'sample-3', name: 'App icon.png', size: 380_000, progress: 1, status: 'done' },
  { id: 'sample-4', name: 'October export.zip', size: 9_100_000, progress: 0.61, status: 'error' },
]

/** Whether a file matches an accept attribute such as ".pdf,image/*". */
function accepts(file: File, accept: string | undefined) {
  const rules = accept?.split(',').map((rule) => rule.trim().toLowerCase()).filter(Boolean) ?? []
  return !rules.length || rules.some((rule) => rule.startsWith('.') ? file.name.toLowerCase().endsWith(rule) : rule.endsWith('/*') ? file.type.startsWith(rule.slice(0, -1)) : file.type === rule)
}

/** Human readable size. */
function formatSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  return `${(bytes / 1_000_000_000).toFixed(1)} GB`
}

const extensionIcons: Array<[RegExp, typeof FileIcon]> = [
  [/\.(png|jpe?g|gif|webp|svg|avif)$/i, ImageIcon],
  [/\.(mp4|mov|webm|mkv)$/i, Film],
  [/\.(mp3|wav|flac|m4a|ogg)$/i, Music],
  [/\.(zip|rar|7z|tar|gz)$/i, Archive],
  [/\.(pdf|docx?|txt|md|rtf)$/i, FileText],
]

function TypeIcon({ name }: { name: string }) {
  const Icon = extensionIcons.find(([pattern]) => pattern.test(name))?.[1] ?? FileIcon
  return <Icon size={iconSize.lg} aria-hidden="true" />
}

/** The file's progress as a ring around its type icon, which becomes a tick or a warning when the upload settles. */
function Ring({ item }: { item: UploadQueueItem }) {
  const settled = item.status === 'done' || item.status === 'error'
  return (
    <span className={s.ring} data-status={item.status} role="progressbar" aria-label={`Progress of ${item.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(item.progress * 100)}>
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle className={s.ringTrack} cx="22" cy="22" r="20" />
        <circle className={s.ringFill} cx="22" cy="22" r="20" pathLength={1} style={{ strokeDashoffset: 1 - item.progress }} />
      </svg>
      <AnimatePresence initial={false}>
        <motion.span key={settled ? item.status : 'type'} className={s.glyph} {...(settled ? success : fade)}>
          {item.status === 'done' ? <Check size={iconSize.lg} aria-hidden="true" /> : item.status === 'error' ? <TriangleAlert size={iconSize.lg} aria-hidden="true" /> : <TypeIcon name={item.name} />}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

const clamp = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))

function statusText(item: UploadQueueItem) {
  const percent = Math.round(item.progress * 100)
  if (item.status === 'done') return `Uploaded · ${formatSize(item.size)}`
  if (item.status === 'error') return `Failed at ${percent}%`
  if (item.status === 'paused') return `Paused at ${percent}%`
  return `${formatSize(item.size * item.progress)} of ${formatSize(item.size)}`
}

/** Upload list on one surface: drop anywhere to add, a ring of progress per file with pause, retry and remove, and one overall bar. */
export function UploadQueue({
  defaultItems = sampleItems, onUpload, onChange, accept, maxSize, title = 'Uploads', className, style,
}: UploadQueueProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [items, setItems] = useState<UploadQueueItem[]>(defaultItems)
  const [dragging, setDragging] = useState(false)
  const [rejected, setRejected] = useState('')
  const counter = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const controllers = useRef(new Map<string, AbortController>())
  const first = useRef(true)
  const retried = useRef(new Set<string>())
  const serial = useRef(0)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    onChangeRef.current?.(items)
  }, [items])

  useEffect(() => {
    const map = controllers.current
    return () => map.forEach((controller) => controller.abort())
  }, [])

  const patch = useCallback((id: string, change: Partial<UploadQueueItem>) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)))
  }, [])

  const isReal = useCallback((item: UploadQueueItem) => Boolean(onUpload && item.file), [onUpload])

  const start = useCallback((id: string, file: File) => {
    if (!onUpload) return
    controllers.current.get(id)?.abort()
    const controller = new AbortController()
    controllers.current.set(id, controller)
    patch(id, { status: 'uploading', progress: 0 })
    Promise.resolve()
      .then(() => onUpload(file, (fraction) => {
        if (!controller.signal.aborted) patch(id, { progress: clamp(fraction) })
      }, controller.signal))
      .then(() => {
        if (!controller.signal.aborted) patch(id, { status: 'done', progress: 1 })
      })
      .catch(() => {
        if (!controller.signal.aborted) patch(id, { status: 'error' })
      })
  }, [onUpload, patch])

  const addFiles = (files: FileList | File[]) => {
    // A drop bypasses the input's accept attribute, so the same rules are applied here.
    const incoming = Array.from(files)
    const allowed = incoming.filter((file) => accepts(file, accept) && (maxSize === undefined || file.size <= maxSize))
    const turned = incoming.filter((file) => !allowed.includes(file))
    setRejected(!turned.length ? '' : turned.length === 1 ? `${turned[0]!.name} ${accepts(turned[0]!, accept) ? `is larger than ${formatSize(maxSize!)}` : 'is not an accepted file type'}` : `${turned.length} files were not added. Check their type and size.`)
    const added = allowed.map((file): UploadQueueItem => ({
      id: `${uid}-file-${serial.current++}`,
      name: file.name, size: file.size, progress: 0, status: 'uploading', file,
    }))
    if (!added.length) return
    setItems((list) => [...list, ...added])
    added.forEach((item) => {
      if (onUpload && item.file) start(item.id, item.file)
    })
  }

  // Simulated uploads advance on a timer. A file whose name contains "fail" stops at 60% so the retry path can be tried.
  useInterval(() => {
    setItems((list) => list.map((item) => {
      if (item.status !== 'uploading' || isReal(item)) return item
      const next = Math.min(1, item.progress + 0.06)
      if (/fail/i.test(item.name) && !retried.current.has(item.id) && next >= 0.6) return { ...item, progress: 0.6, status: 'error' }
      return next >= 1 ? { ...item, progress: 1, status: 'done' } : { ...item, progress: next }
    }))
  }, items.some((item) => item.status === 'uploading' && !isReal(item)) ? 240 : null)

  const toggle = (item: UploadQueueItem) => {
    if (item.status === 'uploading') {
      if (isReal(item)) controllers.current.get(item.id)?.abort()
      patch(item.id, { status: 'paused' })
    } else if (isReal(item) && item.file) start(item.id, item.file)
    else patch(item.id, { status: 'uploading' })
  }
  const retry = (item: UploadQueueItem) => {
    if (isReal(item) && item.file) start(item.id, item.file)
    else {
      retried.current.add(item.id)
      patch(item.id, { status: 'uploading' })
    }
  }
  const remove = (item: UploadQueueItem) => {
    controllers.current.get(item.id)?.abort()
    controllers.current.delete(item.id)
    setItems((list) => list.filter((entry) => entry.id !== item.id))
  }

  // The pressed button leaves with its row, so focus moves to the neighbouring row, or to the queue itself.
  const keepFocus = (button: HTMLElement) => {
    const row = button.closest('li')
    const next = row?.nextElementSibling ?? row?.previousElementSibling
    const target = next?.querySelector<HTMLElement>('[aria-label^="Remove "]') ?? button.closest('section')
    target?.focus()
  }

  const onInput = (event: ChangeEvent<HTMLInputElement>) => {
    const target = event.currentTarget
    if (target.files) addFiles(target.files)
    target.value = ''
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    counter.current = 0
    setDragging(false)
    addFiles(event.dataTransfer.files)
  }

  const totalSize = items.reduce((sum, item) => sum + item.size, 0)
  const total = totalSize ? items.reduce((sum, item) => sum + item.size * item.progress, 0) / totalSize : 0
  const done = items.filter((item) => item.status === 'done').length
  const failed = items.filter((item) => item.status === 'error').length
  const percent = Math.round(total * 100)
  const summary = `${done} of ${items.length} uploaded${failed ? `, ${failed} failed` : ''}`
  const browse = () => input.current?.click()

  return (
    <section
      className={cx(s.root, className)}
      style={style}
      aria-labelledby={`${uid}-title`}
      data-dragging={dragging || undefined}
      tabIndex={-1}
      onDragEnter={(event) => { event.preventDefault(); counter.current += 1; setDragging(true) }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => { counter.current = Math.max(0, counter.current - 1); if (!counter.current) setDragging(false) }}
      onDrop={onDrop}
    >
      <header className={s.head}>
        <div className={s.heading}>
          <h3 className={s.title} id={`${uid}-title`}>{title}</h3>
          <span className={s.summary} role="status">{items.length ? summary : 'No files yet'}</span>
        </div>
        {items.length > 0 && <Button type="button" size="sm" onClick={browse}><Plus size={iconSize.md} aria-hidden="true" />Add files</Button>}
        <input ref={input} className={s.input} type="file" multiple accept={accept} onChange={onInput} tabIndex={-1} aria-label="Choose files to upload" />
      </header>

      <AnimatePresence initial={false}>
        {items.length > 0 && (
          <motion.div key="total" className={s.clip} {...collapse}>
            <div className={s.total}>
              <AnimatedCounter value={percent} suffix="%" size="md" />
              <div className={s.bar} role="progressbar" aria-label="Total upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <div className={s.fill} style={{ transform: `scaleX(${total})` }} />
              </div>
              <span className={s.totalSize}>{formatSize(totalSize)}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div role="alert">
        <AnimatePresence initial={false}>
          {rejected && (
            <motion.div key="rejected" className={s.clip} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
              <p className={s.rejected}>{rejected}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ul className={s.list} id={`${uid}-list`} aria-label="Files">
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const running = item.status === 'uploading' || item.status === 'paused'
            return (
              <motion.li
                key={item.id}
                className={s.rowWrap}
                initial={reduced ? false : collapse.initial}
                animate={collapse.animate}
                exit={reduced ? { opacity: 0 } : collapse.exit}
                transition={reduced ? transitions.instant : transitions.collapse}
              >
                <div className={s.row}>
                  <Ring item={item} />
                  <div className={s.main}>
                    <span className={s.name} title={item.name}>{item.name}</span>
                    <span className={cx(s.status, item.status === 'error' && s.statusError)}>{statusText(item)}</span>
                  </div>
                  <div className={s.actions}>
                    {running && (
                      <Button type="button" iconOnly size="sm" variant="ghost" onClick={() => toggle(item)} aria-label={`${item.status === 'uploading' ? 'Pause' : 'Resume'} ${item.name}`}>
                        {item.status === 'uploading' ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
                      </Button>
                    )}
                    {item.status === 'error' && (
                      <motion.span {...pop}>
                        <Button type="button" size="sm" variant="secondary" onClick={() => retry(item)} aria-label={`Retry ${item.name}`}>
                          <RotateCw size={iconSize.md} aria-hidden="true" /><span className={s.retryText}>Retry</span>
                        </Button>
                      </motion.span>
                    )}
                    <Button type="button" iconOnly size="sm" variant="ghost" onClick={(event) => { keepFocus(event.currentTarget); remove(item) }} aria-label={`Remove ${item.name}`}>
                      <X size={iconSize.md} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>

      {!items.length && (
        <motion.div className={s.empty} {...fade}>
          <Upload size={iconSize.xl} aria-hidden="true" />
          <p>Drop files here to upload them.</p>
          <Button type="button" size="sm" onClick={browse}><Plus size={iconSize.md} aria-hidden="true" />Add files</Button>
        </motion.div>
      )}

      <AnimatePresence>
        {dragging && (
          <motion.div key="drop" className={s.dropLayer} {...fade}>
            <Upload size={iconSize.xl} aria-hidden="true" />
            <span>Drop to add to the queue</span>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
