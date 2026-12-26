'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Aperture, Asterisk, Check, ChevronDown, Gem, Minimize2, Paperclip, Send, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { fade } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { TextMorph } from '../../typography/text-morph/text-morph'
import s from './token-budget.module.css'

export type ContextCategory = 'system' | 'tools' | 'files' | 'summary' | 'messages'
export type ContextItem = { id: string; category: ContextCategory; label: string; tokens: number }
export type ContextTurn = { label: string; tokens: number }
export type ContextModel = { id: string; name: string; window: number; reserve: number; mark?: ReactNode }
export type ContextCompaction = { folded: number; summary: number; before: number; after: number; automatic: boolean }

const mark = (Icon: LucideIcon, tone: string) => <Icon size={16} aria-hidden="true" style={{ color: `var(--${tone})` }} />
const sampleModels: ContextModel[] = [
  { id: 'opus', name: 'Claude Opus 5.5', window: 1_000_000, reserve: 64_000, mark: mark(Asterisk, 'tone-rose') },
  { id: 'sol', name: 'GPT-6.1 Sol', window: 400_000, reserve: 128_000, mark: mark(Aperture, 'tone-teal') },
  { id: 'argon', name: 'Gemini 4 Argon', window: 2_000_000, reserve: 64_000, mark: mark(Gem, 'tone-sky') },
]
const sampleItems: ContextItem[] = [
  { id: 'sys', category: 'system', label: 'System prompt', tokens: 4_100 },
  { id: 't1', category: 'tools', label: 'Repository tools', tokens: 20_000 },
  { id: 't2', category: 'tools', label: 'Issue tracker tools', tokens: 12_000 },
  { id: 'f1', category: 'files', label: 'src/billing and 11 more files', tokens: 58_000 },
  { id: 'f2', category: 'files', label: 'Project notes', tokens: 26_000 },
  { id: 'f3', category: 'files', label: 'Memory', tokens: 16_000 },
  ...[18_000, 42_000, 36_000, 54_000, 29_000, 47_000, 31_000, 22_000, 12_000].map((tokens, i): ContextItem => ({ id: `m${i}`, category: 'messages', label: `Message ${i + 1}`, tokens })),
]
const sampleTurns: ContextTurn[] = [
  { label: 'Refactor the invoice proration', tokens: 38_000 },
  { label: 'Add tests for refunds', tokens: 52_000 },
  { label: 'Explain the failing migration', tokens: 27_000 },
]
const sampleFiles: ContextTurn[] = [
  { label: 'schema.sql', tokens: 18_000 },
  { label: 'checkout.tsx', tokens: 24_000 },
  { label: 'CHANGELOG.md', tokens: 41_000 },
]

const order: ContextCategory[] = ['system', 'tools', 'files', 'summary', 'messages']
const names: Record<ContextCategory, string> = { system: 'System prompt', tools: 'Tools', files: 'Files and memory', summary: 'Summary', messages: 'Messages' }
const COLS = 20
const CELLS = 200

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
  const kept = [...items.filter((i) => i.category !== 'summary' && i.category !== 'messages'), { id: `sum${items.length}`, category: 'summary' as const, label: 'Summary of earlier messages', tokens: size }, messages[messages.length - 1]]
  return { items: kept, folded: total(folded), summary: size }
}

