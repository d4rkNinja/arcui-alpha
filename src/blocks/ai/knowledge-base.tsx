'use client'
import { AlertCircle, Check, FileText, Folder, Globe, NotebookText, Upload, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { distance, iconSize } from '../../design-system/tokens/tokens'
import { Fit } from '../../components/kit/fit'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { Slider } from '../../components/inputs/slider/slider'
import { Switch } from '../../components/inputs/switch/switch'
import { Roll, Shimmer } from './agent-approvals-marks'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { Select } from '../../components/inputs/select/select'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { useKeepFocus } from '../../components/ai/sim/sim'
import s from './knowledge-base.module.css'

export type SourceKind = 'pdf' | 'notion' | 'drive' | 'web' | 'file'
export type SourceStatus = 'queued' | 'parse' | 'chunk' | 'embed' | 'index' | 'indexed' | 'failed'

export interface KnowledgeSource {
  id: string
  name: string
  kind: SourceKind
  pages: number
  /** Chunks the source produces. */
  chunks: number
  tokens: number
  status: SourceStatus
  /** Progress inside the current step, 0 to 1. */
  progress?: number
  /** The step a failed source stopped at. */
  failedStep?: 'parse' | 'chunk' | 'embed' | 'index'
  /** Why a source failed. */
  error?: string
  /** A short note such as "Uploaded 3 days ago". */
  note?: string
}

export interface KnowledgeChunk {
  id: string
  sourceId: string
  /** Orders chunks inside a source so neighbours can be shown. */
  index: number
  /** A page such as "p. 3", a heading or a path. */
  location: string
  text: string
}

export interface RetrievedChunk {
  id: string
  sourceId: string
  text: string
  location?: string
  /** Similarity from 0 to 1. */
  similarity: number
  /** Reranker score from 0 to 1. */
  relevance?: number
  before?: string
  after?: string
}

export interface RetrievalSettings {
  chunkSize: number
  overlap: number
  topK: number
  hybrid: boolean
  rerank: boolean
  embeddingModel: string
}

const phases = ['parse', 'chunk', 'embed', 'index'] as const
const phaseLabel = { parse: 'Parse', chunk: 'Chunk', embed: 'Embed', index: 'Index' } as const
const gerund = { parse: 'Parsing', chunk: 'Chunking', embed: 'Embedding', index: 'Indexing' } as const

/** Five sample sources from a support team: three indexed, one stopped and one still embedding. */
export const sampleSources: KnowledgeSource[] = [
  { id: 'refund-policy.pdf', name: 'Refund and billing policy.pdf', kind: 'pdf', pages: 11, chunks: 39, tokens: 17600, status: 'indexed', note: 'Added Monday' },
  { id: 'security.pdf', name: 'Security overview.pdf', kind: 'pdf', pages: 4, chunks: 19, tokens: 8200, status: 'indexed', note: 'Added 9 days ago' },
  { id: 'onboarding', name: 'Team onboarding guide', kind: 'notion', pages: 18, chunks: 62, tokens: 27400, status: 'indexed', note: 'Synced today' },
  { id: 'pricing', name: 'Pricing sheet', kind: 'drive', pages: 7, chunks: 53, tokens: 22100, status: 'failed', failedStep: 'embed', progress: 21 / 53, error: 'Embedding timed out after 21 of 53 chunks.' },
  { id: 'help-center', name: 'help.northwind.example', kind: 'web', pages: 41, chunks: 244, tokens: 96500, status: 'embed', progress: 0.58 },
]

/** The sample corpus the built-in retriever searches. */
export const sampleChunks: KnowledgeChunk[] = [
  { id: 'c1', sourceId: 'refund-policy.pdf', index: 0, location: 'p. 3', text: 'Refunds for duplicate charges are issued the same day and reach the card in 3 to 5 business days.' },
  { id: 'c2', sourceId: 'refund-policy.pdf', index: 1, location: 'p. 5', text: 'Yearly plans can be cancelled within 30 days of renewal for a full refund.' },
  { id: 'c3', sourceId: 'refund-policy.pdf', index: 2, location: 'p. 9', text: 'Invoices are sent to the billing email on the first day of each period.' },
  { id: 'c4', sourceId: 'security.pdf', index: 0, location: 'p. 2', text: 'Customer data is encrypted at rest and in transit, and backups are kept for 35 days.' },
  { id: 'c5', sourceId: 'security.pdf', index: 1, location: 'p. 4', text: 'Single sign on is available on the Team plan and above.' },
  { id: 'c6', sourceId: 'security.pdf', index: 2, location: 'p. 5', text: 'Access to production systems is reviewed every quarter.' },
  { id: 'c7', sourceId: 'onboarding', index: 0, location: 'First week', text: 'New members are invited by a workspace owner and choose a role on first sign in.' },
  { id: 'c8', sourceId: 'onboarding', index: 1, location: 'Roles', text: 'Admins manage billing and members. Editors create projects. Viewers can only read.' },
  { id: 'c9', sourceId: 'onboarding', index: 2, location: 'Seats', text: 'Adding a member adds a seat, billed pro rata on the next invoice.' },
  { id: 'c10', sourceId: 'help-center', index: 0, location: '/help/export', text: 'Export every project as CSV or JSON from Settings. Large exports arrive by email.' },
  { id: 'c11', sourceId: 'help-center', index: 1, location: '/help/cancel', text: 'After a plan ends, your data is kept for 30 days before it is deleted.' },
]

const sampleSuggestions: Record<string, string> = {
  'refund-policy.pdf': 'How long do refunds take?',
  'security.pdf': 'Is single sign on included?',
  'onboarding': 'What can a viewer do?',
  'help-center': 'Is data kept after cancelling?',
}

const defaultModels = [
  { value: 'plain-v2', label: 'General embed v2' },
  { value: 'plain-v3', label: 'General embed v3' },
  { value: 'multilingual-v1', label: 'Multilingual embed v1' },
  { value: 'compact-v1', label: 'Compact embed v1' },
]

const stop = new Set(['the', 'and', 'for', 'how', 'what', 'does', 'with', 'you', 'your', 'can', 'who', 'why'])
const words = (query: string) => query.toLowerCase().split(/\W+/).filter((w) => w.length > 2 && !stop.has(w)).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w))

