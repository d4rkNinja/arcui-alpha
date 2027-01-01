'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Link2, RotateCcw, Square, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Fragment, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { collapse as collapseMotion } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { ActionMenu } from '../../components/actions/action-menu/action-menu'
import { InputGroup, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { cx } from '../../utilities/cx'
import { ModelGlyph } from './answer-card-art'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import s from './answer-card.module.css'

export interface AnswerSource {
  id: string
  title: string
  site: string
  snippet?: string
}
export interface AnswerUnit {
  kind: 'p' | 'li'
  /** Inline text: **bold** and [n] citations, where [n] points at sources[n - 1]. */
  text: string
}
export interface AnswerFeedback {
  value: 'up' | 'down' | null
  reason?: string
  question: string
  model: string
  version: number
}
type Mode = 'answer' | 'retry' | 'concise' | 'detailed' | 'model'
interface Version {
  units: AnswerUnit[]
  model: string
  tokens: number
  seconds: number
  thought: number
  mode: Mode
  /** Set when the reply was stopped: how many words had arrived. */
  stoppedAt?: number
}

export const answerSources: AnswerSource[] = [
  { id: 'rfc', title: 'RFC: usage-based billing', site: 'Engineering docs', snippet: 'Meter events for a full cycle before any invoice uses them.' },
  { id: 'finance', title: 'Finance review, March', site: 'Meeting notes', snippet: 'Customers want to see an estimate before the first charge lands.' },
  { id: 'support', title: 'Billing questions, last 90 days', site: 'Support inbox', snippet: 'Surprise totals are the most common billing complaint.' },
  { id: 'metering', title: 'Metering service guide', site: 'Developer portal', snippet: 'Usage events are idempotent and can be replayed for 35 days.' },
  { id: 'interviews', title: 'Pricing interviews', site: 'Research library', snippet: 'Teams accept usage pricing when they can trial it next to their plan.' },
  { id: 'changelog', title: 'Invoice format changes', site: 'Changelog', snippet: 'Line items now carry a unit, a quantity and a unit price.' },
  { id: 'checklist', title: 'Launch checklist', site: 'Project board', snippet: 'Alert each workspace at 80 percent of its budget.' },
  { id: 'faq', title: 'Customer FAQ draft', site: 'Shared drive', snippet: 'Sample source. Replace it with your own.' },
]
const reasoning = 'The question is about rollout order. The RFC and the metering guide both want measurement before charging. Support and finance notes show surprise totals are the main risk, so an estimate and a budget alert come before the first invoice.'
const base: AnswerUnit[] = [
  { kind: 'p', text: 'Run usage billing beside the current plans for one full cycle before you charge anyone. [5]' },
  { kind: 'li', text: '**Meter first.** Record every workspace and compare the totals with today\'s invoices. [4] [1]' },
  { kind: 'li', text: '**Show the estimate** on the billing page before the first charge. [2] [3]' },
  { kind: 'li', text: '**Set a budget alert** at 80 percent so nobody is surprised. [7]' },
]
const concise: AnswerUnit[] = [
  { kind: 'p', text: 'Measure for one cycle, then charge. [5]' },
  { kind: 'li', text: '**Meter** before invoicing. [1]' },
  { kind: 'li', text: '**Warn** at 80 percent of budget. [7]' },
]
const detailed: AnswerUnit[] = [
  ...base,
  { kind: 'li', text: '**Replay late events** within the 35 day window before closing an invoice. [4]' },
  { kind: 'li', text: '**Update line items** so each one shows quantity and unit price. [6]' },
]
const generic: AnswerUnit[] = [
  { kind: 'p', text: 'This is a sample answer. Connect your own model to replace it. [8]' },
  { kind: 'li', text: '**Start small** with a few workspaces before everyone. [5]' },
]
export const answerFollowUps = ['How do we price the first usage tier?', 'What should the estimate show on day one?', 'Which workspaces should pilot it first?']
export const answerModels = ['Atlas Large', 'Atlas Mini', 'Atlas Reason', 'Beacon 2']
const unitsFor = (mode: Mode, asked: string, original: string): AnswerUnit[] => (asked !== original ? generic : mode === 'concise' ? concise : mode === 'detailed' ? detailed : base)
const wordsOf = (u: AnswerUnit) => u.text.split(/(\s+)/).filter(Boolean)
const toneOf = (n: number) => `var(--series-${((n - 1) % 4) + 1})`
const kindOf = (model: string) => (model.includes('Mini') ? 'seed' : 'leaf')

/** Sentence text with bold and citation chips. A citation lights the sentence it supports. */
function Inline({ text, sources, onLight, lit }: { text: string; sources: AnswerSource[]; onLight: (n: number | null) => void; lit: number | null }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
        const cite = /^\[(\d+)\]$/.exec(part)
        if (cite) {
          const n = Number(cite[1])
          const src = sources[n - 1]
          if (!src) return null
          return (
            <Tooltip key={i} content={<span className={s.tip}><b>{src.title}</b><span>{src.snippet ?? src.site}</span></span>}>
              {/* reuse-ok: a citation chip inside running text; Button heights would break the line */}
              <button type="button" className={s.cite} data-lit={lit === n || undefined} aria-label={`Source ${n}: ${src.title}, ${src.site}`} onMouseEnter={() => onLight(n)} onMouseLeave={() => onLight(null)} onFocus={() => onLight(n)} onBlur={() => onLight(null)}>
                {n}
              </button>
            </Tooltip>
          )
        }
        return part.startsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}

function Morph({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={id} className={s.morph} initial={reduce ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: reduce ? 0 : duration.instant } }} transition={reduce ? { duration: duration.instant * 0 } : { duration: duration.fast, ease: easing.enter }}>
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

export interface AnswerCardProps {
  /** The question. */
  question?: string
  /** Sources, numbered in order: [1] in the text is the first. */
  sources?: AnswerSource[]
  /** Reasoning summary shown in the closing disclosure. */
  thinking?: string
  /** Suggested next questions, opened from the composer. */
  followUps?: string[]
  /** Called with feedback on a happy face, a sad face with a reason, and null when taken back. */
  onFeedback?: (feedback: AnswerFeedback) => void
  /** Called when a question is asked from the composer or the ideas list. */
  onFollowUp?: (question: string) => void
  /** Returns the link that the share button copies. */
  onShare?: (info: { question: string; version: number }) => string
  /** Class on the root element. */
  className?: string
}

/** One AI answer set like a clean article: thinking time, sources, a cited answer whose citations light the sentence they support, reply actions, related questions and a follow-up field. Sample content. */
export function AnswerCard({ question: initialQuestion = 'How should we roll out usage-based billing?', sources = answerSources, thinking = reasoning, followUps = answerFollowUps, onFeedback, onFollowUp, onShare, className }: AnswerCardProps) {
  const reduce = useReducedMotion()
  const later = useTimeout()
  const uid = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const composer = useRef<HTMLInputElement>(null)
  const carryOn = useRef<HTMLButtonElement>(null)
  const [question, setQuestion] = useState(initialQuestion)
  const [versions, setVersions] = useState<Version[]>([])
  const [idx, setIdx] = useState(0)
  const [phase, setPhase] = useState<'thinking' | 'writing' | 'done'>('thinking')
  const [tick, setTick] = useState(0)
  const [count, setCount] = useState(0)
  const [pending, setPending] = useState<{ mode: Mode; model: string }>({ mode: 'answer', model: answerModels[0] })
  const [openReason, setOpenReason] = useState(false)
  const [openSources, setOpenSources] = useState(false)
    const [lit, setLit] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null)
  const [copied, setCopied] = useState<'copy' | 'share' | null>(null)
  const [draft, setDraft] = useState('')
  const [live, setLive] = useState('')
  const [dir, setDir] = useState(1)

  const units = useMemo(() => unitsFor(pending.mode, question, initialQuestion), [pending.mode, question, initialQuestion])
  const streaming = phase === 'thinking' || phase === 'writing'
  const shownVersion = !streaming && versions.length ? versions[idx] : null
  const activeUnits = shownVersion ? shownVersion.units : units
  const total = useMemo(() => activeUnits.reduce((n, u) => n + wordsOf(u).length, 0), [activeUnits])
  const visible = shownVersion?.stoppedAt ?? (shownVersion || phase === 'done' ? total : count)
  const stopped = !streaming && shownVersion?.stoppedAt !== undefined
  const model = shownVersion?.model ?? pending.model

  useInterval(() => {
    const t = tick + 1
    setTick(t)
    if (phase === 'thinking') {
      if (t >= 30) { setPhase('writing'); setLive('Writing the answer') }
      return
    }
    const next = Math.min(total, count + 6 + (t % 6))
    setCount(next)
    if (next >= total) {
      setPhase('done')
      setVersions((v) => [...v, { units, model: pending.model, mode: pending.mode, tokens: pending.mode === 'answer' && units === base ? 97 : Math.round(total * 1.4), seconds: units === base ? 7.8 : Math.round((5 + total * 0.2) * 10) / 10, thought: 6 }])
      setIdx(versions.length)
      setLive('Reply is finished')
    }
  }, streaming ? 34 : null)

  const ask = (q: string, mode: Mode = 'answer', nextModel = pending.model, fresh = true) => {
    setQuestion(q)
    if (fresh) { setVersions([]); setIdx(0); setFeedback(null) }
    setPending({ mode, model: nextModel })
    setTick(0)
    setCount(0)
    setPhase('thinking')
    setLit(null)
    setLive('Reading the sources')
  }
  const rewrote = useRef(false)
  const regenerate = (mode: Mode, nextModel = pending.model) => {
    rewrote.current = true
    ask(question, mode, nextModel, false)
  }
  // The menu's trigger is off while the reply streams, so focus goes to the question instead of the page.
  const rewriteClosed = (open: boolean) => {
    if (open || !rewrote.current) return
    rewrote.current = false
    later(() => heading.current?.focus({ preventScroll: true }), 320)
  }
  // A stopped reply is kept as its own version, so it can be read, compared or carried on.
  const stop = () => {
    const words = phase === 'thinking' ? 0 : count
    setVersions((v) => [...v, { units, model: pending.model, mode: pending.mode, tokens: Math.round(words * 1.4), seconds: words ? Math.round((6 + (2 * words) / total) * 10) / 10 : Math.round(tick * 2) / 10, thought: words ? 6 : Math.round(tick * 2) / 10, stoppedAt: words }])
    setIdx(versions.length)
    setPhase('done')
    setLive('Reply stopped')
    // The stop button is about to disable itself, so focus moves to the way back in.
    later(() => carryOn.current?.focus({ preventScroll: true }), 0)
  }
  const resume = () => {
    const from = versions[idx]
    if (from?.stoppedAt === undefined) return
    setVersions((v) => v.filter((_, i) => i !== idx))
    setPending({ mode: from.mode, model: from.model })
    setCount(from.stoppedAt)
    setTick(from.stoppedAt ? 30 : 0)
    setPhase(from.stoppedAt ? 'writing' : 'thinking')
    setLive('Carrying on with the reply')
  }
  const flash = (k: 'copy' | 'share', msg: string) => {
    setCopied(k)
    setLive(msg)
    later(() => setCopied(null), 1600)
  }
  const plain = activeUnits.map((u) => u.text.replace(/\*\*/g, '').replace(/\s*\[\d+\]/g, '')).join(' ')
  const writeClip = (text: string) => {
    try { void navigator.clipboard?.writeText(text).catch(() => undefined) } catch { /* clipboard refused */ }
  }
  const doCopy = () => {
    writeClip(plain)
    flash('copy', 'Reply text copied')
  }
  const doShare = () => {
    const link = onShare?.({ question, version: idx }) ?? 'https://example.com/answers/sample'
    writeClip(link)
    flash('share', onShare ? 'Link copied' : 'Sample link copied')
  }
  const rate = (v: 'up' | 'down', reason?: string) => {
    const next = feedback === v && !reason ? null : v
    setFeedback(next)
    onFeedback?.({ value: next, reason, question, model, version: idx })
    setLive(next ? 'Thanks, your rating was sent' : 'Rating taken back')
  }
  const sendFollow = (q: string) => {
    if (!q.trim()) return
    onFollowUp?.(q)
    ask(q)
    later(() => heading.current?.focus(), 50)
  }

  const lastUnits = (list: AnswerUnit[]) => {
    let left = visible
    const out: { u: AnswerUnit; text: string; key: number }[] = []
    list.forEach((u, key) => {
      if (left <= 0) return
      const w = wordsOf(u)
      out.push({ u, text: w.slice(0, left).join(''), key })
      left -= w.length
    })
    return out
  }
  const rendered = lastUnits(activeUnits)
  const grouped: ({ kind: 'p'; items: typeof rendered } | { kind: 'ul'; items: typeof rendered })[] = []
  rendered.forEach((r) => {
    const last = grouped[grouped.length - 1]
    if (r.u.kind === 'li') { if (last?.kind === 'ul') last.items.push(r); else grouped.push({ kind: 'ul', items: [r] }) }
    else grouped.push({ kind: 'p', items: [r] })
  })
  const thoughtFor = shownVersion?.thought ?? 6

  const collapse = reduce ? {} : { ...collapseMotion }

  return (
    <section data-house className={cx(s.root, className)} aria-label={question} aria-busy={streaming}>
      <h2 ref={heading} tabIndex={-1} className={s.question}>{question}</h2>

      <div className={s.context}>
        {/* reuse-ok: a quiet inline disclosure for the reasoning */}
        <button type="button" className={s.toggle} aria-expanded={openReason} aria-controls={`${uid}-reason`} onClick={() => setOpenReason(!openReason)}>
          {phase === 'thinking' ? <span className={s.shimmer}>Thinking</span> : <span>Thought for {thoughtFor}s</span>}
          <ChevronDown size={iconSize.sm} aria-hidden className={s.chev} data-open={openReason || undefined} />
        </button>
        {/* reuse-ok: the stacked source marks and count are one disclosure target */}
        <button type="button" className={s.toggle} aria-expanded={openSources} aria-controls={`${uid}-sources`} onClick={() => setOpenSources(!openSources)}>
          <span className={s.stack} aria-hidden>
            {sources.slice(0, 4).map((src, i) => <i key={src.id} className={s.mark} style={{ ['--tone' as string]: toneOf(i + 1) }}>{src.site.charAt(0)}</i>)}
          </span>
          <span>{sources.length} sources</span>
          <ChevronDown size={iconSize.sm} aria-hidden className={s.chev} data-open={openSources || undefined} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {openReason && (
          <motion.div id={`${uid}-reason`} className={s.clip} {...collapse}>
            <p className={s.reasonText}>{thinking}</p>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {openSources && (
          <motion.div id={`${uid}-sources`} className={s.clip} {...collapse}>
            <ol className={s.sources} aria-label="Sources">
              {sources.map((src, i) => (
                <li key={src.id} className={s.source} data-lit={lit === i + 1 || undefined} onMouseEnter={() => setLit(i + 1)} onMouseLeave={() => setLit(null)}>
                  <span className={s.mark} style={{ ['--tone' as string]: toneOf(i + 1) }} aria-hidden>{i + 1}</span>
                  <span className={s.srcText}><b>{src.title}</b><span>{src.site}</span></span>
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={s.answer}>
        {phase === 'thinking' ? (
          <div className={s.skeleton} aria-hidden><span /><span /><span /><span /></div>
        ) : (
          <motion.div key={`-${shownVersion ? idx : versions.length}`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>
            {grouped.map((g, gi) =>
              g.kind === 'p' ? (
                <p key={gi} className={s.p}>
                  <span className={s.sentence} data-lit={(lit !== null && g.items[0].text.includes(`[${lit}]`)) || undefined}>
                    <Inline text={g.items[0].text} sources={sources} onLight={setLit} lit={lit} />
                  </span>
                </p>
              ) : (
                <ul key={gi} className={s.ul}>
                  {g.items.map((r) => (
                    <li key={r.key}>
                      <span className={s.sentence} data-lit={(lit !== null && r.text.includes(`[${lit}]`)) || undefined}>
                        <Inline text={r.text} sources={sources} onLight={setLit} lit={lit} />
                      </span>
                    </li>
                  ))}
                </ul>
              ),
            )}
          </motion.div>
        )}
      </div>

      {stopped && (
        <p className={s.note}>
          {visible ? 'Stopped before it finished.' : 'Stopped before the first word.'}
          <Button ref={carryOn} type="button" variant="soft" size="sm" onClick={resume}>Carry on</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => regenerate('retry')}>Try again</Button>
        </p>
      )}

      <div className={s.replyBar}>
        <div className={s.actions} role="group" aria-label="Reply actions" data-streaming={streaming || undefined}>
          <Tooltip content={copied === 'copy' ? 'Copied' : 'Copy'}>
            <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Copy text" disabled={streaming} onClick={doCopy}>
              <Morph id={copied === 'copy' ? 'ok' : 'cp'}>{copied === 'copy' ? <Check size={iconSize.md} aria-hidden /> : <Copy size={iconSize.md} aria-hidden />}</Morph>
            </Button>
          </Tooltip>
          <ActionMenu
            trigger={<Button type="button" variant="ghost" size="sm" iconOnly aria-label="Rewrite" disabled={streaming}><RotateCcw size={iconSize.md} aria-hidden /></Button>}
            announce={false}
            onOpenChange={rewriteClosed}
            actions={[
              ...([['retry', 'Try again'], ['concise', 'Shorter'], ['detailed', 'Longer']] as const).map(([m, label]) => ({ id: m, label, run: () => { setDir(1); regenerate(m) } })),
              ...answerModels.map((m) => ({ id: m, label: m, group: 'Switch model', icon: m === model ? <Check size={iconSize.md} aria-hidden /> : undefined, description: m === model ? 'Current' : undefined, run: () => { setDir(1); regenerate('model', m) } })),
            ]}
          />
          <Button type="button" variant="ghost" size="sm" iconOnly className={s.vote} aria-label="Mark as useful" aria-pressed={feedback === 'up'} disabled={streaming} onClick={() => rate('up')}>
            <ThumbsUp size={iconSize.md} aria-hidden />
          </Button>
          <ActionMenu
            announce={false}
            trigger={<Button type="button" variant="ghost" size="sm" iconOnly className={s.vote} aria-label="Mark as not useful" aria-pressed={feedback === 'down'} disabled={streaming}><ThumbsDown size={iconSize.md} aria-hidden /></Button>}
            actions={['Wrong facts', 'Not useful', 'Too long', 'Something else'].map((r) => ({ id: r, label: r, group: 'What went wrong?', run: () => rate('down', r) }))}
          />
          <Tooltip content={copied === 'share' ? 'Link copied' : 'Share'}>
            <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Share link" disabled={streaming} onClick={doShare}>
              <Morph id={copied === 'share' ? 'ok' : 'ln'}>{copied === 'share' ? <Check size={iconSize.md} aria-hidden /> : <Link2 size={iconSize.md} aria-hidden />}</Morph>
            </Button>
          </Tooltip>
          {versions.length > 1 && !streaming && (
            <span className={s.versions}>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Previous version" aria-disabled={idx === 0 || undefined} onClick={() => { if (idx > 0) { setDir(-1); setIdx(idx - 1) } }}><ChevronLeft size={iconSize.md} aria-hidden /></Button>
              <span className={s.vnum} aria-label={`Version ${idx + 1} of ${versions.length}`}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={idx} initial={reduce ? false : { opacity: 0, y: 6 * dir }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 * dir }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>{idx + 1}</motion.span>
                </AnimatePresence>
                /{versions.length}
              </span>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Next version" aria-disabled={idx >= versions.length - 1 || undefined} onClick={() => { if (idx < versions.length - 1) { setDir(1); setIdx(idx + 1) } }}><ChevronRight size={iconSize.md} aria-hidden /></Button>
            </span>
          )}
        </div>
        <p className={s.meta}>
          <span className={s.model}><ModelGlyph kind={kindOf(model)} size={14} />{model}</span>
          <span>{shownVersion ? `${shownVersion.tokens} tokens` : 'Writing the reply'}</span>
          {shownVersion && <span>{shownVersion.seconds.toFixed(1)}s</span>}
          <span>Simulated</span>
        </p>
      </div>

      <div className={s.related}>
        <h3 className={s.relatedTitle}>Related</h3>
        <ul>
          <GlideHighlight hover="[data-glide-row]" className={s.glide} />
          {followUps.map((q) => (
            <li key={q}>
              {/* reuse-ok: the whole suggestion row is one hit area and long questions wrap */}
              <button type="button" data-glide-row="" className={s.relatedBtn} disabled={streaming} onClick={() => sendFollow(q)}>
                <span>{q}</span>
                <ArrowRight size={iconSize.md} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <form className={s.composer} onSubmit={(e) => { e.preventDefault(); if (streaming) { stop(); return } sendFollow(draft); setDraft('') }}>
        <InputGroup className={s.input}>
          <InputGroupInput ref={composer} aria-label="Ask a follow-up question" placeholder="Ask a follow-up" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </InputGroup>
        <Button variant="primary" iconOnly type="submit" className={s.send} aria-label={streaming ? 'Stop' : 'Send'} aria-disabled={(!streaming && !draft.trim()) || undefined}>
          <Morph id={streaming ? 's' : 'a'}>{streaming ? <Square size={iconSize.xs} fill="currentColor" aria-hidden /> : <ArrowUp size={iconSize.md} aria-hidden />}</Morph>
        </Button>
      </form>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </section>
  )
}
