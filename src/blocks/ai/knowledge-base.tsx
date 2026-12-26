'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import * as Pop from '@radix-ui/react-popover'
import { AlertCircle, Check, ChevronDown, Plus, Search, SlidersHorizontal, Upload, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Switch } from '../../components/inputs/switch/switch'
import { BrandMark, Roll, Shimmer, type Brand } from './agent-approvals-marks'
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

/** Five sample sources: three indexed, one failed and one still embedding. */
export const sampleSources: KnowledgeSource[] = [
  { id: 'policy.md', name: 'Refund and cancellation policy.pdf', kind: 'pdf', pages: 12, chunks: 45, tokens: 19800, status: 'indexed', note: 'Uploaded 3 days ago' },
  { id: 'soc2.md', name: 'SOC 2 Type II report summary.pdf', kind: 'pdf', pages: 38, chunks: 159, tokens: 71200, status: 'indexed', note: 'Uploaded 5 days ago' },
  { id: 'onboarding.md', name: 'Employee onboarding guide', kind: 'notion', pages: 24, chunks: 82, tokens: 36500, status: 'indexed', note: 'Synced 2h ago' },
  { id: 'questionnaire.md', name: 'Security questionnaire answers', kind: 'drive', pages: 9, chunks: 68, tokens: 28400, status: 'failed', failedStep: 'embed', progress: 41 / 68, error: 'Embedding timed out after 41 of 68 chunks' },
  { id: 'copperline', name: 'help.copperline.dev', kind: 'web', pages: 52, chunks: 296, tokens: 118000, status: 'embed', progress: 209 / 296 },
]

/** The sample corpus the built-in retriever searches. */
export const sampleChunks: KnowledgeChunk[] = [
  { id: 'c1', sourceId: 'policy.md', index: 0, location: 'p. 2', text: 'Refunds are issued within 5 business days of an approved request, back to the original payment method.' },
  { id: 'c2', sourceId: 'policy.md', index: 1, location: 'p. 4', text: 'Annual plans can be cancelled at any time. You keep access until the end of the billing period.' },
  { id: 'c3', sourceId: 'policy.md', index: 2, location: 'p. 5', text: 'Cancellations made within 14 days of purchase qualify for a full refund.' },
  { id: 'c4', sourceId: 'soc2.md', index: 0, location: 'p. 6', text: 'Our SOC 2 Type II report covers security, availability and confidentiality for the last 12 months.' },
  { id: 'c5', sourceId: 'soc2.md', index: 1, location: 'p. 11', text: 'Customer data is encrypted at rest with AES-256 and in transit with TLS 1.2 or later.' },
  { id: 'c6', sourceId: 'soc2.md', index: 2, location: 'p. 19', text: 'Access reviews run every quarter and are signed off by the security lead.' },
  { id: 'c7', sourceId: 'onboarding.md', index: 0, location: 'Welcome', text: 'New hires get laptop access and a buddy on their first day.' },
  { id: 'c8', sourceId: 'onboarding.md', index: 1, location: 'Week one', text: 'Complete the security training and the product tour in your first week.' },
  { id: 'c9', sourceId: 'onboarding.md', index: 2, location: 'Tools', text: 'Request access to the tracker, the wiki and the support console from IT.' },
  { id: 'c10', sourceId: 'copperline', index: 0, location: '/help/password', text: 'To reset a password, choose Forgot password on the sign in page and follow the emailed link.' },
  { id: 'c11', sourceId: 'copperline', index: 1, location: '/help/export', text: 'Export your data as CSV or JSON from the workspace settings.' },
]

const sampleSuggestions: Record<string, string> = {
  'policy.md': 'When are refunds issued?',
  'soc2.md': 'Is customer data encrypted?',
  'onboarding.md': 'What happens in the first week for new hires?',
  copperline: 'How do I reset a password?',
}

const defaultModels = [
  { value: 'general-v2', label: 'General embed v2' },
  { value: 'general-v3', label: 'General embed v3' },
  { value: 'multilingual-v1', label: 'Multilingual embed v1' },
  { value: 'compact-v1', label: 'Compact embed v1' },
]

const stop = new Set(['the', 'and', 'for', 'how', 'what', 'does', 'with', 'you', 'your', 'can', 'who', 'why'])
const words = (query: string) => query.toLowerCase().split(/\W+/).filter((w) => w.length > 2 && !stop.has(w))

