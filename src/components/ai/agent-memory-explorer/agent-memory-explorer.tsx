'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Pin, Search, Trash2, Undo2 } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { distance, iconSize } from '../../../design-system/tokens/tokens'
import { collapse, popover, pressIcon, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import { Input } from '../../inputs/input/input'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { clamp, type LoadStatus } from '../sim/sim'
import { SampleNote, StateView, sim } from '../sim/sim-parts'
import s from './agent-memory-explorer.module.css'

export type MemoryKind = 'fact' | 'preference' | 'episode' | 'skill'
export interface Memory {
  id: string
  kind: MemoryKind
  text: string
  /** Days since the memory was written. */
  age: number
  /** Times the agent has recalled it. */
  uses: number
  pinned?: boolean
}

export const sampleMemories: Memory[] = [
  { id: 'm1', kind: 'preference', text: 'Prefers TypeScript examples with strict types', age: 3, uses: 14, pinned: true },
  { id: 'm2', kind: 'fact', text: 'The production API is rate limited to 60 requests per minute', age: 9, uses: 6 },
  { id: 'm3', kind: 'episode', text: 'Retry backoff patch was merged after the test cap fix', age: 1, uses: 2 },
  { id: 'm4', kind: 'skill', text: 'Run vitest with a filter flag to test one module quickly', age: 21, uses: 11 },
  { id: 'm5', kind: 'fact', text: 'The staging database is reset every Sunday night', age: 30, uses: 3 },
  { id: 'm6', kind: 'preference', text: 'Summaries should start with the decision, then the reasons', age: 12, uses: 9 },
  { id: 'm7', kind: 'episode', text: 'A deploy on Tuesday made the postal code required and broke checkout', age: 5, uses: 4 },
  { id: 'm8', kind: 'skill', text: 'Search the changelog before proposing a breaking change', age: 40, uses: 5 },
  { id: 'm9', kind: 'fact', text: 'Sam owns the billing service and reviews its pull requests', age: 18, uses: 7 },
  { id: 'm10', kind: 'preference', text: 'Use metric units and a 24 hour clock in every reply', age: 60, uses: 20 },
  { id: 'm11', kind: 'episode', text: 'The user asked for shorter answers after a long design review', age: 2, uses: 1 },
  { id: 'm12', kind: 'fact', text: 'Release candidates are cut on Thursdays', age: 75, uses: 1 },
]

const words = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
/** Relevance of a memory to a query: matched terms, a boost for recall count and pins, and a slow decay with age. */
export function scoreMemory(m: Memory, query: string) {
  const terms = words(query)
  const hay = words(m.text)
  const hits = terms.filter((t) => hay.some((h) => h.startsWith(t))).length
  const strength = clamp(Math.log2(m.uses + 1) / 4.5 + (m.pinned ? 0.3 : 0) - m.age / 365, 0.05, 1)
  return { score: terms.length ? (hits ? hits / terms.length + strength * 0.3 : 0) : strength, hits, strength }
}
const common = new Set(['after', 'every', 'with', 'that', 'this', 'from', 'then', 'should', 'before', 'made', 'its', 'and', 'the', 'was', 'are'])
/** Up to three other memories that share a meaningful word with this one, the closest first. */
export function relatedTo(memory: Memory, all: Memory[]) {
  const stems = (text: string) => new Map(words(text).filter((w) => w.length > 3 && !common.has(w)).map((w) => [w.slice(0, 5), w]))
  const mine = stems(memory.text)
  return all
    .filter((m) => m.id !== memory.id)
    .map((m) => ({ m, shared: [...stems(m.text).keys()].filter((k) => mine.has(k)).map((k) => mine.get(k)!) }))
    .filter((r) => r.shared.length)
    .sort((a, b) => b.shared.length - a.shared.length || a.m.age - b.m.age)
    .slice(0, 3)
}
function Marked({ text, query }: { text: string; query: string }) {
  const terms = words(query)
  if (!terms.length) return <>{text}</>
  const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig')
  return <>{text.split(re).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))}</>
}

const kinds: MemoryKind[] = ['fact', 'preference', 'episode', 'skill']
const kindName: Record<MemoryKind, string> = { fact: 'Facts', preference: 'Preferences', episode: 'Episodes', skill: 'Skills' }
const kindOne: Record<MemoryKind, string> = { fact: 'Fact', preference: 'Preference', episode: 'Episode', skill: 'Skill' }
const age = (d: number) => (d < 1 ? 'today' : d === 1 ? '1 day ago' : d < 60 ? `${d} days ago` : `${Math.round(d / 30)} months ago`)
const undoWindow = 6000

