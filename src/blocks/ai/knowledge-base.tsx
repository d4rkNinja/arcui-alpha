'use client'
import { AlertCircle, Check, Plus, Upload } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { Slider } from '../../components/inputs/slider/slider'
import { Switch } from '../../components/inputs/switch/switch'
import { Roll, Shimmer } from './agent-approvals-marks'
import { notebookStack, sourceArt } from './knowledge-base-art'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { Select } from '../../components/inputs/select/select'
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
const phaseLabel = { parse: 'Parse', chunk: 'Chunk', embed: 'Vectorise', index: 'Index' } as const
const gerund = { parse: 'Parsing', chunk: 'Chunking', embed: 'Vectorising', index: 'Indexing' } as const

/** Five sample sources from a dye studio: three indexed, one stopped and one still embedding. */
export const sampleSources: KnowledgeSource[] = [
  { id: 'madder-notes.md', name: 'Madder and weld dye notes.pdf', kind: 'pdf', pages: 11, chunks: 39, tokens: 17600, status: 'indexed', note: 'Added last Monday' },
  { id: 'mordant-safety.md', name: 'Mordant handling and safety sheet.pdf', kind: 'pdf', pages: 4, chunks: 19, tokens: 8200, status: 'indexed', note: 'Added 9 days ago' },
  { id: 'fibre-guide.md', name: 'Fibre and yarn weight guide', kind: 'notion', pages: 18, chunks: 62, tokens: 27400, status: 'indexed', note: 'Synced this morning' },
  { id: 'price-list.md', name: 'Wholesale skein price list', kind: 'drive', pages: 7, chunks: 53, tokens: 22100, status: 'failed', failedStep: 'embed', progress: 21 / 53, error: 'Stopped while vectorising, 21 of 53 chunks done. The model did not answer in time.' },
  { id: 'larkspur-help', name: 'help.larkspur-dyeworks.example', kind: 'web', pages: 41, chunks: 244, tokens: 96500, status: 'embed', progress: 0.58 },
]

/** The sample corpus the built-in retriever searches. */
export const sampleChunks: KnowledgeChunk[] = [
  { id: 'c1', sourceId: 'madder-notes.md', index: 0, location: 'p. 3', text: 'Keep the madder bath at a steady temperature of 70 degrees for two hours. Hotter water turns the red brown.' },
  { id: 'c2', sourceId: 'madder-notes.md', index: 1, location: 'p. 5', text: 'Weld gives a clear yellow. Simmer chopped stems for an hour, then strain before adding the wool.' },
  { id: 'c3', sourceId: 'madder-notes.md', index: 2, location: 'p. 9', text: 'Rinse each skein in lukewarm water until it runs clear, then hang it out of direct sun.' },
  { id: 'c4', sourceId: 'mordant-safety.md', index: 0, location: 'p. 2', text: 'Weigh alum on the covered bench and wear a mask. Never weigh it near an open vat.' },
  { id: 'c5', sourceId: 'mordant-safety.md', index: 1, location: 'p. 4', text: 'Used mordant baths are cooled overnight and poured into the labelled waste drum.' },
  { id: 'c6', sourceId: 'mordant-safety.md', index: 2, location: 'p. 5', text: 'Gloves and aprons are washed apart from the studio towels.' },
  { id: 'c7', sourceId: 'fibre-guide.md', index: 0, location: 'Merino', text: 'Merino takes dye quickly and holds a deep colour, so shorten the bath for pale shades.' },
  { id: 'c8', sourceId: 'fibre-guide.md', index: 1, location: 'Weights', text: 'Fingering weight runs about 400 metres to 100 grams. Worsted runs about 200.' },
  { id: 'c9', sourceId: 'fibre-guide.md', index: 2, location: 'Blends', text: 'Silk blends take dye more slowly than the wool in them, so expect a heathered look.' },
  { id: 'c10', sourceId: 'larkspur-help', index: 0, location: '/help/shipping', text: 'Orders over 60 euros ship free. Parcels leave on Tuesdays and Fridays.' },
  { id: 'c11', sourceId: 'larkspur-help', index: 1, location: '/help/colour', text: 'Each dye lot varies a little. Buy enough skeins of one lot for the whole project.' },
]