/** Ranks the legacy three line corpus by how many query words each line contains. Kept for tests and quick lookups. */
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

const kindBrand: Record<SourceKind, Brand> = { pdf: 'pdf', notion: 'notion', drive: 'drive', web: 'copperline', file: 'pdf' }
const bigK = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n))
const overall = (src: KnowledgeSource) => {
  if (src.status === 'indexed') return 1
  if (src.status === 'queued') return 0
  const at = phases.indexOf((src.status === 'failed' ? src.failedStep ?? 'embed' : src.status) as (typeof phases)[number])
  return (at + (src.progress ?? 0)) / phases.length
}

function Pipeline({ src, reduced }: { src: KnowledgeSource; reduced: boolean }) {
  const label = src.status === 'indexed' ? 'Indexed' : src.status === 'failed' ? `Failed at ${src.failedStep ?? 'embed'}` : src.status === 'queued' ? 'Queued' : `${phaseLabel[src.status]}, step ${phases.indexOf(src.status) + 1} of 4`
  return (
    <div className={s.pipeline} role="progressbar" aria-label={`${src.name} ingestion`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(overall(src) * 100)} aria-valuetext={`${label}, ${Math.round(overall(src) * 100)} percent`}>
      {phases.map((p, i) => {
        const current = src.status === 'failed' ? phases.indexOf(src.failedStep ?? 'embed') : phases.indexOf(src.status as (typeof phases)[number])
        const state = src.status === 'indexed' || (current >= 0 && i < current) ? 'done' : i === current ? (src.status === 'failed' ? 'failed' : 'active') : 'idle'
        const fill = state === 'done' ? 1 : state === 'idle' ? 0 : src.progress ?? 0
        return (
          <span key={p} className={s.seg} data-state={state}>
            <motion.span className={s.segFill} initial={false} animate={{ scaleX: fill }} transition={reduced ? transitions.instant : transitions.spring} />
          </span>
        )
      })}
    </div>
  )
}

const addItems: { kind: SourceKind; label: string; brand: Brand }[] = [
  { kind: 'pdf', label: 'PDF document', brand: 'pdf' },
  { kind: 'notion', label: 'Notion page', brand: 'notion' },
  { kind: 'drive', label: 'Google Drive doc', brand: 'drive' },
  { kind: 'web', label: 'Website crawl', brand: 'web' },
]
const sampleFor: Record<SourceKind, Omit<KnowledgeSource, 'id' | 'status'>> = {
  pdf: { name: 'Pricing and plans.pdf', kind: 'pdf', pages: 8, chunks: 31, tokens: 12400, note: 'Uploaded just now' },
  notion: { name: 'Product roadmap', kind: 'notion', pages: 14, chunks: 47, tokens: 20100, note: 'Synced just now' },
  drive: { name: 'Partner agreement draft', kind: 'drive', pages: 17, chunks: 64, tokens: 26800, note: 'Synced just now' },
  web: { name: 'docs.northwind.dev', kind: 'web', pages: 36, chunks: 188, tokens: 74300, note: 'Crawled just now' },
  file: { name: 'Upload', kind: 'file', pages: 6, chunks: 22, tokens: 9300, note: 'Uploaded just now' },
}