export interface AgentMemoryExplorerProps {
  /** Memories to explore. Leave out for the sample set. */
  memories?: Memory[]
  /** Query typed into the search box at the start. */
  initialQuery?: string
  /** Shows a loading or error view in place of the list. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called after a memory is forgotten for good: when the undo window passes, another memory is forgotten or the item unmounts. */
  onForget?: (memory: Memory) => void
  /** Called when a memory is pinned or unpinned. */
  onPin?: (memory: Memory, pinned: boolean) => void
}

/** Search an agent's memory, filter by kind, pin what must stay and forget what should go, with undo. */
export function AgentMemoryExplorer({ memories = sampleMemories, initialQuery = '', status = 'ready', onRetry, onForget, onPin }: AgentMemoryExplorerProps = {}) {
  const reduced = useReducedMotion()
  const [items, setItems] = useState(memories)
  const [query, setQuery] = useState(initialQuery)
  const [kind, setKind] = useState<MemoryKind | 'all'>('all')
  const [sort, setSort] = useState<'relevance' | 'recent'>('relevance')
  const [undo, setUndo] = useState<Memory | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const toggles = useRef(new Map<string, HTMLButtonElement>())
  const input = useRef<HTMLInputElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const forgetButtons = useRef(new Map<string, HTMLButtonElement>())
  const focusRow = useRef<string | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const forgotAt = useRef(0)

  const rows = useMemo(() => items
    .filter((m) => kind === 'all' || m.kind === kind)
    .map((m) => ({ m, ...scoreMemory(m, query) }))
    .filter((r) => !words(query).length || r.hits > 0)
    .sort((a, b) => (sort === 'recent' ? a.m.age - b.m.age : Number(!!b.m.pinned) - Number(!!a.m.pinned) || b.score - a.score || a.m.age - b.m.age)), [items, kind, query, sort])

  // The memory waiting in the undo window, kept outside state so it can still be committed on unmount.
  const pending = useRef<Memory | null>(null)
  const latestForget = useRef(onForget)
  useEffect(() => { latestForget.current = onForget })
  const commit = () => {
    const memory = pending.current
    pending.current = null
    if (memory) latestForget.current?.(memory)
  }
  useEffect(() => {
    if (!undo) return
    const timer = window.setTimeout(() => {
      // Undo is about to leave. If it holds focus, hand it to the row that moved into the forgotten one's place.
      if (document.activeElement === undoButton.current) {
        const pins = list.current?.querySelectorAll<HTMLButtonElement>(':scope > li button[aria-pressed]')
        const next = pins?.[Math.min(forgotAt.current, pins.length - 1)]
        ;(next ?? input.current)?.focus({ preventScroll: true })
      }
      commit()
      setUndo(null)
    }, undoWindow)
    return () => window.clearTimeout(timer)
  }, [undo])
  useEffect(() => () => commit(), [])

  const forget = (m: Memory) => {
    commit()
    pending.current = m
    forgotAt.current = rows.findIndex((r) => r.m.id === m.id)
    setItems((list) => list.filter((x) => x.id !== m.id))
    setUndo(m)
  }
  // The forget button leaves with its row, so focus moves to Undo, and back to the row when undone.
  useEffect(() => {
    if (undo) undoButton.current?.focus({ preventScroll: true })
    else if (focusRow.current) {
      forgetButtons.current.get(focusRow.current)?.focus({ preventScroll: true })
      focusRow.current = null
    }
  }, [undo])
  const restore = () => {
    const back = pending.current
    if (!back) return
    pending.current = null
    focusRow.current = back.id
    const order = (x: Memory) => memories.findIndex((y) => y.id === x.id)
    setItems((list) => [...list, back].sort((a, b) => order(a) - order(b)))
    setUndo(null)
  }
  const pin = (m: Memory) => {
    setItems((list) => list.map((x) => (x.id === m.id ? { ...x, pinned: !x.pinned } : x)))
    onPin?.(m, !m.pinned)
  }
  // Following a link to a related memory clears whatever would hide it, opens it and moves focus there.
  const follow = (id: string) => {
    setQuery('')
    setKind('all')
    setOpen(id)
    requestAnimationFrame(() => {
      const target = toggles.current.get(id)
      const row = target?.closest('li')
      if (row) list.current?.scrollTo?.({ top: Math.max(0, row.offsetTop - row.offsetHeight), behavior: reduced ? 'auto' : 'smooth' })
      target?.focus({ preventScroll: true })
    })
  }
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && query) { setQuery(''); e.stopPropagation() } }
  const filtered = !!query || kind !== 'all'

  return (
    <section className={sim.root} aria-labelledby="ame-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="ame-title" className={sim.title}>Agent memory</h3>
          <p className={sim.sub}>What the agent keeps between sessions. Open one to follow related memories; pinned ones are never dropped.</p>
        </div>
      </header>
      <StateView status={status} onRetry={onRetry} error="Memories could not be loaded." empty={!items.length && !undo} emptyText="The agent has no memories yet." rows={5}>
        <div className={s.body}>
          <div onKeyDown={onKey}>
            <Input ref={input} label="Search memories" type="search" clearable leading={<Search size={iconSize.md} aria-hidden="true" />} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <SegmentedControl label="Filter by kind" overflow="scroll" value={kind} onValueChange={(v) => setKind(v as MemoryKind | 'all')}
            options={[{ value: 'all', label: 'All' }, ...kinds.map((k) => ({ value: k, label: kindName[k] }))]} />
          <div className={s.bar}>
            <p className={s.count} role="status"><InlineCounter value={rows.length} /> of {items.length} memories{query ? ` match "${query}"` : ''}</p>
            <SegmentedControl label="Sort memories" value={sort} onValueChange={(v) => setSort(v as 'relevance' | 'recent')} options={[{ value: 'relevance', label: 'Relevance' }, { value: 'recent', label: 'Newest' }]} />
          </div>
          <div className={s.frame}>
            <motion.ul layoutScroll ref={list} className={s.list} aria-label="Memories">
              <AnimatePresence initial={false} mode="popLayout">
                {rows.map(({ m, strength }) => (
                  <motion.li key={m.id} className={s.item} layout={!reduced ? 'position' : false}
                    {...(reduced ? {} : { initial: { opacity: 0, y: distance.sm }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, x: -distance.xl, transition: transitions.exit }, transition: transitions.layout })}>
                    <div className={s.text}>
                      <button type="button" ref={(el) => { if (el) toggles.current.set(m.id, el); else toggles.current.delete(m.id) }} className={s.line} aria-expanded={open === m.id} onClick={() => setOpen((v) => (v === m.id ? null : m.id))}>
                        <span><Marked text={m.text} query={query} /></span>
                        <ChevronDown className={s.chevron} size={iconSize.sm} aria-hidden="true" />
                      </button>
                      <p className={s.meta}>
                        <span>{kindOne[m.kind]}</span><span>Saved {age(m.age)}</span><span>Recalled {m.uses} {m.uses === 1 ? 'time' : 'times'}</span>
                        <span className={s.gauge}>Strength<span className={s.strength} role="meter" aria-label="Memory strength" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(strength * 100)}><i style={{ transform: `scaleX(${strength})` }} /></span></span>
                      </p>
                      <AnimatePresence initial={false}>
                        {open === m.id && (
                          <motion.div className={s.clip} {...(reduced ? {} : collapse)}>
                            <div className={s.related}>
                              {relatedTo(m, items).length ? relatedTo(m, items).map((r) => (
                                <button key={r.m.id} type="button" className={s.link} onClick={() => follow(r.m.id)}>
                                  <span>{r.m.text}</span>
                                  <span className={s.shared}>Shares {r.shared.join(', ')}</span>
                                </button>
                              )) : <p className={s.shared}>No other memory shares a word with this one.</p>}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <div className={s.actions}>
                      <motion.button type="button" className={s.icon} aria-pressed={!!m.pinned} aria-label={`Pin: ${m.text}`} onClick={() => pin(m)} {...(reduced ? {} : pressIcon)}><Pin size={iconSize.md} aria-hidden="true" fill={m.pinned ? 'currentColor' : 'none'} /></motion.button>
                      <motion.button type="button" ref={(el: HTMLButtonElement | null) => { if (el) forgetButtons.current.set(m.id, el); else forgetButtons.current.delete(m.id) }} className={s.icon} aria-label={`Forget: ${m.text}`} disabled={!!m.pinned} title={m.pinned ? 'Unpin to forget' : undefined} onClick={() => forget(m)} {...(reduced ? {} : pressIcon)}><Trash2 size={iconSize.md} aria-hidden="true" /></motion.button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </motion.ul>
            {!rows.length && (
              <div className={sim.notice}>
                <p>{items.length ? 'No memories match.' : 'The agent has forgotten everything.'}</p>
                {filtered && <Button size="sm" variant="secondary" onClick={() => { setQuery(''); setKind('all') }}>Clear search and filters</Button>}
              </div>
            )}
            <AnimatePresence>
              {undo && (
                <motion.div className={s.undo} {...(reduced ? {} : popover('top'))}>
                  <span role="status">Forgot {undo.kind === 'episode' ? 'an' : 'a'} {kindOne[undo.kind].toLowerCase()}.</span>
                  <Button ref={undoButton} size="sm" variant="secondary" onClick={restore}><Undo2 size={iconSize.md} aria-hidden="true" />Undo</Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </StateView>
      <SampleNote>Sample memories. Forgetting only changes this list.</SampleNote>
    </section>
  )
}
