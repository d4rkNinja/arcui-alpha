'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Minimize2, Paperclip, Send } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { fade } from '../../../design-system/motion/presets'
import { clamp, cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { TextMorph } from '../../typography/text-morph/text-morph'
import { capArt, type CapKind } from './token-budget-art'
import s from './token-budget.module.css'

export type ContextCategory = 'system' | 'tools' | 'files' | 'summary' | 'messages'
export type ContextItem = { id: string; category: ContextCategory; label: string; tokens: number }
export type ContextTurn = { label: string; tokens: number }
export type ContextModel = { id: string; name: string; window: number; reserve: number; mark?: ReactNode }
export type ContextCompaction = { folded: number; summary: number; before: number; after: number; automatic: boolean }

const mark = (kind: CapKind, tone: string) => (
  <svg width="16" height="16" viewBox={capArt[kind].viewBox} aria-hidden="true" fill="none" stroke={`var(--${tone})`} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
    {capArt[kind].paths.map((d) => <path key={d} d={d} />)}
  </svg>
)
const sampleModels: ContextModel[] = [
  { id: 'mycel', name: 'Mycel Large', window: 640_000, reserve: 48_000, mark: mark('button', 'tone-rose') },
  { id: 'hypha', name: 'Hypha Mid', window: 256_000, reserve: 32_000, mark: mark('oyster', 'tone-teal') },
  { id: 'spore', name: 'Spore Wide', window: 1_500_000, reserve: 96_000, mark: mark('morel', 'tone-sky') },
]
const sampleItems: ContextItem[] = [
  { id: 'sys', category: 'system', label: 'House rules for the planner', tokens: 3_200 },
  { id: 't1', category: 'tools', label: 'Shelf sensor tools', tokens: 14_500 },
  { id: 't2', category: 'tools', label: 'Pick sheet tools', tokens: 9_300 },
  { id: 'f1', category: 'files', label: 'shelf-2 temperature log and 7 more files', tokens: 41_000 },
  { id: 'f2', category: 'files', label: 'Casing layer recipes', tokens: 17_500 },
  { id: 'f3', category: 'files', label: 'Supplier price notes', tokens: 22_800 },
  ...[11_000, 28_500, 33_000, 19_400, 44_200, 26_100, 15_700, 37_800, 9_600].map((tokens, i): ContextItem => ({ id: `m${i}`, category: 'messages', label: `Message ${i + 1}`, tokens })),
]
const sampleTurns: ContextTurn[] = [
  { label: 'Which trays on shelf 3 should be picked first', tokens: 21_000 },
  { label: 'Compare two casing layer mixes for the next batch', tokens: 34_500 },
  { label: 'Write the Monday watering rota', tokens: 16_800 },
]
const sampleFiles: ContextTurn[] = [
  { label: 'co2-readings-june.csv', tokens: 29_000 },
  { label: 'spawn-run-notes.md', tokens: 12_400 },
  { label: 'cold-room-log.txt', tokens: 36_000 },
]

const order: ContextCategory[] = ['system', 'tools', 'files', 'summary', 'messages']
const names: Record<ContextCategory, string> = { system: 'House rules', tools: 'Farm tools', files: 'Attached records', summary: 'Folded recap', messages: 'Chat so far' }

function tok(n: number) {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n >= 10_000) return `${Math.round(n / 1000)}K`
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}K`
  return String(n)
}
const pct = (n: number, w: number) => {
  const v = (n / w) * 100
  return v < 10 ? `${v.toFixed(1)}%` : `${Math.round(v)}%`
}
const total = (items: ContextItem[]) => items.reduce((a, i) => a + i.tokens, 0)

function compactItems(items: ContextItem[], summarize?: (folded: ContextItem[]) => number) {
  const messages = items.filter((i) => i.category === 'messages')
  const folded = [...items.filter((i) => i.category === 'summary'), ...messages.slice(0, -1)]
  if (messages.length < 2) return null
  const size = Math.round(summarize ? summarize(folded) : clamp(total(folded) * 0.06, 4000, 24000))
  const kept = [...items.filter((i) => i.category !== 'summary' && i.category !== 'messages'), { id: `sum${items.length}`, category: 'summary' as const, label: 'Recap of earlier messages', tokens: size }, messages[messages.length - 1]]
  return { items: kept, folded: total(folded), summary: size }
}

/** Props for the assistant memory gauge. */
export type TokenBudgetProps = {
  /** Models to switch between, with their window and output reserve in tokens. */
  models?: ContextModel[]
  /** The model shown first. Defaults to the first model. */
  defaultModelId?: string
  /** Called when someone switches models. */
  onModelChange?: (model: ContextModel) => void
  /** What is in the window, grouped by category around the ring. */
  items?: ContextItem[]
  /** Fraction of the window at which earlier messages fold on their own. */
  threshold?: number
  /** Turns that Send adds, in order. */
  turns?: ContextTurn[]
  /** Files that Add file puts into memory, in order. */
  files?: ContextTurn[]
  /** Returns the summary size in tokens for the folded messages. */
  summarize?: (folded: ContextItem[]) => number
  /** Called after each compaction. */
  onCompact?: (compaction: ContextCompaction) => void
  /** Called with the new items after a send, an attachment or a compaction. */
  onItemsChange?: (items: ContextItem[]) => void
  /** Class on the root section. */
  className?: string
}

const R = 46
const CX = 66
const angle = (f: number) => ({ x: CX + Math.sin(f * Math.PI * 2), y: CX - Math.cos(f * Math.PI * 2) })

/** The memory of a farm planning assistant as a stacked ring beside a ledger, with the model menu under the ring and send, add file and fold now in a footer band. Sample data. */
export function TokenBudget({ models = sampleModels, defaultModelId, onModelChange, items: initial = sampleItems, threshold = 0.8, turns = sampleTurns, files = sampleFiles, summarize, onCompact, onItemsChange, className }: TokenBudgetProps) {
  const uid = useId()
  const [modelId, setModelId] = useState(defaultModelId ?? models[0].id)
  const [items, setItems] = useState(initial)
  const [turn, setTurn] = useState(0)
  const [file, setFile] = useState(0)
  const [status, setStatus] = useState<{ text: string; icon: boolean } | null>(null)
  const [hover, setHover] = useState<ContextCategory | 'free' | 'reserve' | null>(null)
  const model = models.find((m) => m.id === modelId) ?? models[0]

  const used = total(items)
  const free = Math.max(0, model.window - used - model.reserve)
  const sums = Object.fromEntries(order.map((c) => [c, total(items.filter((i) => i.category === c))])) as Record<ContextCategory, number>
  const big = used >= 1_000_000 ? { v: used / 1_000_000, d: 1, s: 'M' } : { v: Math.round(used / 1000), d: 0, s: 'K' }
  const description = `${model.name}, ${tok(used)} of ${tok(model.window)} tokens in use. ${order.map((c) => `${names[c]} ${tok(sums[c])}`).join(', ')}. Open space ${tok(free)}. ${tok(model.reserve)} kept for the answer. Earlier messages fold at ${Math.round(threshold * 100)} percent.`

  const arcs: { key: ContextCategory; len: number; start: number }[] = []
  let acc = 0
  for (const c of order) {
    const len = Math.min(100 - acc, (sums[c] / model.window) * 100)
    arcs.push({ key: c, len, start: acc })
    acc += len
  }
  const reserveLen = (model.reserve / model.window) * 100
  const mark1 = angle(threshold)
  const markIn = { x: CX + (mark1.x - CX) * 38, y: CX + (mark1.y - CX) * 38 }
  const markOut = { x: CX + (mark1.x - CX) * 54, y: CX + (mark1.y - CX) * 54 }

  const commit = (next: ContextItem[], m: ContextModel, say: string, before: number) => {
    let final = next
    let message = say
    if (total(final) > threshold * m.window) {
      const c = compactItems(final, summarize)
      if (c) {
        final = c.items
        message = `Memory passed the limit, so earlier messages were folded: ${tok(c.folded)} became a ${tok(c.summary)} recap.`
        onCompact?.({ folded: c.folded, summary: c.summary, before, after: total(final), automatic: true })
      }
    }
    setItems(final)
    setStatus({ text: message, icon: true })
    onItemsChange?.(final)
  }
  const send = () => {
    const t = turns[turn % turns.length]
    setTurn(turn + 1)
    commit([...items, { id: `s${turn}-${items.length}`, category: 'messages', label: t.label, tokens: t.tokens }], model, `Message sent. It takes ${tok(t.tokens)} tokens.`, used)
  }
  const attach = () => {
    const f = files[file % files.length]
    setFile(file + 1)
    const at = items.findIndex((i) => i.category === 'summary' || i.category === 'messages')
    const next = [...items]
    next.splice(at < 0 ? next.length : at, 0, { id: `a${file}-${items.length}`, category: 'files', label: f.label, tokens: f.tokens })
    commit(next, model, `${f.label} added to memory. It takes ${tok(f.tokens)} tokens.`, used)
  }
  const compact = () => {
    const c = compactItems(items, summarize)
    if (!c) return
    setItems(c.items)
    setStatus({ text: `Folded ${tok(c.folded)} of earlier messages into a ${tok(c.summary)} recap.`, icon: true })
    onCompact?.({ folded: c.folded, summary: c.summary, before: used, after: total(c.items), automatic: false })
    onItemsChange?.(c.items)
  }
  const pick = (id: string) => {
    const m = models.find((x) => x.id === id)
    if (!m || m.id === model.id) return
    setModelId(id)
    onModelChange?.(m)
    let final = items
    let message = `Now using ${m.name}, which holds ${tok(m.window)} tokens.`
    if (total(items) > threshold * m.window) {
      const c = compactItems(items, summarize)
      if (c) {
        final = c.items
        message += ` It was too full, so ${tok(c.folded)} of earlier messages were folded.`
        onCompact?.({ folded: c.folded, summary: c.summary, before: used, after: total(final), automatic: true })
        setItems(final)
        onItemsChange?.(final)
      }
    }
    setStatus({ text: message, icon: true })
  }

  const rows: { key: string; name: string; tokens: number; none?: boolean }[] = [
    ...order.map((c) => ({ key: c, name: names[c], tokens: sums[c], none: c === 'summary' && sums[c] === 0 })),
    { key: 'free', name: 'Open space', tokens: free },
    { key: 'reserve', name: 'Kept for the answer', tokens: model.reserve },
  ]
  const canCompact = items.filter((i) => i.category === 'messages').length >= 2

  return (
    <section data-house="" className={cx(s.root, className)} aria-label="Assistant memory">
      <header className={s.head}>
        <span className={s.title}>Assistant memory</span>
        <span className={s.fold}>Folds at {Math.round(threshold * 100)}%</span>
      </header>

      <div className={s.body}>
        <div className={s.dial}>
          <div className={s.ringWrap}>
            <svg className={s.ring} viewBox="0 0 132 132" role="img" aria-label={description} data-focus={hover || undefined}>
              <circle className={s.track} cx={CX} cy={CX} r={R} pathLength={100} />
              <g transform={`rotate(-90 ${CX} ${CX})`}>
                {arcs.map((a) => (
                  <circle key={a.key} className={s.arc} data-k={a.key} data-dim={(hover && hover !== a.key) || undefined} cx={CX} cy={CX} r={R} pathLength={100} strokeDasharray={`${Math.max(0, a.len - (a.len > 0.6 ? 0.5 : 0))} ${100 - Math.max(0, a.len - (a.len > 0.6 ? 0.5 : 0))}`} strokeDashoffset={-a.start} />
                ))}
                <circle className={s.hold} data-dim={(hover && hover !== 'reserve') || undefined} cx={CX} cy={CX} r={58} pathLength={100} strokeDasharray={`${reserveLen} ${100 - reserveLen}`} strokeDashoffset={-(100 - reserveLen)} />
              </g>
              <line className={s.limit} x1={markIn.x} y1={markIn.y} x2={markOut.x} y2={markOut.y} />
            </svg>
            <div className={s.center}>
              <span className={s.bigNum}><InlineCounter value={big.v} decimals={big.d} suffix={big.s} /></span>
              <span className={s.of}>of {tok(model.window)}</span>
            </div>
          </div>
          <div className={s.sub}><TextMorph>{`${Math.round((used / model.window) * 100)}% in use, ${tok(free)} open`}</TextMorph></div>
          <Menu.Root>
            <Menu.Trigger className={s.model}>
              <span className={s.sr}>Model: </span>
              <span className={s.mark}>{model.mark}</span>
              <span className={s.modelName}>{model.name}</span>
              <span className={s.modelWin}>{tok(model.window)}</span>
              <ChevronDown size={iconSize.sm} aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content data-house="" className={s.menu} align="center" sideOffset={6} collisionPadding={12} loop>
                <Menu.RadioGroup value={model.id} onValueChange={pick}>
                  {models.map((m) => (
                    <Menu.RadioItem key={m.id} value={m.id} className={s.menuItem}>
                      <span className={s.mark}>{m.mark}</span>
                      <span className={s.grow}>{m.name}</span>
                      <span className={s.modelWin}>{tok(m.window)}</span>
                      <Menu.ItemIndicator className={s.check}><Check size={iconSize.sm} aria-hidden="true" /></Menu.ItemIndicator>
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        </div>

        <ul className={s.legend} aria-label="What the memory holds">
          {rows.map((r) => (
            <li key={r.key} className={s.legendRow} tabIndex={0} onPointerEnter={() => setHover(r.key as ContextCategory)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.key as ContextCategory)} onBlur={() => setHover(null)}>
              <i className={s.swatch} data-k={r.key} aria-hidden="true" />
              <span className={s.legendName}>{r.name}</span>
              {r.none ? <span className={s.none}>Nothing folded yet</span> : <span className={s.tokens}><TextMorph>{tok(r.tokens)}</TextMorph></span>}
              <span className={s.percent}>{r.none ? '' : <TextMorph>{pct(r.tokens, model.window)}</TextMorph>}</span>
            </li>
          ))}
        </ul>
      </div>

      <footer className={s.foot}>
        <div className={s.status} role="status" aria-live="polite" id={`${uid}-status`}>
          <AnimatePresence mode="wait" initial={false}>
            {status && <motion.span key={status.text} className={s.statusText} {...fade}><Check size={iconSize.sm} aria-hidden="true" /><span>{status.text}</span></motion.span>}
          </AnimatePresence>
        </div>
        <div className={s.actions}>
          <button type="button" className={cx(s.btn, s.primary)} onClick={send}><Send size={iconSize.sm} aria-hidden="true" />Send<span className={s.sr}> message</span></button>
          <button type="button" className={s.btn} onClick={attach}><Paperclip size={iconSize.sm} aria-hidden="true" />Add file<span className={s.sr}> to memory</span></button>
          <button type="button" className={s.btn} onClick={compact} disabled={!canCompact}><Minimize2 size={iconSize.sm} aria-hidden="true" />Fold now<span className={s.sr}> earlier messages</span></button>
        </div>
      </footer>
    </section>
  )
}
