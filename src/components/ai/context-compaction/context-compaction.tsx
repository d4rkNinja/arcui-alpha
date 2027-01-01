'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Pin, Play, Plus, RotateCcw, Shrink, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import { distance, duration, iconSize, scale } from '../../../design-system/tokens/tokens'
import { collapse, enter, fade, pressIcon, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
import { InlineCounter } from '../../kit/kit'
import { between, group, rng, useKeepFocus, type LoadStatus } from '../sim/sim'
import { Legend, SampleNote, StateView, Swap, sim } from '../sim/sim-parts'
import s from './context-compaction.module.css'

type Kind = 'system' | 'user' | 'assistant' | 'tool' | 'summary'
export interface ContextBlock { id: number; kind: Kind; label: string; tokens: number; pinned: boolean; merged: number }
interface Compaction { id: number; merged: number; before: number; after: number; originals: ContextBlock[] }
interface State { blocks: ContextBlock[]; next: number; compactions: Compaction[]; full: boolean }

const pattern: Kind[] = ['user', 'assistant', 'tool', 'assistant', 'user', 'tool']
const labels: Record<Exclude<Kind, 'system' | 'summary'>, string[]> = {
  user: ['Question about the retry policy', 'Asked to add a test', 'Pasted a stack trace', 'Changed the requirement', 'Asked for a summary'],
  assistant: ['Proposed a backoff design', 'Explained the failure', 'Drafted the patch', 'Listed the trade offs', 'Answered with a diff'],
  tool: ['Search results, 8 hits', 'File read, client.ts', 'Test output, 5 cases', 'Schema response', 'Lint report'],
}
const kindName: Record<Kind, string> = { system: 'System', user: 'You', assistant: 'Assistant', tool: 'Tool', summary: 'Summary' }
const kindColor: Record<Kind, string> = { system: 'var(--border-strong)', user: 'var(--series-1)', assistant: 'var(--series-2)', tool: 'var(--series-3)', summary: 'var(--foreground)' }

/** The nth block of the conversation, a pure function of the seed. */
function makeBlock(seed: number, n: number): ContextBlock {
  const draw = rng(seed * 7919 + n * 104729)
  const kind = pattern[n % pattern.length] as Exclude<Kind, 'system' | 'summary'>
  const [lo, hi] = kind === 'tool' ? [700, 1500] : kind === 'user' ? [120, 420] : [300, 900]
  const pool = labels[kind]
  return { id: n, kind, label: pool[Math.floor(draw() * pool.length)], tokens: between(draw, lo, hi), pinned: false, merged: 0 }
}
const total = (blocks: ContextBlock[]) => blocks.reduce((n, b) => n + b.tokens, 0)
const messagesIn = (blocks: ContextBlock[]) => blocks.reduce((n, b) => n + Math.max(1, b.merged), 0)

/** The blocks the next compaction would merge: the oldest 60 percent of unpinned messages. */
export function compactionCandidates(blocks: ContextBlock[]) {
  const pool = blocks.filter((b) => !b.pinned && b.kind !== 'system')
  return pool.length < 2 ? [] : pool.slice(0, Math.max(2, Math.ceil(pool.length * 0.6)))
}

export function compact(state: State): State {
  const pick = compactionCandidates(state.blocks)
  if (!pick.length) return state
  const ids = new Set(pick.map((b) => b.id))
  const before = total(pick)
  const merged = messagesIn(pick)
  const summary: ContextBlock = { id: state.next, kind: 'summary', label: `Summary of ${merged} messages`, tokens: Math.max(60, Math.round(before * 0.16)), pinned: false, merged }
  // A summary that is no smaller than what it replaces would not free anything.
  if (summary.tokens >= before) return state
  const first = state.blocks.findIndex((b) => ids.has(b.id))
  const rest = state.blocks.filter((b) => !ids.has(b.id))
  rest.splice(first, 0, summary)
  return { blocks: rest, next: state.next + 1, full: false, compactions: [{ id: summary.id, merged: pick.length, before, after: summary.tokens, originals: pick }, ...state.compactions].slice(0, 5) }
}

/** The blocks as they would be if the newest compaction were undone, or null when that is not possible. */
export function undone(state: State, capacity: number): ContextBlock[] | null {
  const last = state.compactions[0]
  const at = last ? state.blocks.findIndex((b) => b.id === last.id) : -1
  if (!last || at < 0) return null
  const blocks = [...state.blocks]
  blocks.splice(at, 1, ...last.originals)
  return total(blocks) <= capacity ? blocks : null
}

type Action = { type: 'add'; seed: number; capacity: number; auto: boolean; threshold: number } | { type: 'compact' } | { type: 'undo'; capacity: number } | { type: 'pin'; id: number } | { type: 'reset'; seed: number; start: number }

function reducer(state: State, a: Action): State {
  switch (a.type) {
    case 'add': {
      const block = makeBlock(a.seed, state.next)
      if (total(state.blocks) + block.tokens > a.capacity) {
        // A full window rejects the message, unless automatic compaction can make room first.
        if (!a.auto) return { ...state, full: true }
        const freed = compact(state)
        if (freed === state || total(freed.blocks) + block.tokens > a.capacity) return { ...state, full: true }
        return { ...freed, blocks: [...freed.blocks, { ...block, id: freed.next }], next: freed.next + 1 }
      }
      const next: State = { ...state, blocks: [...state.blocks, block], next: state.next + 1, full: false }
      return a.auto && total(next.blocks) >= a.capacity * a.threshold ? compact(next) : next
    }
    case 'compact': return compact(state)
    case 'undo': {
      const blocks = undone(state, a.capacity)
      return blocks ? { ...state, blocks, compactions: state.compactions.slice(1), full: false } : state
    }
    case 'pin': return { ...state, blocks: state.blocks.map((b) => (b.id === a.id ? { ...b, pinned: !b.pinned } : b)) }
    case 'reset': return init(a.seed, a.start)
  }
}
function init(seed: number, start: number): State {
  const system: ContextBlock = { id: 0, kind: 'system', label: 'System prompt and tool definitions', tokens: 900, pinned: true, merged: 0 }
  return { blocks: [system, ...Array.from({ length: start }, (_, i) => makeBlock(seed, i + 1))], next: start + 1, compactions: [], full: false }
}

export interface ContextCompactionProps {
  /** Seed for the simulated conversation. */
  seed?: number
  /** Size of the context window in tokens. */
  capacity?: number
  /** Fill ratio (0 to 1) at which automatic compaction runs. */
  threshold?: number
  /** How many messages the window starts with. */
  initialBlocks?: number
  /** Compact automatically when the window passes the threshold. */
  autoCompact?: boolean
  /** Add a message on its own every second. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the window. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called after each compaction with the tokens before and after. */
  onCompact?: (before: number, after: number) => void
}

/** A context window that fills as a conversation grows, then merges its oldest messages into a summary. */
export function ContextCompaction({ seed = 3, capacity = 8000, threshold = 0.85, initialBlocks = 8, autoCompact = false, autoplay = false, status = 'ready', onRetry, onCompact }: ContextCompactionProps = {}) {
  const reduced = useReducedMotion()
  const [state, dispatch] = useReducer(reducer, undefined, () => init(seed, initialBlocks))
  const [auto, setAuto] = useState(autoCompact)
  const [feeding, setFeeding] = useState(autoplay && !reduced)
  const used = total(state.blocks)
  const ratio = used / capacity
  const candidates = new Set(compactionCandidates(state.blocks).map((b) => b.id))
  const latest = state.compactions[0]
  const panel = useKeepFocus<HTMLDivElement>()
  const saved = state.compactions.reduce((n, c) => n + c.before - c.after, 0)
  // What the next compaction would give back, worked out by running it on the current state.
  const projected = candidates.size ? compact(state) : state
  const freeing = used - total(projected.blocks)
  const byKind = (Object.keys(kindName) as Kind[]).map((k) => ({ name: kindName[k], color: kindColor[k], value: total(state.blocks.filter((b) => b.kind === k)) })).filter((x) => x.value)
  const tone = ratio >= 0.95 ? 'danger' : ratio >= threshold ? 'warning' : undefined

  // A full window stops the stream, so the button never offers to stop something that is not running.
  if (state.full && feeding) setFeeding(false)
  // Turning automatic compaction on acts straight away when the window is already past the line.
  const toggleAuto = (on: boolean) => {
    setAuto(on)
    if (on && (state.full || ratio >= threshold)) dispatch({ type: 'compact' })
  }

  const add = useCallback(() => dispatch({ type: 'add', seed, capacity, auto, threshold }), [seed, capacity, auto, threshold])
  useInterval(add, feeding ? 1000 : null)

  // Report each compaction once, after it has been applied.
  const reported = useRef(0)
  useEffect(() => {
    if (latest && latest.id > reported.current) {
      reported.current = latest.id
      onCompact?.(latest.before, latest.after)
    }
  }, [latest, onCompact])

  // New messages arrive at the bottom of the list.
  const list = useRef<HTMLUListElement>(null)
  const added = state.blocks[state.blocks.length - 1]?.id ?? 0
  const seen = useRef(added)
  useEffect(() => {
    if (added > seen.current) list.current?.scrollTo?.({ top: list.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
    seen.current = added
  }, [added, reduced])

  const reset = () => {
    setFeeding(false)
    reported.current = 0
    dispatch({ type: 'reset', seed, start: initialBlocks })
  }

  return (
    <section className={sim.root} aria-labelledby="cc-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="cc-title" className={sim.title}>Context window</h3>
          <p className={sim.sub}>Compaction folds the oldest unpinned messages into one short summary. Pin a message to keep it word for word.</p>
        </div>
      </header>
      <StateView status={status} empty={!state.blocks.length} emptyText="The window is empty." error="The window could not be loaded." onRetry={onRetry} rows={4}>
        <div ref={panel} className={sim.stack}>
          <div className={s.gauge}>
            <div className={s.readout}>
              <p className={s.used}><InlineCounter value={used} /> <span className={sim.faint}>of {group(capacity)} tokens</span></p>
              <p className={s.percent} data-tone={tone}><InlineCounter value={Math.round(ratio * 100)} suffix="%" /> full</p>
            </div>
            <div className={s.windowWrap}>
              <div className={s.window} role="img" aria-label={`${Math.round(ratio * 100)} percent of the window used by ${state.blocks.length} blocks`}><div className={s.track}>
                <AnimatePresence initial={false}>
                  {state.blocks.map((b, i) => (
                    <motion.span key={b.id} className={s.seg} data-kind={b.kind} data-candidate={candidates.has(b.id) || undefined}
                      style={{ '--from': `${(total(state.blocks.slice(0, i)) / capacity) * 100}%`, '--size': `${(b.tokens / capacity) * 100}%` } as CSSProperties}
                      {...(reduced ? {} : fade)} />
                  ))}
                </AnimatePresence>
              </div></div>
              {/* The tokens a compaction just gave back, held for a moment and then drawn in. */}
              {!reduced && latest && (
                <span key={latest.id} className={s.freed} aria-hidden="true" style={{ left: `${ratio * 100}%`, width: `${((latest.before - latest.after) / capacity) * 100}%` }}>
                  &minus;{group(latest.before - latest.after)}
                </span>
              )}
              <span className={s.mark} style={{ left: `${threshold * 100}%` }} aria-hidden="true" />
            </div>
            <Legend label="Tokens by kind" items={byKind.map((x) => ({ ...x, value: group(x.value) }))} />
            <p className={s.caption}>{freeing > 0 ? `Compacting now would merge the ${candidates.size} striped blocks and free ${group(freeing)} tokens.` : 'Nothing left to merge.'} The line at {Math.round(threshold * 100)}% is where automatic compaction runs.</p>
          </div>

          <div className={s.controls} role="group" aria-label="Window controls">
            <Button variant="primary" onClick={() => dispatch({ type: 'compact' })} disabled={!candidates.size}><Shrink size={iconSize.md} aria-hidden="true" />Compact now</Button>
            <Button variant="secondary" data-focus-home onClick={add}><Plus size={iconSize.md} aria-hidden="true" />Add message</Button>
            <Button variant="ghost" iconOnly aria-pressed={feeding} aria-label={feeding ? 'Stop stream' : 'Stream messages'} title={feeding ? 'Stop stream' : 'Stream messages'} onClick={() => setFeeding((v) => !v)}>
              <Swap id={feeding ? 'pause' : 'play'}>{feeding ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}</Swap>
            </Button>
            <Button variant="ghost" iconOnly aria-label="Reset window" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
          </div>
          <Switch label="Compact automatically" checked={auto} onCheckedChange={toggleAuto} />

          <div>
            <AnimatePresence initial={false}>
              {state.full && (
                <motion.div key="full" className={s.clip} {...(reduced ? {} : collapse)}>
                  <p className={s.alert} role="alert">The window is full, so the new message was rejected. Compact it or turn on automatic compaction.</p>
                </motion.div>
              )}
            </AnimatePresence>
            <div className={s.history}>
              <p role="status">{latest ? <>Merged {latest.merged} {latest.merged === 1 ? 'block' : 'blocks'}, {group(latest.before)} to {group(latest.after)} tokens. <span className={sim.faint}>{group(saved)} saved in total.</span></> : <span className={sim.faint}>Nothing has been compacted yet.</span>}</p>
              <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'undo', capacity })} disabled={!undone(state, capacity)}><Undo2 size={iconSize.md} aria-hidden="true" />Undo</Button>
            </div>
            <motion.ul layoutScroll className={s.list} ref={list} aria-label="Messages in the window">
              <AnimatePresence initial={false} mode="popLayout">
                {state.blocks.map((b) => (
                  <motion.li key={b.id} className={s.row} data-kind={b.kind} data-candidate={candidates.has(b.id) || undefined} layout={reduced ? false : 'position'}
                    {...(reduced ? {} : { initial: enter.initial, animate: { ...enter.animate, transition: { ...transitions.enter, delay: duration.fast } }, exit: { opacity: 0, y: -distance.lg, scale: scale.exit, transition: transitions.exit }, transition: transitions.layout })}>
                    <i className={s.swatch} aria-hidden="true" />
                    <span className={s.text}>
                      <span>{b.label}</span>
                      <span className={s.meta}>{kindName[b.kind]}{candidates.has(b.id) ? ', merges next' : ''}{b.pinned && b.kind !== 'system' ? ', pinned' : ''}</span>
                    </span>
                    <span className={s.tokens}>{group(b.tokens)}</span>
                    {b.kind === 'system' ? <span className={s.pinSpace} /> : (
                      <motion.button type="button" className={s.pin} aria-pressed={b.pinned} aria-label={`Pin ${b.label}`} onClick={() => dispatch({ type: 'pin', id: b.id })} {...(reduced ? {} : pressIcon)}>
                        <Pin size={iconSize.md} aria-hidden="true" fill={b.pinned ? 'currentColor' : 'none'} />
                      </motion.button>
                    )}
                  </motion.li>
                ))}
              </AnimatePresence>
            </motion.ul>
          </div>
        </div>
      </StateView>
      <SampleNote />
    </section>
  )
}
