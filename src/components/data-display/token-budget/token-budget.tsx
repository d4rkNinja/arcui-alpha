'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Minimize2, Paperclip, Send } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { fade } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { Button } from '../../actions/button/button'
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
  { id: 'large', name: 'Atlas Large', window: 640_000, reserve: 48_000, mark: mark('large', 'accent') },
  { id: 'mini', name: 'Atlas Mini', window: 256_000, reserve: 32_000, mark: mark('mini', 'accent') },
  { id: 'long', name: 'Atlas Long', window: 1_500_000, reserve: 96_000, mark: mark('long', 'accent') },
]
const sampleItems: ContextItem[] = [
  { id: 'sys', category: 'system', label: 'Instructions for the support assistant', tokens: 3_200 },
  { id: 't1', category: 'tools', label: 'Ticket search tools', tokens: 14_500 },
  { id: 't2', category: 'tools', label: 'Billing tools', tokens: 9_300 },
  { id: 'f1', category: 'files', label: 'refund-policy.md and 7 more files', tokens: 41_000 },
  { id: 'f2', category: 'files', label: 'API reference', tokens: 17_500 },
  { id: 'f3', category: 'files', label: 'Pricing notes', tokens: 22_800 },
  ...[11_000, 28_500, 33_000, 19_400, 44_200, 26_100, 15_700, 37_800, 9_600].map((tokens, i): ContextItem => ({ id: `m${i}`, category: 'messages', label: `Message ${i + 1}`, tokens })),
]
const sampleTurns: ContextTurn[] = [
  { label: 'Why was invoice 2041 charged twice', tokens: 21_000 },
  { label: 'Draft a reply that offers the refund', tokens: 34_500 },
  { label: 'List the other accounts with the same problem', tokens: 16_800 },
]
const sampleFiles: ContextTurn[] = [
  { label: 'june-invoices.csv', tokens: 29_000 },
  { label: 'incident-notes.md', tokens: 12_400 },
  { label: 'webhook-log.txt', tokens: 36_000 },
]

/** Ticks across the meter. Each stands for an equal share of the window. */
const TICKS = 80

const order: ContextCategory[] = ['system', 'tools', 'files', 'summary', 'messages']
const names: Record<ContextCategory, string> = { system: 'System prompt', tools: 'Tools', files: 'Files', summary: 'Summary', messages: 'Messages' }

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