/** Ranks the sample corpus by how many query words each line contains. Kept for tests and quick lookups. */
export const rank = (query: string) => {
  const ws = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2)
  return sampleChunks
    .map((c) => ({ ...c, source: c.sourceId, matched: ws.filter((w) => c.text.toLowerCase().includes(w)) }))
    .filter((c) => c.matched.length)
    .sort((a, b) => b.matched.length - a.matched.length)
}

function localRetrieve(query: string, corpus: KnowledgeChunk[], hybrid: boolean): RetrievedChunk[] {
  const ws = words(query)
  if (!ws.length) return []
  return corpus
    .map((c, i) => {
      const matched = ws.filter((w) => c.text.toLowerCase().includes(w))
      const m = matched.length / ws.length
      const similarity = Math.min(0.97, 0.4 + 0.5 * m + (hybrid ? 0.04 * m : 0) - 0.004 * i)
      const relevance = Math.min(0.98, 0.3 + 0.42 * m + 0.26 * (1 - Math.min(1, c.text.length / 220)))
      const same = corpus.filter((x) => x.sourceId === c.sourceId).sort((a, b) => a.index - b.index)
      const at = same.findIndex((x) => x.id === c.id)
      return { matched: matched.length, item: { id: c.id, sourceId: c.sourceId, text: c.text, location: c.location, similarity, relevance, before: same[at - 1]?.text, after: same[at + 1]?.text } }
    })
    .filter((x) => x.matched > 0)
    .map((x) => x.item)
}