function Reveal({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Slider({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  const id = useId()
  return (
    <div className={s.slider}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{format ? format(value) : value}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  )
}

export interface KnowledgeBaseProps {
  /** Heading at the top of the card. */
  title?: string
  /** The sources to start with. The block simulates their ingestion. */
  sources?: KnowledgeSource[]
  /** Chunks the built-in retriever searches when onQuery is not set. */
  chunks?: KnowledgeChunk[]
  /** Controlled settings. Pair with onSettingsChange. */
  settings?: RetrievalSettings
  /** Starting settings when uncontrolled. */
  defaultSettings?: Partial<RetrievalSettings>
  /** Called on every settings change, including the Rerank switch. Overlap is clamped to half the chunk size. */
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

/** Add sources and watch them parse, chunk, embed and index, then test a question and see which chunks come back and why. Simulated with sample data. */
export function KnowledgeBase({ title = 'Support knowledge base', sources: initial = sampleSources, chunks = sampleChunks, settings: controlled, defaultSettings, onSettingsChange, embeddingModels = defaultModels, suggestions, onQuery, onAddSource, onRetrySource, onRemoveSource, onReindex, defaultView = 'sources', className }: KnowledgeBaseProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [sources, setSources] = useState(initial)
  const [view, setView] = useState(defaultView)
  const [own, setOwn] = useState<RetrievalSettings>({ chunkSize: 512, overlap: 64, topK: 4, hybrid: true, rerank: false, embeddingModel: 'general-v2', ...defaultSettings })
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
      setNote(patch.rerank ? 'Reranking the results' : 'Back to similarity order')
      later(() => { setApplied(Boolean(patch.rerank)); setPhase('done') }, reduced ? 0 : 700)
    } else if ('rerank' in patch) setApplied(Boolean(patch.rerank))
  }
  const stale = settings.chunkSize !== indexed.chunkSize || settings.overlap !== indexed.overlap || settings.embeddingModel !== indexed.embeddingModel
  const reindex = () => {
    onReindex?.(settings)
    setIndexed({ chunkSize: settings.chunkSize, overlap: settings.overlap, embeddingModel: settings.embeddingModel })
    setSources((list) => list.map((x): KnowledgeSource => (x.status === 'indexed' ? { ...x, status: 'parse', progress: 0 } : x)))
    setNote('Re-indexing every source. Search keeps using the current index until each finishes.')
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
      setNote(`${Math.min(found.length, settings.topK)} chunks retrieved`)
    } catch (e) {
      if (mine !== run.current) return
      setError(e instanceof Error ? e.message : 'The retriever did not respond.')
      setPhase('error')
    }
  }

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
    setNote(unsupported ? `${src.name} is not a supported file type` : `${src.name} added. The preview simulates ingestion and keeps files in your browser.`)
  }
  const onFiles = (files: FileList | null) => { if (files) Array.from(files).forEach((f) => addSource('file', f)) }
  const drop = (e: DragEvent) => { e.preventDefault(); setDragging(false); onFiles(e.dataTransfer.files) }
  const retry = (src: KnowledgeSource) => {
    onRetrySource?.(src.id)
    setSources((list) => list.map((x): KnowledgeSource => (x.id === src.id ? { ...x, status: x.failedStep ?? 'embed', error: undefined } : x)))
    setNote(`Retrying ${src.name}`)
  }
  const remove = (src: KnowledgeSource) => { onRemoveSource?.(src.id); setSources((list) => list.filter((x) => x.id !== src.id)); setNote(`Removed ${src.name}`) }

  const tabs: { id: 'sources' | 'retrieval'; label: string; count?: number }[] = [{ id: 'sources', label: 'Sources', count: sources.length }, { id: 'retrieval', label: 'Test retrieval' }]
  const tabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const next = view === 'sources' ? 'retrieval' : 'sources'
    setView(next)
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next === 'sources' ? 0 : 1]?.focus()
  }

  return (
    <section className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <div className={s.headText}>
          <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
          <p className={s.meta}>
            <Roll value={sources.length} /> sources <span aria-hidden="true">•</span> <Roll value={chunkTotal} /> chunks <span aria-hidden="true">•</span> {modelLabel}
          </p>
        </div>
        <div className={s.headActions}>
          <Pop.Root>
            <Pop.Trigger className={s.iconButton} aria-label="Retrieval settings"><SlidersHorizontal aria-hidden="true" /></Pop.Trigger>
            <Pop.Portal>
              <Pop.Content className={s.popover} align="end" sideOffset={8}>
                <p className={s.popTitle}>Retrieval settings</p>
                <Slider label="Chunk size" value={settings.chunkSize} min={128} max={2048} step={64} onChange={(v) => update({ chunkSize: v })} format={(v) => `${v} tokens`} />
                <Slider label="Overlap" value={settings.overlap} min={0} max={Math.floor(settings.chunkSize / 2)} step={16} onChange={(v) => update({ overlap: v })} format={(v) => `${v} tokens`} />
                <Slider label="Top k" value={settings.topK} min={1} max={8} step={1} onChange={(v) => update({ topK: v })} />
                <div className={s.setRow}><Switch label="Hybrid search" checked={settings.hybrid} onCheckedChange={(v) => update({ hybrid: v })} /></div>
                <div className={s.setRow}><Switch label="Reranking" checked={settings.rerank} onCheckedChange={(v) => update({ rerank: v })} /></div>
                <label className={s.selectLabel}>Embedding model
                  <select className={s.select} value={settings.embeddingModel} onChange={(e) => update({ embeddingModel: e.target.value })}>
                    {embeddingModels.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </label>
                {stale && (
                  <div className={s.stale}>
                    <span>Chunking changed. Re-index to apply it.</span>
                    <button type="button" className={s.primarySmall} onClick={reindex}>Re-index</button>
                  </div>
                )}
              </Pop.Content>
            </Pop.Portal>
          </Pop.Root>
          <Menu.Root>
            <Menu.Trigger className={s.addButton}><Plus aria-hidden="true" />Add source<ChevronDown className={s.chevSmall} aria-hidden="true" /></Menu.Trigger>
            <Menu.Portal>
              <Menu.Content className={s.menu} align="end" sideOffset={6}>
                {addItems.map((item) => (
                  <Menu.Item key={item.kind} className={s.menuItem} onSelect={() => addSource(item.kind)}><BrandMark brand={item.brand} />{item.label}</Menu.Item>
                ))}
                <Menu.Separator className={s.menuSep} />
                <Menu.Item className={s.menuItem} onSelect={() => file.current?.click()}><Upload aria-hidden="true" />Upload from computer</Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </header>

      <div className={s.tabRow}>
        <div className={s.tabs} role="tablist" aria-label="Knowledge base views">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" id={`${uid}-tab-${t.id}`} aria-selected={view === t.id} aria-controls={`${uid}-panel`} tabIndex={view === t.id ? 0 : -1} className={s.tab} onClick={() => setView(t.id)} onKeyDown={tabKey}>
              {view === t.id && <motion.span layoutId={`${uid}-tabbg`} className={s.tabBg} transition={reduced ? transitions.instant : transitions.morph} />}
              <span className={s.tabLabel}>{t.label}{t.count !== undefined && <span className={s.tabCount}> <Roll value={t.count} /></span>}</span>
            </button>
          ))}
        </div>
        <AnimatePresence initial={false}>
          {indexing > 0 && (
            <motion.span key="indexing" className={s.indexing} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}><span className={s.spin} aria-hidden="true" />{indexing} indexing</motion.span>
          )}
        </AnimatePresence>
      </div>

      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${view}`} className={s.panel}>
        <AnimatePresence mode="wait" initial={false}>
          {view === 'sources' ? (
            <motion.div key="sources" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              <div className={s.tableHead} aria-hidden="true">
                <span>Source</span>
                <span className={s.stepHead}>{phases.map((p) => <span key={p}>{phaseLabel[p]}</span>)}</span>
                <span />
              </div>
              <ul className={s.sources}>
                <AnimatePresence initial={false}>
                  {sources.map((src) => {
                    const pct = Math.round(overall(src) * 100)
                    const doneChunks = Math.round(src.chunks * (src.progress ?? 0))
                    const unsupported = src.status === 'failed' && src.error?.startsWith('Unsupported')
                    return (
                      <motion.li key={src.id} className={s.source} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                        <div className={s.sourceRow}>
                          <span className={s.sourceMark}><BrandMark brand={kindBrand[src.kind]} size="lg" /></span>
                          <div className={s.sourceText}>
                            <span className={s.sourceName} title={src.name}>{src.name}</span>
                            <AnimatePresence mode="popLayout" initial={false}>
                              <motion.span key={src.status === 'failed' ? 'failed' : src.status === 'indexed' ? 'indexed' : src.status} className={s.sourceMeta} data-failed={src.status === 'failed'} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                                {src.status === 'failed' ? <><AlertCircle aria-hidden="true" />{src.error}</> :
                                  src.status === 'indexed' ? `${src.pages} pages • ${src.chunks} chunks • ${bigK(src.tokens)} tokens${src.note ? ` • ${src.note}` : ''}` :
                                  src.status === 'queued' ? 'Queued' :
                                  <><Shimmer>{src.status === 'embed' ? 'Embedding' : src.status === 'index' ? 'Indexing' : src.status === 'chunk' ? 'Chunking' : 'Parsing'}</Shimmer> • {src.status === 'embed' ? `${doneChunks} of ${src.chunks} chunks` : `${src.pages} pages`}</>}
                              </motion.span>
                            </AnimatePresence>
                          </div>
                          <Pipeline src={src} reduced={reduced} />
                          <div className={s.sourceEnd}>
                            {src.status === 'indexed' ? <Check className={s.okIcon} aria-label="Indexed" /> :
                              src.status === 'failed' ? <button type="button" className={s.retry} onClick={() => (unsupported ? remove(src) : retry(src))}>{unsupported ? 'Remove' : 'Retry'}</button> :
                              <span className={s.pct}><Roll value={`${pct}%`} /></span>}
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
                  <p className={s.dropLine}>Drop files or <button type="button" className={s.browse} onClick={() => file.current?.click()}>Browse</button></p>
                  <p className={s.dropHint}>PDF, DOCX, Markdown or TXT. Demo files stay in your browser</p>
                </div>
              </div>
              <input ref={file} className={s.srOnly} type="file" multiple accept=".pdf,.docx,.md,.txt" tabIndex={-1} aria-label="Choose files to upload" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
            </motion.div>
          ) : (
            <motion.div key="retrieval" className={s.retrieval} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              <form className={s.queryRow} onSubmit={(e) => { e.preventDefault(); void search(query) }}>
                <label className={s.queryField}>
                  <Search aria-hidden="true" />
                  <span className={s.srOnly}>Test a question</span>
                  <input type="text" value={query} placeholder="Ask a question your assistant should answer" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setQuery(''); setAsked(''); setPhase('idle'); setCandidates([]) } }} />
                  {query && <button type="button" className={s.clear} aria-label="Clear question" onClick={() => { setQuery(''); setAsked(''); setPhase('idle'); setCandidates([]) }}><X aria-hidden="true" /></button>}
                </label>
                <button type="submit" className={s.primary} disabled={!query.trim()}>Search</button>
              </form>
              {phase === 'idle' && (
                <div className={s.suggestions}>
                  <p className={s.hint}>Try a question</p>
                  {chips.length ? chips.map((q) => <button key={q} type="button" className={s.suggestion} onClick={() => void search(q)}>{q}</button>) : <p className={s.hint}>Index a source to get suggestions.</p>}
                </div>
              )}
              {(phase === 'loading') && <div className={s.skeletons} aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} className={s.skeleton} />)}</div>}
              {phase === 'error' && <p className={s.errorText} role="alert"><AlertCircle aria-hidden="true" />{error}</p>}
              {(phase === 'done' || phase === 'reranking') && (
                <>
                  <div className={s.resultHead}>
                    <p className={s.hint}>{shown.length ? `Top ${shown.length} of ${candidates.length} candidates` : 'No chunk matches.'}</p>
                    <span className={s.rerank}>{phase === 'reranking' ? <Shimmer>Reranking</Shimmer> : 'Rerank'}<Switch aria-label="Rerank results" checked={settings.rerank} onCheckedChange={(v) => update({ rerank: v })} /></span>
                  </div>
                  <ul className={s.results} aria-label="Retrieved chunks">
                    {shown.map(({ c, i, was }) => {
                      const score = applied ? c.relevance ?? c.similarity : c.similarity
                      const moved = was - i
                      const isOpen = openResult === c.id
                      return (
                        <motion.li key={c.id} layout={reduced ? false : 'position'} className={s.result} transition={transitions.layout}>
                          <button type="button" className={s.resultButton} aria-expanded={isOpen} aria-controls={`${uid}-${c.id}`} aria-label={`${i + 1}. ${sourceName(c.sourceId)}${c.location ? `, ${c.location}` : ''}. ${applied ? 'Reranker score' : 'Similarity'} ${score.toFixed(2)}${applied && moved ? `. ${moved > 0 ? `Up ${moved}` : `Down ${-moved}`} after reranking, was ${was + 1}` : ''}`} onClick={() => setOpenResult(isOpen ? null : c.id)}>
                            <span className={s.rankNum}>{i + 1}</span>
                            <span className={s.resultBody}>
                              <span className={cx(s.resultText, !isOpen && s.clamp)}><Highlight text={c.text} query={asked} /></span>
                              <span className={s.resultMeta}>{sourceName(c.sourceId)}{c.location ? ` • ${c.location}` : ''}</span>
                            </span>
                            <span className={s.scoreCol}>
                              <span className={s.score}><Roll value={score.toFixed(2)} /></span>
                              <span className={s.scoreBar}><motion.span className={s.scoreFill} initial={false} animate={{ scaleX: score }} transition={reduced ? transitions.instant : transitions.spring} /></span>
                              {applied && moved !== 0 && <span className={s.moved} data-dir={moved > 0 ? 'up' : 'down'}>{moved > 0 ? `Up ${moved}` : `Down ${-moved}`}</span>}
                            </span>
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
        </AnimatePresence>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