/** Props for the context window. */
export type TokenBudgetProps = {
  /** Models to switch between, with their window and output reserve in tokens. */
  models?: ContextModel[]
  /** The model shown first. Defaults to the first model. */
  defaultModelId?: string
  /** Called when someone switches models. */
  onModelChange?: (model: ContextModel) => void
  /** What is in the window, grouped by category for the grid. */
  items?: ContextItem[]
  /** Fraction of the window at which compaction runs on its own. */
  threshold?: number
  /** Turns that Send adds, in order. */
  turns?: ContextTurn[]
  /** Files that Attach adds, in order. */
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

/** An AI context window as a grid of 200 cells filled by category, with send, attach and compact actions. Sample data. */
export function TokenBudget({ models = sampleModels, defaultModelId, onModelChange, items: initial = sampleItems, threshold = 0.8, turns = sampleTurns, files = sampleFiles, summarize, onCompact, onItemsChange, className }: TokenBudgetProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [modelId, setModelId] = useState(defaultModelId ?? models[0].id)
  const [items, setItems] = useState(initial)
  const [turn, setTurn] = useState(0)
  const [file, setFile] = useState(0)
  const [origin, setOrigin] = useState(0)
  const [status, setStatus] = useState<{ text: string; icon: boolean } | null>(null)
  const [hover, setHover] = useState<ContextCategory | 'free' | 'reserve' | null>(null)
  const model = models.find((m) => m.id === modelId) ?? models[0]
  const cellTokens = model.window / CELLS

  const layout = useMemo(() => {
    const reserved = Math.round(model.reserve / cellTokens)
    const room = CELLS - reserved
    const kinds: string[] = []
    let cum = 0
    for (const cat of order) {
      const sum = total(items.filter((i) => i.category === cat))
      cum += sum
      const end = Math.min(room, Math.max(kinds.length + (sum > 0 ? 1 : 0), Math.round(cum / cellTokens)))
      while (kinds.length < end) kinds.push(cat)
    }
    const usedCells = kinds.length
    while (kinds.length < room) kinds.push('free')
    while (kinds.length < CELLS) kinds.push('reserve')
    return { kinds, usedCells }
  }, [items, model, cellTokens])

  const used = total(items)
  const free = Math.max(0, model.window - used - model.reserve)
  const sums = Object.fromEntries(order.map((c) => [c, total(items.filter((i) => i.category === c))])) as Record<ContextCategory, number>
  const big = used >= 1_000_000 ? { v: used / 1_000_000, d: 1, s: 'M' } : { v: Math.round(used / 1000), d: 0, s: 'K' }
  const thresholdRow = Math.round((threshold * CELLS) / COLS)
  const description = `${model.name}, ${tok(used)} of ${tok(model.window)} tokens used. ${order.map((c) => `${names[c]} ${tok(sums[c])}`).join(', ')}. Free ${tok(free)}. ${tok(model.reserve)} reserved for output. Compaction starts at ${Math.round(threshold * 100)} percent.`

  const commit = (next: ContextItem[], m: ContextModel, say: string, before: number) => {
    setOrigin(layout.usedCells)
    let final = next
    let message = say
    if (total(final) > threshold * m.window) {
      const c = compactItems(final, summarize)
      if (c) {
        final = c.items
        message = `Compacted automatically. Folded ${tok(c.folded)} tokens into a ${tok(c.summary)} summary.`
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
    commit([...items, { id: `s${turn}-${items.length}`, category: 'messages', label: t.label, tokens: t.tokens }], model, `Sent a message. Added ${tok(t.tokens)} tokens.`, used)
  }
  const attach = () => {
    const f = files[file % files.length]
    setFile(file + 1)
    const at = items.findIndex((i) => i.category === 'summary' || i.category === 'messages')
    const next = [...items]
    next.splice(at < 0 ? next.length : at, 0, { id: `a${file}-${items.length}`, category: 'files', label: f.label, tokens: f.tokens })
    commit(next, model, `Attached ${f.label}. Added ${tok(f.tokens)} tokens.`, used)
  }
  const compact = () => {
    const c = compactItems(items, summarize)
    if (!c) return
    setOrigin(layout.usedCells)
    setItems(c.items)
    setStatus({ text: `Compacted. Folded ${tok(c.folded)} tokens into a ${tok(c.summary)} summary.`, icon: true })
    onCompact?.({ folded: c.folded, summary: c.summary, before: used, after: total(c.items), automatic: false })
    onItemsChange?.(c.items)
  }
  const pick = (id: string) => {
    const m = models.find((x) => x.id === id)
    if (!m || m.id === model.id) return
    setModelId(id)
    setOrigin(0)
    onModelChange?.(m)
    let final = items
    let message = `Switched to ${m.name}. Window is ${tok(m.window)} tokens.`
    if (total(items) > threshold * m.window) {
      const c = compactItems(items, summarize)
      if (c) {
        final = c.items
        message += ` Compacted to fit: folded ${tok(c.folded)} tokens.`
        onCompact?.({ folded: c.folded, summary: c.summary, before: used, after: total(final), automatic: true })
        setItems(final)
        onItemsChange?.(final)
      }
    }
    setStatus({ text: message, icon: true })
  }

  const rows: { key: string; name: string; tokens: number; none?: boolean }[] = [
    ...order.map((c) => ({ key: c, name: names[c], tokens: sums[c], none: c === 'summary' && sums[c] === 0 })),
    { key: 'free', name: 'Free', tokens: free },
    { key: 'reserve', name: 'Reserved for output', tokens: model.reserve },
  ]
  const children: ReactNode[] = []
  layout.kinds.forEach((k, i) => {
    if (i > 0 && i === thresholdRow * COLS) children.push(<span key="threshold" className={s.threshold} aria-hidden="true" />)
    const wave = Math.min(58, Math.abs(i - origin))
    children.push(<span key={i} className={s.cell} data-k={k} data-late={i >= thresholdRow * COLS || undefined} data-dim={(hover && hover !== k) || undefined} style={{ '--n': wave } as CSSProperties} />)
  })

  return (
    <section className={cx(s.root, className)} data-reduced={reduced || undefined} aria-label="Context window">
      <header className={s.head}>
        <div className={s.readout}>
          <div className={s.big}>
            <span className={s.bigNum}><InlineCounter value={big.v} decimals={big.d} suffix={big.s} /></span>
            <span className={s.of}>of {tok(model.window)} tokens</span>
          </div>
          <div className={s.sub}><TextMorph>{`${Math.round((used / model.window) * 100)}% used • ${tok(free)} free`}</TextMorph></div>
        </div>
        <Menu.Root>
          <Menu.Trigger className={s.model}>
            <span className={s.sr}>Model: </span>
            <span className={s.mark}>{model.mark}</span>
            <span className={s.modelName}>{model.name}</span>
            <span className={s.modelWin}>{tok(model.window)}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content className={s.menu} align="end" sideOffset={6} collisionPadding={12} loop>
              <Menu.RadioGroup value={model.id} onValueChange={pick}>
                {models.map((m) => (
                  <Menu.RadioItem key={m.id} value={m.id} className={s.menuItem}>
                    <span className={s.mark}>{m.mark}</span>
                    <span className={s.grow}>{m.name}</span>
                    <span className={s.modelWin}>{tok(m.window)}</span>
                    <Menu.ItemIndicator className={s.check}><Check size={14} aria-hidden="true" /></Menu.ItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </header>

      <div className={s.grid} role="img" aria-label={description} data-focus={hover || undefined}>{children}</div>
      <div className={s.notes}>
        <span>Each cell is {tok(Math.round(cellTokens))} tokens</span>
        <span className={s.key}><i aria-hidden="true" /> Compacts at {Math.round(threshold * 100)}%</span>
      </div>

      <ul className={s.legend} aria-label="Context parts">
        {rows.map((r) => (
          <li key={r.key} className={s.legendRow} onPointerEnter={() => setHover(r.key as ContextCategory)} onPointerLeave={() => setHover(null)}>
            <i className={s.swatch} data-k={r.key} aria-hidden="true" />
            <span className={s.legendName}>{r.name}</span>
            {r.none ? <span className={s.none}>None yet</span> : <span className={s.tokens}><TextMorph>{tok(r.tokens)}</TextMorph></span>}
            <span className={s.percent}>{r.none ? '' : <TextMorph>{pct(r.tokens, model.window)}</TextMorph>}</span>
          </li>
        ))}
      </ul>

      <div className={s.status} role="status" aria-live="polite" id={`${uid}-status`}>
        <AnimatePresence mode="wait" initial={false}>
          {status && <motion.span key={status.text} className={s.statusText} {...fade}><Check size={14} aria-hidden="true" />{status.text}</motion.span>}
        </AnimatePresence>
      </div>

      <footer className={s.actions}>
        <button type="button" className={cx(s.btn, s.primary)} onClick={send}><Send size={16} aria-hidden="true" />Send<span className={s.sr}> message</span></button>
        <button type="button" className={cx(s.btn, s.outline)} onClick={attach}><Paperclip size={16} aria-hidden="true" />Attach<span className={s.sr}> file</span></button>
        <span className={s.spacer} />
        <button type="button" className={cx(s.btn, s.ghost)} onClick={compact} disabled={items.filter((i) => i.category === 'messages').length < 2}><Minimize2 size={16} aria-hidden="true" />Compact<span className={s.sr}> now</span></button>
      </footer>
    </section>
  )
}