function Highlight({ text, query }: { text: string; query: string }) {
  const ws = words(query).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!ws.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${ws.join('|')})`, 'gi'))
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i} className={s.mark}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))}</>
}

const bigK = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n))
const overall = (src: KnowledgeSource) => {
  if (src.status === 'indexed') return 1
  if (src.status === 'queued') return 0
  const at = phases.indexOf((src.status === 'failed' ? src.failedStep ?? 'embed' : src.status) as (typeof phases)[number])
  return (at + (src.progress ?? 0)) / phases.length
}

const kindIcon = { pdf: FileText, notion: NotebookText, drive: Folder, web: Globe, file: FileText } as const

function Mark({ kind }: { kind: SourceKind }) {
  const Icon = kindIcon[kind]
  return <span className={s.sourceMark} data-kind={kind} aria-hidden="true"><Icon size={iconSize.md} /></span>
}

/** Four segments, one per step. The word beside it says which step is running. */
function Stage({ src, reduced }: { src: KnowledgeSource; reduced: boolean }) {
  const done = overall(src)
  const pct = Math.round(done * 100)
  const stepAt = src.status === 'failed' ? src.failedStep ?? 'embed' : src.status
  const label = src.status === 'indexed' ? 'Indexed' : src.status === 'failed' ? `Stopped at ${stepAt}` : src.status === 'queued' ? 'Queued' : `${phaseLabel[src.status]}, step ${phases.indexOf(src.status) + 1} of 4`
  return (
    <div className={s.stage} data-state={src.status === 'failed' ? 'failed' : 'active'}>
      {/* reuse-ok: four step segments with a red failed state; Progress has no error tone or step segments */}
      <div className={s.track} role="progressbar" aria-label={`${src.name} ingestion`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${label}, ${pct} percent`}>
        {phases.map((p, i) => (
          <span key={p}><motion.i initial={false} animate={{ scaleX: Math.min(1, Math.max(0, done * phases.length - i)) }} transition={reduced ? transitions.instant : transitions.spring} /></span>
        ))}
      </div>
      {src.status !== 'failed' && (
        <span className={s.stageWord}>{src.status === 'queued' ? 'Queued' : src.status === 'indexed' ? 'Indexed' : <><Shimmer>{gerund[src.status]}</Shimmer> <span className={s.pct}>{pct}%</span></>}</span>
      )}
    </div>
  )
}

const addItems: { kind: SourceKind; label: string }[] = [
  { kind: 'pdf', label: 'PDF document' },
  { kind: 'notion', label: 'Wiki page' },
  { kind: 'drive', label: 'Shared drive file' },
  { kind: 'web', label: 'Website crawl' },
]
const sampleFor: Record<SourceKind, Omit<KnowledgeSource, 'id' | 'status'>> = {
  pdf: { name: 'Data processing terms.pdf', kind: 'pdf', pages: 8, chunks: 31, tokens: 12400, note: 'Uploaded just now' },
  notion: { name: 'Release notes', kind: 'notion', pages: 14, chunks: 47, tokens: 20100, note: 'Synced just now' },
  drive: { name: 'Plan comparison', kind: 'drive', pages: 17, chunks: 64, tokens: 26800, note: 'Synced just now' },
  web: { name: 'status.northwind.example', kind: 'web', pages: 36, chunks: 188, tokens: 74300, note: 'Crawled just now' },
  file: { name: 'Upload', kind: 'file', pages: 6, chunks: 22, tokens: 9300, note: 'Uploaded just now' },
}