/** Props for the context window meter. */
export type TokenBudgetProps = {
  /** Models to switch between, with their window and output reserve in tokens. */
  models?: ContextModel[]
  /** The model shown first. Defaults to the first model. */
  defaultModelId?: string
  /** Called when someone switches models. */
  onModelChange?: (model: ContextModel) => void
  /** What is in the window, grouped by category along the meter. */
  items?: ContextItem[]
  /** Fraction of the window at which earlier messages are compacted on their own. */
  threshold?: number
  /** Turns that Send adds, in order. */
  turns?: ContextTurn[]
  /** Files that Attach file adds to the window, in order. */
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

/** What fills an assistant’s context window: a tick meter with the compaction line, a ledger that lights its share of the meter, and send, attach and compact. Sample data. */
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
  const description = `${model.name}, ${tok(used)} of ${tok(model.window)} tokens in use. ${order.map((c) => `${names[c]} ${tok(sums[c])}`).join(', ')}. Free ${tok(free)}. ${tok(model.reserve)} reserved for the reply. Earlier messages compact at ${Math.round(threshold * 100)} percent.`

  const commit = (next: ContextItem[], m: ContextModel, say: string, before: number) => {
    let final = next
    let message = say
    if (total(final) > threshold * m.window) {
      const c = compactItems(final, summarize)
      if (c) {
        final = c.items
        message = `The window passed the limit, so ${tok(c.folded)} of earlier messages became a ${tok(c.summary)} summary.`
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
    commit(next, model, `${f.label} attached. It takes ${tok(f.tokens)} tokens.`, used)
  }
  const compact = () => {
    const c = compactItems(items, summarize)
    if (!c) return
    setItems(c.items)
    setStatus({ text: `Compacted ${tok(c.folded)} of messages into a ${tok(c.summary)} summary.`, icon: true })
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
        message += ` It was too full, so ${tok(c.folded)} of earlier messages were compacted.`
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
    { key: 'reserve', name: 'Reserved for the reply', tokens: model.reserve },
  ]
  const canCompact = items.filter((i) => i.category === 'messages').length >= 2

  // Each tick takes the category that covers its middle, so small categories still get one.
  const bounds: { key: ContextCategory; end: number }[] = []
  let running = 0
  for (const c of order) {
    if (!sums[c]) continue
    running += Math.max(1, Math.round((sums[c] / model.window) * TICKS))
    bounds.push({ key: c, end: running })
  }
  const reserved = Math.max(1, Math.round((model.reserve / model.window) * TICKS))
  const ticks = Array.from({ length: TICKS }, (_, i) => bounds.find((b) => i < b.end)?.key ?? (i >= TICKS - reserved ? 'reserve' : 'free'))

  return (
    <section className={cx(s.root, className)} aria-label="Context window">
      <header className={s.head}>
        <div>
          <h3 className={s.title}>Context window</h3>
          <p className={s.headline}>
            <span className={s.bigNum}><InlineCounter value={big.v} decimals={big.d} suffix={big.s} /></span>
            <span className={s.of}>of {tok(model.window)} tokens</span>
          </p>
          <div className={s.sub}><TextMorph>{`${Math.round((used / model.window) * 100)}% used, ${tok(free)} free`}</TextMorph></div>
        </div>
        <Menu.Root>
          <Menu.Trigger className={s.model}>
            <span className={s.sr}>Model: </span>
            <span className={s.mark}>{model.mark}</span>
            <span className={s.modelName}>{model.name}</span>
            <span className={s.modelWin}>{tok(model.window)}</span>
            <ChevronDown size={iconSize.sm} aria-hidden="true" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content className={s.menu} align="end" sideOffset={6} collisionPadding={12} loop>
              <Menu.RadioGroup value={model.id} onValueChange={pick}>
                {models.map((m) => (
                  <Menu.RadioItem key={m.id} value={m.id} className={s.menuItem}>
                    <span className={s.mark}>{m.mark}</span>
                    <span className={s.grow}>{m.name}</span>
                    <span className={s.modelWin}>{tok(m.window)}</span>
                    <span className={s.check}><Menu.ItemIndicator><Check size={iconSize.sm} aria-hidden="true" /></Menu.ItemIndicator></span>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </header>

      <div className={s.meterBox}>
        <div className={s.meter} role="img" aria-label={description} data-focus={hover || undefined}>
          {ticks.map((kind, i) => (
            <span key={i} className={s.tick} data-k={kind} data-dim={(hover && hover !== kind) || undefined} style={{ transitionDelay: hover ? undefined : `calc(var(--delay-follow) * ${(i % 20) / 8})` }} />
          ))}
          <span className={s.limit} style={{ left: `${threshold * 100}%` }} />
        </div>
        <div className={s.scale}>
          <span>0</span>
          <span className={s.fold} style={{ left: `${threshold * 100}%`, translate: `-${threshold * 100}% 0` }}>Compacts at {Math.round(threshold * 100)}%</span>
          <span>{tok(model.window)}</span>
        </div>
      </div>

      <div className={s.legendBox}>
        <GlideHighlight hover="li" className={s.highlight} />
        <ul className={s.legend} aria-label="What fills the window">
          {rows.map((r) => (
            <li key={r.key} className={s.legendRow} tabIndex={0} onPointerEnter={() => setHover(r.key as ContextCategory)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.key as ContextCategory)} onBlur={() => setHover(null)}>
              <i className={s.swatch} data-k={r.key} aria-hidden="true" />
              <span className={s.legendName}>{r.name}</span>
              {r.none ? <span className={s.none}>None yet</span> : <span className={s.tokens}><TextMorph>{tok(r.tokens)}</TextMorph></span>}
              <span className={s.percent}>{r.none ? '' : <TextMorph>{pct(r.tokens, model.window)}</TextMorph>}</span>
            </li>
          ))}
        </ul>
      </div>

      <footer className={s.foot}>
        <div className={s.actions}>
          <Button onClick={send}><Send size={iconSize.sm} aria-hidden="true" />Send<span className={s.sr}> message</span></Button>
          <Button variant="secondary" onClick={attach}><Paperclip size={iconSize.sm} aria-hidden="true" />Attach<span className={s.sr}> a file</span></Button>
          <Button variant="ghost" className={s.compact} onClick={compact} disabled={!canCompact}><Minimize2 size={iconSize.sm} aria-hidden="true" />Compact<span className={s.sr}> earlier messages</span></Button>
        </div>
        <div className={s.status} role="status" aria-live="polite" id={`${uid}-status`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={status?.text ?? 'idle'} className={s.statusText} {...fade}>
              {status ? <Check size={iconSize.sm} aria-hidden="true" /> : null}
              <span>{status?.text ?? 'Sends and attachments here are simulated.'}</span>
            </motion.span>
          </AnimatePresence>
        </div>
      </footer>
    </section>
  )
}