const sampleSuggestions: Record<string, string> = {
  'madder-notes.md': 'What temperature should a madder bath be?',
  'mordant-safety.md': 'Where do used mordant baths go?',
  'fibre-guide.md': 'How does merino take dye?',
  'larkspur-help': 'When do parcels ship?',
}

const defaultModels = [
  { value: 'plain-v2', label: 'Plain text embed v2' },
  { value: 'plain-v3', label: 'Plain text embed v3' },
  { value: 'multilingual-v1', label: 'Multilingual embed v1' },
  { value: 'compact-v1', label: 'Compact embed v1' },
]

const stop = new Set(['the', 'and', 'for', 'how', 'what', 'does', 'with', 'you', 'your', 'can', 'who', 'why'])
const words = (query: string) => query.toLowerCase().split(/\W+/).filter((w) => w.length > 2 && !stop.has(w))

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

function Mark({ kind }: { kind: SourceKind }) {
  return <span className={s.sourceMark} aria-hidden="true" dangerouslySetInnerHTML={{ __html: sourceArt[kind] }} />
}

/** One continuous track with a notch at each step boundary. The word above it says which step is running. */
function Stage({ src, reduced }: { src: KnowledgeSource; reduced: boolean }) {
  const pct = Math.round(overall(src) * 100)
  const stepAt = src.status === 'failed' ? src.failedStep ?? 'embed' : src.status
  const label = src.status === 'indexed' ? 'Indexed' : src.status === 'failed' ? `Stopped at ${stepAt}` : src.status === 'queued' ? 'Queued' : `${phaseLabel[src.status]}, step ${phases.indexOf(src.status) + 1} of 4`
  return (
    <div className={s.stage} data-state={src.status === 'failed' ? 'failed' : src.status === 'indexed' ? 'done' : 'active'}>
      <span className={s.stageWord}>
        {src.status === 'indexed' ? 'Indexed' : src.status === 'failed' ? `Stopped at ${stepAt}` : src.status === 'queued' ? 'Queued' : <><Shimmer>{gerund[src.status]}</Shimmer> <span className={s.pct}>{pct}%</span></>}
      </span>
      {/* reuse-ok: four notched steps with a red failed state; Progress has no error tone or unlabelled step notches */}
      <div className={s.track} role="progressbar" aria-label={`${src.name} ingestion`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${label}, ${pct} percent`}>
        <motion.span className={s.trackFill} initial={false} animate={{ scaleX: overall(src) }} transition={reduced ? transitions.instant : transitions.spring} />
        <span className={s.notch} aria-hidden="true" />
        <span className={s.notch} aria-hidden="true" />
        <span className={s.notch} aria-hidden="true" />
      </div>
    </div>
  )
}

const addItems: { kind: SourceKind; label: string }[] = [
  { kind: 'pdf', label: 'Recipe sheet (PDF)' },
  { kind: 'notion', label: 'Wiki page' },
  { kind: 'drive', label: 'Shared folder file' },
  { kind: 'web', label: 'Website crawl' },
]
const sampleFor: Record<SourceKind, Omit<KnowledgeSource, 'id' | 'status'>> = {
  pdf: { name: 'Rinse and fixing guide.pdf', kind: 'pdf', pages: 8, chunks: 31, tokens: 12400, note: 'Uploaded just now' },
  notion: { name: 'Spring colourway planner', kind: 'notion', pages: 14, chunks: 47, tokens: 20100, note: 'Synced just now' },
  drive: { name: 'Dye lot register', kind: 'drive', pages: 17, chunks: 64, tokens: 26800, note: 'Synced just now' },
  web: { name: 'shop.larkspur-dyeworks.example', kind: 'web', pages: 36, chunks: 188, tokens: 74300, note: 'Crawled just now' },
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
  /** Called by the Add document strip and for dropped or picked files. The block also adds a sample source and ingests it. */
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

/** A studio notebook the helper can search: add sources, watch each one parse, chunk, embed and index, then test a question and see which passages come back and why. Simulated with sample data. */
export function KnowledgeBase({ title = 'Dye studio notebook', sources: initial = sampleSources, chunks = sampleChunks, settings: controlled, defaultSettings, onSettingsChange, embeddingModels = defaultModels, suggestions, onQuery, onAddSource, onRetrySource, onRemoveSource, onReindex, defaultView = 'sources', className }: KnowledgeBaseProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const [sources, setSources] = useState(initial)
  const [view, setView] = useState<View>(defaultView)
  const [adding, setAdding] = useState(false)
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
  }, working && !reduced ? 220 : null)
  // With reduced motion, finish ingestion in steps without waiting for the animation clock.
  useInterval(() => setSources((list) => list.map((src): KnowledgeSource => (src.status === 'indexed' || src.status === 'failed' ? src : { ...src, status: 'indexed', progress: undefined }))), working && reduced ? 900 : null)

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
  const remove = (src: KnowledgeSource) => { onRemoveSource?.(src.id); setSources((list) => list.filter((x) => x.id !== src.id)); setNote(`Removed ${src.name}`) }

  const views: { id: View; label: string; count?: number }[] = [{ id: 'sources', label: 'Library', count: sources.length }, { id: 'retrieval', label: 'Try a search' }, { id: 'tuning', label: 'Tuning' }]
  const viewKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = views.findIndex((v) => v.id === view)
    const to = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? (at + 1) % views.length : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? (at + views.length - 1) % views.length : e.key === 'Home' ? 0 : e.key === 'End' ? views.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    setView(views[to].id)
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[to]?.focus()
  }
  const onRootKey = (e: KeyboardEvent<HTMLElement>) => {
    if (adding && e.key === 'Escape') { e.preventDefault(); setAdding(false); opener.current?.focus() }
  }

  return (
    <section ref={root} data-house className={cx(s.root, className)} aria-labelledby={`${uid}-title`} onKeyDown={onRootKey}>
      <header className={s.head}>
        <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
        <p className={s.meta}>
          <Roll value={sources.length} /> sources <span aria-hidden="true">/</span> <Roll value={chunkTotal} /> chunks <span aria-hidden="true">/</span> {modelLabel}
        </p>
        <Button variant="secondary" size="sm" ref={opener} type="button" className={s.addButton} aria-expanded={adding} aria-controls={`${uid}-add`} onClick={() => setAdding((v) => !v)}><Plus aria-hidden="true" />Add document</Button>
      </header>
      <Reveal open={adding} id={`${uid}-add`} label="Add a document">
        <div className={s.addStrip}>
          {addItems.map((item) => (
            <Button key={item.kind} type="button" variant="secondary" size="sm" className={s.addChoice} onClick={() => { addSource(item.kind); setAdding(false) }}>
              <Mark kind={item.kind} />{item.label}
            </Button>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => { file.current?.click(); setAdding(false) }}><Upload size={iconSize.md} aria-hidden="true" />Upload from this computer</Button>
        </div>
      </Reveal>

      <div className={s.body}>
        <div className={s.rail}>
          {/* reuse-ok: vertical tab rail that turns horizontal when narrow; Tabs only lays its list out in a row */}
          <div className={s.tabs} role="tablist" aria-label="Notebook views" aria-orientation="vertical">
            <ElasticIndicator selector='[aria-selected="true"]' className={s.tabBg} />
            {views.map((t) => (
              // reuse-ok: vertical tab rail that turns horizontal when narrow; Tabs only lays its list out in a row
              <button key={t.id} type="button" role="tab" id={`${uid}-tab-${t.id}`} aria-selected={view === t.id} aria-controls={`${uid}-panel`} tabIndex={view === t.id ? 0 : -1} className={s.tab} onClick={() => setView(t.id)} onKeyDown={viewKey}>
                <span className={s.tabLabel}>{t.label}{t.count !== undefined && <span className={s.tabCount}> <Roll value={t.count} /></span>}</span>
              </button>
            ))}
          </div>
          <AnimatePresence initial={false}>
            {indexing > 0 && (
              <motion.span key="indexing" className={s.indexing} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}><span className={s.spin} aria-hidden="true" />{indexing} still indexing</motion.span>
            )}
          </AnimatePresence>
        </div>

        <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${view}`} className={s.panel}>
          <AnimatePresence mode="wait" initial={false}>
            {view === 'sources' && (
              <motion.div key="sources" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                <ul className={s.sources}>
                  <AnimatePresence initial={false}>
                    {sources.map((src) => {
                      const unsupported = src.status === 'failed' && src.error?.startsWith('Unsupported')
                      const doneChunks = Math.round(src.chunks * (src.progress ?? 0))
                      return (
                        <motion.li key={src.id} className={s.source} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                          <div className={s.sourceRow}>
                            <div className={s.sourceText}>
                              <span className={s.sourceName} title={src.name}><Mark kind={src.kind} />{src.name}</span>
                              <span className={s.metaSlot}>
                                <motion.span key={src.status} className={s.sourceMeta} data-failed={src.status === 'failed'} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                                  {src.status === 'failed' ? <><AlertCircle aria-hidden="true" />{src.error}</> :
                                    src.status === 'indexed' ? `${src.pages} pages, ${src.chunks} chunks, ${bigK(src.tokens)} tokens${src.note ? `, ${src.note}` : ''}` :
                                    src.status === 'queued' ? 'Waiting for a free worker' :
                                    src.status === 'embed' ? `${doneChunks} of ${src.chunks} chunks embedded` : `${src.pages} pages in this source`}
                                </motion.span>
                              </span>
                              <Stage src={src} reduced={reduced} />
                            </div>
                            <div className={s.sourceEnd}>
                              {src.status === 'indexed' ? <Check className={s.okIcon} aria-label="Indexed" /> :
                                src.status === 'failed' ? <Button type="button" variant="secondary" size="xs" className={s.retry} onClick={() => (unsupported ? remove(src) : retry(src))}>{unsupported ? 'Remove' : 'Retry'}</Button> : null}
                            </div>
                          </div>
                        </motion.li>
                      )
                    })}
                  </AnimatePresence>
                </ul>
                <div className={s.drop} data-dragging={dragging} onDragOver={(e) => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={drop}>
                  <Upload className={s.dropIcon} aria-hidden="true" />
                  <div className={s.dropText}>
                    <p className={s.dropLine}>Release files onto this strip, or <Button type="button" variant="secondary" size="xs" onClick={() => file.current?.click()}>choose from disk</Button></p>
                    <p className={s.dropHint}>Accepts .pdf, .docx, .md and .txt. Files in this preview never leave your browser.</p>
                  </div>
                </div>
              </motion.div>
            )}
            {view === 'retrieval' && (
              <motion.div key="retrieval" className={s.retrieval} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                <form className={s.queryRow} onSubmit={(e) => { e.preventDefault(); void search(query) }}>
                  <div className={s.queryField}>
                    <SearchField label="Test a question" value={query} placeholder="Ask something the helper should know" onValueChange={(v) => (v ? setQuery(v) : clearQuery())} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); clearQuery() } }} />
                  </div>
                  <Button variant="primary" size="md" type="submit" className={s.primary} disabled={!query.trim()}>Search</Button>
                </form>
                {phase === 'idle' && (
                  <div className={s.suggestions}>
                    <p className={s.hint}>Questions to try</p>
                    {chips.length ? <ul className={s.suggestList}>{chips.map((q) => <li key={q}><Button type="button" variant="secondary" size="xs" className={s.suggestion} onClick={() => void search(q)}>{q}</Button></li>)}</ul> : <p className={s.hint}>Index a source to get suggestions.</p>}
                  </div>
                )}
                {phase === 'loading' && <div className={s.skeletons} aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} className={s.skeleton} />)}</div>}
                {phase === 'error' && <p className={s.errorText} role="alert"><AlertCircle aria-hidden="true" />{error}</p>}
                {(phase === 'done' || phase === 'reranking') && (
                  <>
                    <div className={s.resultHead}>
                      <p className={s.hint}>{shown.length ? `Top ${shown.length} of ${candidates.length} candidates` : 'No passage matches that question.'}</p>
                      <span className={s.rerank}>{phase === 'reranking' ? <Shimmer>Reranking</Shimmer> : 'Rerank'}<Switch aria-label="Rerank results" checked={settings.rerank} onCheckedChange={(v) => update({ rerank: v })} /></span>
                    </div>
                    {!shown.length && <span className={s.emptyArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: notebookStack }} />}
                    <ul className={s.results} aria-label="Retrieved passages">
                      <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                      {shown.map(({ c, i, was }) => {
                        const score = applied ? c.relevance ?? c.similarity : c.similarity
                        const moved = was - i
                        const isOpen = openResult === c.id
                        return (
                          <motion.li key={c.id} layout={reduced ? false : 'position'} className={s.result} transition={transitions.layout}>
                            {/* reuse-ok: the whole passage card (rank, text, score bar) is one disclosure hit area */}
                            <button type="button" data-glide-row="" className={s.resultButton} aria-expanded={isOpen} aria-controls={`${uid}-${c.id}`} aria-label={`${i + 1}. ${sourceName(c.sourceId)}${c.location ? `, ${c.location}` : ''}. ${applied ? 'Reranker score' : 'Similarity'} ${score.toFixed(2)}${applied && moved ? `. ${moved > 0 ? `Up ${moved}` : `Down ${-moved}`} after reranking, was ${was + 1}` : ''}`} onClick={() => setOpenResult(isOpen ? null : c.id)}>
                              <span className={s.rankNum}>{i + 1}</span>
                              <span className={s.resultBody}>
                                <span className={cx(s.resultText, !isOpen && s.clamp)}><Highlight text={c.text} query={asked} /></span>
                                <span className={s.resultMeta}>{sourceName(c.sourceId)}{c.location ? `, ${c.location}` : ''}</span>
                              </span>
                              <span className={s.scoreCol}>
                                <span className={s.score}><Roll value={score.toFixed(2)} /></span>
                                {applied && moved !== 0 && <span className={s.moved} data-dir={moved > 0 ? 'up' : 'down'}>{moved > 0 ? `Up ${moved}` : `Down ${-moved}`}</span>}
                              </span>
                              <span className={s.scoreBar} aria-hidden="true"><motion.span className={s.scoreFill} initial={false} animate={{ scaleX: score }} transition={reduced ? transitions.instant : transitions.spring} /></span>
                            </button>
                            <Reveal open={isOpen} id={`${uid}-${c.id}`}>
                              <div className={s.context}>
                                {c.before && <p className={s.neighbour}>{c.before}</p>}
                                <p className={s.focusChunk}><Highlight text={c.text} query={asked} /></p>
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
              <motion.div key="tuning" className={s.tuning} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                <h4 className={s.tuneTitle}>How the notebook is cut and searched</h4>
                <Slider className={s.slider} bubble={false} label="Chunk size" value={settings.chunkSize} min={128} max={2048} step={64} onValueChange={(v) => update({ chunkSize: v })} format={(v) => `${v} tokens`} />
                <Slider className={s.slider} bubble={false} label="Overlap" value={settings.overlap} min={0} max={Math.floor(settings.chunkSize / 2)} step={16} onValueChange={(v) => update({ overlap: v })} format={(v) => `${v} tokens`} />
                <Slider className={s.slider} bubble={false} label="Passages to return" value={settings.topK} min={1} max={8} step={1} onValueChange={(v) => update({ topK: v })} />
                <div className={s.setRow}><Switch label="Search by keyword and meaning" checked={settings.hybrid} onCheckedChange={(v) => update({ hybrid: v })} /></div>
                <div className={s.setRow}><Switch label="Rerank the passages" checked={settings.rerank} onCheckedChange={(v) => update({ rerank: v })} /></div>
                <div className={s.slider}><Select label="Vector model" value={settings.embeddingModel} onValueChange={(next) => update({ embeddingModel: next })} options={embeddingModels.map((m) => ({ value: m.value, label: m.label }))} /></div>
                {stale && (
                  <div className={s.stale}>
                    <span>The cutting changed. Re-index to apply it.</span>
                    <Button type="button" variant="primary" size="xs" className={s.primarySmall} onClick={reindex}>Re-index</Button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      {/* reuse-ok: hidden picker shared by the add strip and drop strip; FileDropzone has no open() and keeps its own file list */}
      <input ref={file} className={s.srOnly} type="file" multiple accept=".pdf,.docx,.md,.txt" tabIndex={-1} aria-label="Choose files to upload" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