function Reveal({ open, id, label, children }: { open: boolean; id: string; label?: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} role={label ? 'group' : undefined} aria-label={label} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export interface KnowledgeBaseProps {
  /** Heading of the block. */
  title?: string
  /** The sources to start with. The block simulates their ingestion. */
  sources?: KnowledgeSource[]
  /** Chunks the built-in retriever searches when onQuery is not set. */
  chunks?: KnowledgeChunk[]
  /** Controlled settings. Pair with onSettingsChange. */
  settings?: RetrievalSettings
  /** Starting settings when uncontrolled. */
  defaultSettings?: Partial<RetrievalSettings>
  /** Called on every settings change, including the rerank switch. Overlap is clamped to half the chunk size. */
  onSettingsChange?: (settings: RetrievalSettings) => void
  /** Options for the embedding model select. */
  embeddingModels?: { value: string; label: string }[]
  /** Questions offered before the first search. Defaults to samples for indexed sources. */
  suggestions?: string[]
  /** Runs a retrieval test. Return candidates, ideally more than top k so the reranker can pull one up. Throw to show the error state. */
  onQuery?: (query: string, settings: RetrievalSettings) => Promise<RetrievedChunk[]> | RetrievedChunk[]
  /** Called by the Add source menu and for dropped or picked files. The block also adds a sample source and ingests it. */
  onAddSource?: (request: { kind: SourceKind; file?: File }) => void
  /** Called by Retry on a failed source. */
  onRetrySource?: (id: string) => void
  /** Called by Remove on a source that cannot be retried. */
  onRemoveSource?: (id: string) => void
  /** Called by Re-index after chunk size, overlap or the embedding model changed. */
  onReindex?: (settings: RetrievalSettings) => void
  /** The view shown first. */
  defaultView?: 'sources' | 'retrieval'
  /** Class on the root element. */
  className?: string
}

type View = 'sources' | 'retrieval' | 'tuning'

/** A retrieval knowledge base in one card: add sources and watch them parse, chunk, embed and index, then test a question and see which passages come back and why. Simulated with sample data. */
export function KnowledgeBase({ title = 'Support knowledge base', sources: initial = sampleSources, chunks = sampleChunks, settings: controlled, defaultSettings, onSettingsChange, embeddingModels = defaultModels, suggestions, onQuery, onAddSource, onRetrySource, onRemoveSource, onReindex, defaultView = 'sources', className }: KnowledgeBaseProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const hold = useKeepFocus<HTMLElement>()
  const setRoot = useCallback((el: HTMLElement | null) => {
    root.current = el
    hold(el)
  }, [hold])
  const [sources, setSources] = useState(initial)
  const [view, setView] = useState<View>(defaultView)
  const [own, setOwn] = useState<RetrievalSettings>({ chunkSize: 512, overlap: 64, topK: 4, hybrid: true, rerank: false, embeddingModel: 'plain-v2', ...defaultSettings })
  const settings = controlled ?? own
  const [indexed, setIndexed] = useState({ chunkSize: settings.chunkSize, overlap: settings.overlap, embeddingModel: settings.embeddingModel })
  const [query, setQuery] = useState('')
  const [asked, setAsked] = useState('')
  const [phase, setPhase] = useState<'idle' | 'loading' | 'reranking' | 'done' | 'error'>('idle')
  const [candidates, setCandidates] = useState<RetrievedChunk[]>([])
  const [applied, setApplied] = useState(settings.rerank)
  const [openResult, setOpenResult] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [dragging, setDragging] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const seq = useRef(1)
  const timers = useRef<number[]>([])
  const run = useRef(0)
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])

  const working = sources.some((x) => x.status !== 'indexed' && x.status !== 'failed')
  // Pausing holds every source at the chunk it reached.
  const [paused, setPaused] = useState(false)
  useInterval(() => {
    const finished: string[] = []
    const next = sources.map((src): KnowledgeSource => {
      if (src.status === 'indexed' || src.status === 'failed') return src
      if (src.status === 'queued') return { ...src, status: 'parse', progress: 0 }
      const rate = src.status === 'embed' ? 0.02 : 0.2
      const progress = (src.progress ?? 0) + rate
      if (progress < 1) return { ...src, progress }
      const at = phases.indexOf(src.status)
      if (at >= phases.length - 1) { finished.push(src.name); return { ...src, status: 'indexed', progress: undefined, failedStep: undefined } }
      return { ...src, status: phases[at + 1], progress: 0 }
    })
    setSources(next)
    if (finished.length) setNote(`${finished.join(', ')} indexed`)
  }, working && !reduced && !paused ? 220 : null)
  // With reduced motion, finish ingestion in steps without waiting for the animation clock.
  useInterval(() => setSources((list) => list.map((src): KnowledgeSource => (src.status === 'indexed' || src.status === 'failed' ? src : { ...src, status: 'indexed', progress: undefined }))), working && reduced && !paused ? 900 : null)

  const indexedIds = new Set(sources.filter((x) => x.status === 'indexed').map((x) => x.id))
  const corpus = chunks.filter((c) => indexedIds.has(c.sourceId))
  const chunkTotal = sources.filter((x) => x.status === 'indexed').reduce((a, x) => a + x.chunks, 0)
  const indexing = sources.filter((x) => x.status !== 'indexed' && x.status !== 'failed').length
  const modelLabel = (embeddingModels.find((m) => m.value === settings.embeddingModel)?.label ?? settings.embeddingModel)
  const chips = suggestions ?? sources.filter((x) => x.status === 'indexed' && sampleSuggestions[x.id]).map((x) => sampleSuggestions[x.id])

  const update = (patch: Partial<RetrievalSettings>) => {
    const next = { ...settings, ...patch }
    next.overlap = Math.min(next.overlap, Math.floor(next.chunkSize / 2))
    if (!controlled) setOwn(next)
    onSettingsChange?.(next)
    if ('rerank' in patch && phase === 'done') {
      setPhase('reranking')
      setNote(patch.rerank ? 'Reranking the passages' : 'Back to similarity order')
      later(() => { setApplied(Boolean(patch.rerank)); setPhase('done') }, reduced ? 0 : 700)
    } else if ('rerank' in patch) setApplied(Boolean(patch.rerank))
  }
  const stale = settings.chunkSize !== indexed.chunkSize || settings.overlap !== indexed.overlap || settings.embeddingModel !== indexed.embeddingModel
  const reindex = () => {
    onReindex?.(settings)
    setIndexed({ chunkSize: settings.chunkSize, overlap: settings.overlap, embeddingModel: settings.embeddingModel })
    setSources((list) => list.map((x): KnowledgeSource => (x.status === 'indexed' ? { ...x, status: 'parse', progress: 0 } : x)))
    setNote('Re-indexing every source. Search keeps using the current index until each one finishes.')
  }

  const search = async (text: string) => {
    const q = text.trim()
    if (!q) return
    const mine = ++run.current
    setQuery(q)
    setAsked(q)
    setOpenResult(null)
    setError('')
    setPhase('loading')
    setNote(`Searching for ${q}`)
    try {
      const found = onQuery ? await onQuery(q, settings) : await new Promise<RetrievedChunk[]>((resolve) => later(() => resolve(localRetrieve(q, corpus, settings.hybrid)), reduced ? 0 : 600))
      if (mine !== run.current) return
      setCandidates(found)
      setApplied(settings.rerank)
      setPhase('done')
      setNote(`${Math.min(found.length, settings.topK)} passages found`)
    } catch (e) {
      if (mine !== run.current) return
      setError(e instanceof Error ? e.message : 'The search service did not respond.')
      setPhase('error')
    }
  }
  const clearQuery = () => { setQuery(''); setAsked(''); setPhase('idle'); setCandidates([]) }

  const ordered = useMemo(() => [...candidates].sort((a, b) => b.similarity - a.similarity), [candidates])
  const shown = useMemo(() => {
    const base = applied ? [...candidates].sort((a, b) => (b.relevance ?? b.similarity) - (a.relevance ?? a.similarity)) : ordered
    return base.slice(0, settings.topK).map((c, i) => ({ c, i, was: ordered.findIndex((x) => x.id === c.id) }))
  }, [candidates, ordered, applied, settings.topK])
  const sourceName = (id: string) => sources.find((x) => x.id === id)?.name ?? id

  const addSource = (kind: SourceKind, f?: File) => {
    onAddSource?.({ kind, file: f })
    const id = `added-${seq.current++}`
    const ext = f?.name.split('.').pop()?.toLowerCase() ?? ''
    const unsupported = Boolean(f) && !['pdf', 'docx', 'md', 'txt'].includes(ext)
    const base = sampleFor[kind]
    const src: KnowledgeSource = { ...base, id, name: f?.name ?? base.name, kind: f ? 'file' : kind, status: unsupported ? 'failed' : 'queued', failedStep: unsupported ? 'parse' : undefined, error: unsupported ? 'Unsupported file type' : undefined, progress: 0 }
    setSources((list) => [...list, src])
    setView('sources')
    setNote(unsupported ? `${src.name} is not a supported file type` : `${src.name} added. This preview simulates ingestion and keeps files in your browser.`)
  }
  const onFiles = (files: FileList | null) => { if (files) Array.from(files).forEach((f) => addSource('file', f)) }
  const drop = (e: DragEvent) => { e.preventDefault(); setDragging(false); onFiles(e.dataTransfer.files) }
  const retry = (src: KnowledgeSource) => {
    onRetrySource?.(src.id)
    setSources((list) => list.map((x): KnowledgeSource => (x.id === src.id ? { ...x, status: x.failedStep ?? 'embed', error: undefined } : x)))
    setNote(`Retrying ${src.name}`)
  }
  const togglePause = () => {
    setPaused(!paused)
    setNote(paused ? 'Indexing resumed' : 'Indexing paused. Each source keeps the chunks it has.')
  }
  const remove = (src: KnowledgeSource) => { onRemoveSource?.(src.id); setSources((list) => list.filter((x) => x.id !== src.id)); setNote(`Removed ${src.name}`) }

  const failed = sources.filter((x) => x.status === 'failed').length
  const views = [
    { value: 'sources', label: 'Sources', accessory: <span className={s.count}>{sources.length}</span> },
    { value: 'retrieval', label: 'Test retrieval' },
    { value: 'tuning', label: 'Settings' },
  ]
  // Views slide the way their tabs are ordered. The old one leaves as the new one arrives, so the panel is never blank.
  const at = ['sources', 'retrieval', 'tuning'].indexOf(view)
  const [seen, setSeen] = useState({ at, dir: 1 })
  if (seen.at !== at) setSeen({ at, dir: at > seen.at ? 1 : -1 })
  const slide = {
    custom: seen.dir,
    variants: {
      from: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: distance.lg * d }),
      here: { opacity: 1, x: 0 },
      gone: (d: number) => ({ opacity: 0, x: reduced ? 0 : -distance.lg * d, transition: transitions.instant }),
    },
    initial: 'from',
    animate: 'here',
    exit: 'gone',
    transition: reduced ? transitions.instant : transitions.enter,
  }

  return (
    <section ref={setRoot} data-house className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <div className={s.titles}>
          <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
          <p className={s.meta}>
            <span><Roll value={sources.length} /> sources</span>
            <span><Roll value={chunkTotal} /> chunks</span>
            <span>{modelLabel}</span>
          </p>
        </div>
        <div className={s.add}>
          <DropdownMenu
            label="Add source"
            items={[
              ...addItems.map((item) => {
                const Icon = kindIcon[item.kind]
                return { label: item.label, icon: <Icon size={iconSize.md} aria-hidden="true" />, onSelect: () => addSource(item.kind) }
              }),
              { label: 'Upload files', icon: <Upload size={iconSize.md} aria-hidden="true" />, separatorBefore: true, onSelect: () => file.current?.click() },
            ]}
          />
        </div>
      </header>

      <div className={s.bar}>
        <SegmentedControl label="Knowledge base views" value={view} onValueChange={(v) => setView(v as View)} options={views} />
        <span className={s.barState} data-failed={!indexing && failed > 0 || undefined}>
          {indexing > 0 ? (paused ? <span>{indexing} paused</span> : <Shimmer>{`${indexing} indexing`}</Shimmer>) : failed > 0 ? <><AlertCircle size={iconSize.sm} aria-hidden="true" />{failed} failed</> : null}
          {indexing > 0 && <Button type="button" variant="ghost" size="sm" onClick={togglePause}>{paused ? 'Resume' : 'Pause'}</Button>}
        </span>
      </div>

      <Fit className={s.panel}>
        <AnimatePresence mode="popLayout" initial={false} custom={seen.dir}>
          {view === 'sources' && (
            <motion.div key="sources" {...slide}>
              <ul className={s.sources} aria-label="Sources">
                <AnimatePresence initial={false}>
                  {sources.map((src) => {
                    const unsupported = src.status === 'failed' && src.error?.startsWith('Unsupported')
                    const doneChunks = Math.round(src.chunks * (src.progress ?? 0))
                    return (
                      <motion.li key={src.id} className={s.source} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                        <div className={s.sourceRow}>
                          <Mark kind={src.kind} />
                          <div className={s.sourceText}>
                            <span className={s.sourceName} title={src.name}>{src.name}</span>
                            <span className={s.sourceMeta} data-failed={src.status === 'failed' || undefined}>
                              {src.status === 'failed' ? src.error :
                                src.status === 'indexed' ? `${src.pages} pages · ${src.chunks} chunks · ${bigK(src.tokens)} tokens` :
                                src.status === 'queued' ? 'Waiting for a free worker' :
                                src.status === 'embed' ? `${doneChunks} of ${src.chunks} chunks embedded` : `${src.pages} pages`}
                            </span>
                            <AnimatePresence initial={false}>
                              {src.status !== 'indexed' && (
                                <motion.div key="stage" className={s.clip} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                                  <Stage src={src} reduced={reduced} />
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                          <div className={s.sourceEnd}>
                            {src.status === 'indexed' ? (
                              <>
                                <Check size={iconSize.md} className={s.okIcon} role="img" aria-label="Indexed" />
                                <Button type="button" variant="ghost" size="sm" iconOnly className={s.remove} aria-label={`Remove ${src.name}`} onClick={() => remove(src)}><X size={iconSize.md} aria-hidden="true" /></Button>
                              </>
                            ) : src.status === 'failed' ? <Button type="button" variant="secondary" size="sm" onClick={() => (unsupported ? remove(src) : retry(src))}>{unsupported ? 'Remove' : 'Retry'}</Button> : null}
                          </div>
                        </div>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
              <div className={s.drop} data-dragging={dragging} onDragOver={(e) => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={drop}>
                <Upload size={iconSize.md} aria-hidden="true" />
                <p className={s.dropLine}>{dragging ? 'Drop to add' : 'Drop files here or'}</p>
                {!dragging && <Button type="button" variant="ghost" size="sm" onClick={() => file.current?.click()}>Browse</Button>}
                <p className={s.dropHint}>PDF, DOCX, Markdown or TXT. Sample files stay in your browser.</p>
              </div>
            </motion.div>
          )}
          {view === 'retrieval' && (
            <motion.div key="retrieval" className={s.retrieval} {...slide}>
              <form className={s.queryRow} onSubmit={(e) => { e.preventDefault(); void search(query) }}>
                <div className={s.queryField}>
                  <SearchField label="Test a question" value={query} placeholder="Ask your sources a question" onValueChange={(v) => (v ? setQuery(v) : clearQuery())} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); clearQuery() } }} />
                </div>
                <Button variant="primary" size="md" type="submit" disabled={!query.trim()} loading={phase === 'loading'}>Search</Button>
              </form>
              {phase === 'idle' && (chips.length ? <ul className={s.suggestList} aria-label="Questions to try">{chips.map((q) => <li key={q}><Button type="button" variant="secondary" size="sm" onClick={() => void search(q)}>{q}</Button></li>)}</ul> : <p className={s.hint}>Index a source to get suggested questions.</p>)}
              {phase === 'loading' && <div className={s.skeletons} aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} className={s.skeleton} />)}</div>}
              {phase === 'error' && (
                <p className={s.errorText} role="alert"><AlertCircle size={iconSize.sm} aria-hidden="true" />{error}<Button type="button" variant="secondary" size="sm" onClick={() => void search(query)}>Try again</Button></p>
              )}
              {(phase === 'done' || phase === 'reranking') && (
                <>
                  <div className={s.resultHead}>
                    <p className={s.hint}>{shown.length ? `Top ${shown.length} of ${candidates.length} passages` : 'No passage matches that question.'}</p>
                    <span className={s.rerank}>{phase === 'reranking' ? <Shimmer>Reranking</Shimmer> : 'Rerank'}<Switch aria-label="Rerank results" checked={settings.rerank} onCheckedChange={(v) => update({ rerank: v })} /></span>
                  </div>
                  <ul className={s.results} aria-label="Retrieved passages">
                    <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                    {shown.map(({ c, i, was }) => {
                      const score = applied ? c.relevance ?? c.similarity : c.similarity
                      const moved = was - i
                      const isOpen = openResult === c.id
                      return (
                        <motion.li key={c.id} layout={reduced ? false : 'position'} transition={transitions.layout}>
                          {/* reuse-ok: the whole passage (rank, text, score) is one disclosure hit area */}
                          <button type="button" data-glide-row="" className={s.resultButton} aria-expanded={isOpen} aria-controls={`${uid}-${c.id}`} aria-label={`${i + 1}. ${sourceName(c.sourceId)}${c.location ? `, ${c.location}` : ''}. ${applied ? 'Reranker score' : 'Similarity'} ${score.toFixed(2)}${applied && moved ? `. ${moved > 0 ? `Up ${moved}` : `Down ${-moved}`} after reranking, was ${was + 1}` : ''}`} onClick={() => setOpenResult(isOpen ? null : c.id)}>
                            <span className={s.rankNum}>{i + 1}</span>
                            <span className={s.resultBody}>
                              <span className={cx(s.resultText, !isOpen && s.clamp)}><Highlight text={c.text} query={asked} /></span>
                              <span className={s.resultMeta}>{sourceName(c.sourceId)}{c.location ? `, ${c.location}` : ''}</span>
                            </span>
                            <span className={s.scoreCol}>
                              <span className={s.score}><Roll value={score.toFixed(2)} /></span>
                              <span className={s.scoreBar} aria-hidden="true"><motion.span className={s.scoreFill} initial={{ scaleX: 0 }} animate={{ scaleX: score }} transition={reduced ? transitions.instant : transitions.spring} /></span>
                              {applied && moved !== 0 && <span className={s.moved} data-dir={moved > 0 ? 'up' : 'down'}>{moved > 0 ? `Up ${moved}` : `Down ${-moved}`}</span>}
                            </span>
                          </button>
                          <Reveal open={isOpen} id={`${uid}-${c.id}`}>
                            <div className={s.context}>
                              {c.before && <p className={s.neighbour}>{c.before}</p>}
                              <p><Highlight text={c.text} query={asked} /></p>
                              {c.after && <p className={s.neighbour}>{c.after}</p>}
                            </div>
                          </Reveal>
                        </motion.li>
                      )
                    })}
                  </ul>
                </>
              )}
            </motion.div>
          )}
          {view === 'tuning' && (
            <motion.div key="tuning" className={s.tuning} {...slide}>
              <Slider bubble={false} label="Chunk size" value={settings.chunkSize} min={128} max={2048} step={64} onValueChange={(v) => update({ chunkSize: v })} format={(v) => `${v} tokens`} />
              <Slider bubble={false} label="Overlap" value={settings.overlap} min={0} max={Math.floor(settings.chunkSize / 2)} step={16} onValueChange={(v) => update({ overlap: v })} format={(v) => `${v} tokens`} />
              <Slider bubble={false} label="Passages to return" value={settings.topK} min={1} max={8} step={1} onValueChange={(v) => update({ topK: v })} />
              <Switch label="Search by keyword and meaning" checked={settings.hybrid} onCheckedChange={(v) => update({ hybrid: v })} />
              <Switch label="Rerank the passages" checked={settings.rerank} onCheckedChange={(v) => update({ rerank: v })} />
              <Select label="Embedding model" value={settings.embeddingModel} onValueChange={(next) => update({ embeddingModel: next })} options={embeddingModels.map((m) => ({ value: m.value, label: m.label }))} />
              <Reveal open={stale} id={`${uid}-stale`}>
                <div className={s.stale}>
                  <span>Chunking changed. Re-index to apply it.</span>
                  <Button type="button" variant="primary" size="sm" onClick={reindex}>Re-index</Button>
                </div>
              </Reveal>
            </motion.div>
          )}
        </AnimatePresence>
      </Fit>
      {/* reuse-ok: hidden picker shared by the add menu and drop area; FileDropzone has no open() and keeps its own file list */}
      <input ref={file} className={s.srOnly} type="file" multiple accept=".pdf,.docx,.md,.txt" tabIndex={-1} aria-label="Choose files to upload" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
