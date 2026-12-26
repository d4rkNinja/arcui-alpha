'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, ArrowUp, Check, ChevronDown, Copy, Link2, RotateCcw, Square, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react'
import { collapse as collapseMotion, transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { ModelMark } from './model-picker'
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
}

export const answerSources: AnswerSource[] = [
  { id: 'webdev', title: 'Passkey form autofill', site: 'web.dev', snippet: 'Autofill suggests a passkey in the same field people use for a username.' },
  { id: 'mdn', title: 'Web Authentication API', site: 'MDN Web Docs', snippet: 'Conditional mediation lets the browser offer saved passkeys inline.' },
  { id: 'fido', title: 'Passkey deployment guide', site: 'FIDO Alliance', snippet: 'Measure enrollment, sign-in success and fallbacks at each stage.' },
  { id: 'apple', title: 'Supporting passkeys', site: 'Apple Developer', snippet: 'Test recovery on a second device before removing a password.' },
  { id: 'nist', title: 'Digital identity guidelines', site: 'NIST', snippet: 'Keep an existing authenticator available during a transition.' },
  { id: 'google', title: 'Passkey adoption patterns', site: 'Google Identity', snippet: 'Prompt people to create a passkey right after they sign in.' },
  { id: 'vault', title: 'Account recovery with passkeys', site: 'Vaultline', snippet: 'Recovery must work without the original device.' },
  { id: 'notes', title: 'Rollout notes', site: 'Internal wiki', snippet: 'Sample source. Replace it with your own.' },
]
const reasoning = 'The question is about a safe rollout. The sources agree on three things: keep passwords working while people try passkeys, ask for a passkey after a successful sign in, and test recovery before passwords are retired.'
const base: AnswerUnit[] = [
  { kind: 'p', text: 'Keep passwords available while people try passkeys. [5]' },
  { kind: 'li', text: '**Invite** people to create a passkey after signing in. [6]' },
  { kind: 'li', text: '**Offer autofill** alongside saved passwords. [1] [2]' },
  { kind: 'li', text: '**Test recovery** on a second device before retiring passwords. [4]' },
]
const concise: AnswerUnit[] = [
  { kind: 'p', text: 'Run passkeys beside passwords at first. [5]' },
  { kind: 'li', text: '**Invite** after sign in. [6]' },
  { kind: 'li', text: '**Autofill** both. [1] [2]' },
]
const detailed: AnswerUnit[] = [
  ...base,
  { kind: 'li', text: '**Measure** enrollment, sign-in success and fallbacks before each stage. [3]' },
  { kind: 'li', text: '**Plan recovery** that does not depend on one device. [7]' },
]
const generic: AnswerUnit[] = [
  { kind: 'p', text: 'This is a sample answer. Connect your own model to replace it. [8]' },
  { kind: 'li', text: '**Start small** and measure before widening the rollout. [3]' },
]
export const answerFollowUps = ['How should account recovery work once passwords are optional?', 'What should we measure before each rollout stage?', 'How do people sign in on a device without their passkey?']
export const answerModels = ['Claude Opus 5.5', 'Sonnet 5.5', 'Haiku 5.5', 'Fable 5.1']
const unitsFor = (mode: Mode, asked: string, original: string): AnswerUnit[] => (asked !== original ? generic : mode === 'concise' ? concise : mode === 'detailed' ? detailed : base)
const wordsOf = (u: AnswerUnit) => u.text.split(/(\s+)/).filter(Boolean)
const toneOf = (n: number) => `var(--series-${((n - 1) % 4) + 1})`
const markOf = (model: string) => (model.startsWith('Claude') || model.startsWith('Sonnet') || model.startsWith('Haiku') ? 'burst' : 'spark')

/** Sentence text with bold and citation chips. A citation shows its source card on hover or focus. */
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
            <span key={i} className={s.citeWrap}>
              <button type="button" className={s.cite} data-lit={lit === n || undefined} style={{ ['--tone' as string]: toneOf(n) }} aria-label={`Source ${n}: ${src.title}, ${src.site}`} onMouseEnter={() => onLight(n)} onMouseLeave={() => onLight(null)} onFocus={() => onLight(n)} onBlur={() => onLight(null)}>
                {n}
              </button>
              <span className={s.card} role="tooltip">
                <b>{src.title}</b>
                <span>{src.site}</span>
              </span>
            </span>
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
  /** Reasoning summary shown under "Thought for". */
  thinking?: string
  /** Related questions under the answer. */
  followUps?: string[]
  /** Called with feedback on thumbs up, thumbs down with a reason, and null when taken back. */
  onFeedback?: (feedback: AnswerFeedback) => void
  /** Called when a question is asked from the composer or the related list. */
  onFollowUp?: (question: string) => void
  /** Returns the link that Share copies. */
  onShare?: (info: { question: string; version: number }) => string
  /** Class on the root element. */
  className?: string
}

/** One AI answer like an article: reasoning, sources, a streamed answer with citations, actions, related questions and a composer. Sample content. */
export function AnswerCard({ question: initialQuestion = 'How do we roll out passkeys without locking anyone out?', sources = answerSources, thinking = reasoning, followUps = answerFollowUps, onFeedback, onFollowUp, onShare, className }: AnswerCardProps) {
  const reduce = useReducedMotion()
  const later = useTimeout()
  const heading = useRef<HTMLHeadingElement>(null)
  const composer = useRef<HTMLInputElement>(null)
  const [question, setQuestion] = useState(initialQuestion)
  const [versions, setVersions] = useState<Version[]>([])
  const [idx, setIdx] = useState(0)
  const [phase, setPhase] = useState<'thinking' | 'writing' | 'done' | 'stopped'>('thinking')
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
  const visible = shownVersion || phase === 'done' ? total : count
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
      setVersions((v) => [...v, { units, model: pending.model, tokens: pending.mode === 'answer' && units === base ? 101 : Math.round(total * 1.5), seconds: units === base ? 10.1 : Math.round((6 + total * 0.2) * 10) / 10, thought: 9 }])
      setIdx(versions.length)
      setLive('Answer ready')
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
    setLive('Thinking')
  }
  const regenerate = (mode: Mode, nextModel = pending.model) => ask(question, mode, nextModel, false)
  const flash = (k: 'copy' | 'share', msg: string) => {
    setCopied(k)
    setLive(msg)
    later(() => setCopied(null), 1600)
  }
  const plain = activeUnits.map((u) => u.text.replace(/\*\*/g, '').replace(/\s*\[\d+\]/g, '')).join(' ')
  const doCopy = () => {
    void navigator.clipboard?.writeText(plain).catch(() => undefined)
    flash('copy', 'Answer copied')
  }
  const doShare = () => {
    const link = onShare?.({ question, version: idx }) ?? 'https://example.com/answers/sample'
    void navigator.clipboard?.writeText(link).catch(() => undefined)
    flash('share', onShare ? 'Link copied' : 'Sample link copied')
  }
  const rate = (v: 'up' | 'down', reason?: string) => {
    const next = feedback === v && !reason ? null : v
    setFeedback(next)
    onFeedback?.({ value: next, reason, question, model, version: idx })
    setLive(next ? 'Feedback sent' : 'Feedback removed')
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
  const thoughtFor = shownVersion?.thought ?? 9
  const meta = shownVersion ?? null

  return (
    <section className={`${s.root} ${className ?? ''}`} aria-label={question} aria-busy={streaming}>
      <div className={s.scroll}>
        <div className={s.col}>
          <h2 ref={heading} tabIndex={-1} className={s.question}>{question}</h2>

          <button type="button" className={s.rowBtn} aria-expanded={openReason} aria-controls="ac-reason" onClick={() => setOpenReason(!openReason)}>
            <Morph id={phase === 'thinking' ? 'think' : 'done'}>
              {phase === 'thinking' ? <span className={s.shimmer}>Thinking</span> : `Thought for ${thoughtFor}s`}
            </Morph>
            <ChevronDown size={14} aria-hidden className={s.chev} data-open={openReason || undefined} />
          </button>
          <AnimatePresence initial={false}>
            {openReason && (
              <motion.div id="ac-reason" className={s.panel} {...(reduce ? {} : collapseMotion)} exit={reduce ? undefined : collapseMotion.exit}>
                <p className={s.reasonText}>{thinking}</p>
              </motion.div>
            )}
          </AnimatePresence>

          <button type="button" className={s.rowBtn} aria-expanded={openSources} aria-controls="ac-sources" onClick={() => setOpenSources(!openSources)}>
            <span className={s.stack} aria-hidden>
              {sources.slice(0, 4).map((src, i) => (
                <span key={src.id} className={s.mark} style={{ ['--tone' as string]: toneOf(i + 1) }}>{src.site[0].toUpperCase()}</span>
              ))}
            </span>
            {sources.length} sources
            <ChevronDown size={14} aria-hidden className={s.chev} data-open={openSources || undefined} />
          </button>
          <AnimatePresence initial={false}>
            {openSources && (
              <motion.ul id="ac-sources" className={s.sources} {...(reduce ? {} : collapseMotion)} exit={reduce ? undefined : collapseMotion.exit}>
                {sources.map((src, i) => (
                  <li key={src.id} className={s.srcCard} data-lit={lit === i + 1 || undefined}>
                    <span className={s.mark} style={{ ['--tone' as string]: toneOf(i + 1) }} aria-hidden>{src.site[0].toUpperCase()}</span>
                    <span className={s.srcText}><b>{src.title}</b><span>{src.site}</span></span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>

          <motion.div className={s.answer} layout={!reduce} transition={transitions.spring}>
            {streaming && phase === 'thinking' ? (
              <div className={s.skeleton} aria-hidden><span /><span /><span /></div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={`${idx}-${pending.mode}-${question}-${shownVersion ? 'v' : 's'}`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>
                  {grouped.map((g, gi) =>
                    g.kind === 'p' ? (
                      <p key={gi} className={s.p} data-lit={g.items[0].text.includes(`[${lit}]`) || undefined}>
                        <Inline text={g.items[0].text} sources={sources} onLight={setLit} lit={lit} />
                      </p>
                    ) : (
                      <ul key={gi} className={s.ul}>
                        {g.items.map((r) => (
                          <li key={r.key} data-lit={(lit !== null && r.text.includes(`[${lit}]`)) || undefined}>
                            <Inline text={r.text} sources={sources} onLight={setLit} lit={lit} />
                          </li>
                        ))}
                      </ul>
                    ),
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </motion.div>

          {phase === 'stopped' && <p className={s.note}>Answer stopped. <button type="button" className={s.link} onClick={() => regenerate('retry')}>Try again</button></p>}

          <div className={s.actions}>
            <div className={s.btns}>
              <button type="button" className={s.icon} aria-label="Copy answer" disabled={streaming} onClick={doCopy}>
                <Morph id={copied === 'copy' ? 'ok' : 'cp'}>{copied === 'copy' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}</Morph>
              </button>
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" className={s.icon} aria-label="Regenerate" disabled={streaming}><RotateCcw size={16} aria-hidden /></button>
                </PopoverTrigger>
                <PopoverContent aria-label="Regenerate" className={s.menu}>
                  {([['retry', 'Try again'], ['concise', 'More concise'], ['detailed', 'More detailed']] as const).map(([m, label]) => (
                    <button key={m} type="button" className={s.menuItem} onClick={() => { setDir(1); regenerate(m) }}>{label}</button>
                  ))}
                  <span className={s.menuLabel}>Switch model</span>
                  {answerModels.map((m) => (
                    <button key={m} type="button" className={s.menuItem} aria-current={m === model || undefined} onClick={() => { setDir(1); regenerate('model', m) }}>{m}</button>
                  ))}
                </PopoverContent>
              </Popover>
              <button type="button" className={s.icon} aria-label="Good answer" aria-pressed={feedback === 'up'} disabled={streaming} onClick={() => rate('up')}>
                <ThumbsUp size={16} aria-hidden fill={feedback === 'up' ? 'currentColor' : 'none'} />
              </button>
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" className={s.icon} aria-label="Bad answer" aria-pressed={feedback === 'down'} disabled={streaming}>
                    <ThumbsDown size={16} aria-hidden fill={feedback === 'down' ? 'currentColor' : 'none'} />
                  </button>
                </PopoverTrigger>
                <PopoverContent aria-label="Why was it bad?" className={s.menu}>
                  {['Inaccurate', 'Not helpful', 'Too long', 'Other'].map((r) => (
                    <button key={r} type="button" className={s.menuItem} onClick={() => rate('down', r)}>{r}</button>
                  ))}
                </PopoverContent>
              </Popover>
              <button type="button" className={s.icon} aria-label="Copy share link" disabled={streaming} onClick={doShare}>
                <Morph id={copied === 'share' ? 'ok' : 'ln'}>{copied === 'share' ? <Check size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}</Morph>
              </button>
              {versions.length > 1 && !streaming && (
                <span className={s.versions}>
                  <button type="button" className={s.step} aria-label="Previous version" disabled={idx === 0} onClick={() => { setDir(-1); setIdx(idx - 1) }}>‹</button>
                  <span className={s.vnum} aria-label={`Version ${idx + 1} of ${versions.length}`}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={idx} initial={reduce ? false : { opacity: 0, y: 6 * dir }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 * dir }} transition={reduce ? { duration: duration.instant * 0 } : { duration: duration.fast, ease: easing.enter }}>{idx + 1}</motion.span>
                    </AnimatePresence>
                    /{versions.length}
                  </span>
                  <button type="button" className={s.step} aria-label="Next version" disabled={idx >= versions.length - 1} onClick={() => { setDir(1); setIdx(idx + 1) }}>›</button>
                </span>
              )}
            </div>
            <p className={s.model}>
              <ModelMark mark={markOf(model)} size={14} />
              <span>{model}</span>
              {meta && <><span aria-hidden>•</span><span>{meta.tokens} tokens</span><span aria-hidden>•</span><span>{meta.seconds.toFixed(1)}s</span></>}
            </p>
          </div>

          <div className={s.related}>
            <h3 className={s.relatedTitle}>Related</h3>
            <ul>
              {followUps.map((q) => (
                <li key={q}>
                  <button type="button" className={s.relatedBtn} disabled={streaming} onClick={() => sendFollow(q)}>
                    <span>{q}</span><ArrowRight size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <form className={s.composerWrap} onSubmit={(e) => { e.preventDefault(); if (streaming) { setPhase('stopped'); setLive('Answer stopped'); return } sendFollow(draft); setDraft('') }}>
        <div className={s.composer}>
          <input ref={composer} className={s.input} aria-label="Ask a follow-up" placeholder="Ask a follow-up" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button type="submit" className={s.send} aria-label={streaming ? 'Stop' : 'Send'} disabled={!streaming && !draft.trim()}>
            <Morph id={streaming ? 's' : 'a'}>{streaming ? <Square size={12} fill="currentColor" aria-hidden /> : <ArrowUp size={16} aria-hidden />}</Morph>
          </button>
        </div>
      </form>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </section>
  )
}
