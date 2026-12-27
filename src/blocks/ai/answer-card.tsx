'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Check, ChevronDown, ClipboardCopy, Frown, Lightbulb, PenLine, Share2, Smile, Square } from 'lucide-react'
import { Fragment, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { collapse as collapseMotion, transitions } from '../../design-system/motion/presets'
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
}

export const answerSources: AnswerSource[] = [
  { id: 'brix', title: 'Sugar readings by week', site: 'Thornapple harvest log', snippet: 'Sugar passed 14 Brix on the south slope in the third week of September.' },
  { id: 'starch', title: 'Starch test photographs', site: 'Wickham Growers Circle', snippet: 'An iodine starch score of 6 or higher means the fruit is ready to press.' },
  { id: 'pips', title: 'Pip colour and stalk release', site: 'Orchard field notes', snippet: 'Brown pips and a stalk that parts with a light lift are the plainest signs.' },
  { id: 'weather', title: 'Valley weather outlook', site: 'Dunmore Weather Desk', snippet: 'Two dry weeks are forecast from the 28th, then rain.' },
  { id: 'sweating', title: 'Resting fruit before pressing', site: 'Millstream Cider Cellar', snippet: 'A week in crates softens the fruit and lifts its sugar.' },
  { id: 'windfall', title: 'Windfalls and bruising', site: 'Hobbs Lane Co-op', snippet: 'Pick windfalls within two days or they spoil the batch.' },
  { id: 'labour', title: 'Booking pickers', site: 'Thornapple Press House', snippet: 'Book pickers ten days before the first pick.' },
  { id: 'notes', title: 'Sample source', site: 'Press house wiki', snippet: 'Sample source. Replace it with your own.' },
]
const reasoning = 'The question is about timing. The sources agree on three signs: sugar above 14 Brix, an iodine starch score of 6 or higher, and brown pips. They also say to check the weather before fixing a date.'
const base: AnswerUnit[] = [
  { kind: 'p', text: 'Pick when the fruit is ready, not on a fixed date. Test a sample every three days from mid September. [3]' },
  { kind: 'li', text: '**Measure sugar** on a pressed sample. Aim for above 14 Brix. [1]' },
  { kind: 'li', text: '**Test starch** with iodine and wait for a score of 6 or higher. [2]' },
  { kind: 'li', text: '**Plan around the weather** and book pickers ten days ahead. [4] [7]' },
]
const concise: AnswerUnit[] = [
  { kind: 'p', text: 'Pick when three signs agree. [3]' },
  { kind: 'li', text: '**Sugar** above 14 Brix. [1]' },
  { kind: 'li', text: '**Starch** at 6 or higher. [2]' },
]
const detailed: AnswerUnit[] = [
  ...base,
  { kind: 'li', text: '**Rest the fruit** in crates for a week before pressing. [5]' },
  { kind: 'li', text: '**Pick windfalls** within two days so they do not spoil the batch. [6]' },
]
const generic: AnswerUnit[] = [
  { kind: 'p', text: 'This is a sample answer. Connect your own model to replace it. [8]' },
  { kind: 'li', text: '**Start small** and test a few trees before the whole orchard. [3]' },
]
export const answerFollowUps = ['How long should the fruit rest before pressing?', 'What should we do with windfalls?', 'How many pickers do we need for ten tonnes?']
export const answerModels = ['Pomona 5', 'Russet 5', 'Codlin 5', 'Medlar 5.1']
const unitsFor = (mode: Mode, asked: string, original: string): AnswerUnit[] => (asked !== original ? generic : mode === 'concise' ? concise : mode === 'detailed' ? detailed : base)
const wordsOf = (u: AnswerUnit) => u.text.split(/(\s+)/).filter(Boolean)
const toneOf = (n: number) => `var(--series-${((n - 1) % 4) + 1})`
const kindOf = (model: string) => (model.startsWith('Medlar') ? 'seed' : 'leaf')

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
            <Tooltip key={i} content={<span className={s.cardBody}><b>{src.title}</b><span>{src.site}</span></span>}>
              {/* reuse-ok: a citation chip inside running text; Button heights would break the line */}
              <button type="button" className={s.cite} data-lit={lit === n || undefined} style={{ ['--tone' as string]: toneOf(n) }} aria-label={`Source ${n}: ${src.title}, ${src.site}`} onMouseEnter={() => onLight(n)} onMouseLeave={() => onLight(null)} onFocus={() => onLight(n)} onBlur={() => onLight(null)}>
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

/** One AI answer laid out as a page with a sources index on the left: the answer comes first, then a labelled action strip, a colophon with model facts, the reasoning, and a composer that opens a list of ideas. Sample content. */
export function AnswerCard({ question: initialQuestion = 'When should we start picking the Kingston Black apples?', sources = answerSources, thinking = reasoning, followUps = answerFollowUps, onFeedback, onFollowUp, onShare, className }: AnswerCardProps) {
  const reduce = useReducedMotion()
  const later = useTimeout()
  const uid = useId()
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
  const [openSources, setOpenSources] = useState(true)
  const [openIdeas, setOpenIdeas] = useState(false)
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
      setVersions((v) => [...v, { units, model: pending.model, tokens: pending.mode === 'answer' && units === base ? 97 : Math.round(total * 1.4), seconds: units === base ? 7.8 : Math.round((5 + total * 0.2) * 10) / 10, thought: 6 }])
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
  const regenerate = (mode: Mode, nextModel = pending.model) => ask(question, mode, nextModel, false)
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
    setOpenIdeas(false)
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
  const meta = shownVersion ?? null

  return (
    <section data-house className={cx(s.root, className)} aria-label={question} aria-busy={streaming}>
      <header className={s.head}>
        <h2 ref={heading} tabIndex={-1} className={s.question}>{question}</h2>
      </header>

      <div className={s.body}>
        <aside className={s.margin} aria-label="Sources">
          <h3 className={s.blockHead}>
            {/* reuse-ok: the whole section header is one disclosure hit area */}
            <button type="button" className={s.headBtn} aria-expanded={openSources} aria-controls={`${uid}-sources`} onClick={() => setOpenSources(!openSources)}>
              <span>Sources</span>
              <span className={s.badge}>{sources.length}</span>
              <ChevronDown size={iconSize.sm} aria-hidden className={s.chev} data-open={openSources || undefined} />
            </button>
          </h3>
          <AnimatePresence initial={false}>
            {openSources && (
              <motion.ol id={`${uid}-sources`} className={s.sources} {...(reduce ? {} : collapseMotion)} exit={reduce ? undefined : collapseMotion.exit}>
                {sources.map((src, i) => (
                  <li key={src.id} className={s.srcRow} data-lit={lit === i + 1 || undefined}>
                    <span className={s.mark} style={{ ['--tone' as string]: toneOf(i + 1) }} aria-hidden>{i + 1}</span>
                    <span className={s.srcText}><b>{src.title}</b><span>{src.site}</span></span>
                  </li>
                ))}
              </motion.ol>
            )}
          </AnimatePresence>
        </aside>

        <div className={s.main}>
          <article className={s.paper}>
            <motion.div className={s.answer} layout={!reduce} transition={transitions.spring}>
              {streaming && phase === 'thinking' ? (
                <div className={s.skeleton} aria-hidden><span /><span /><span /></div>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={`${idx}-${pending.mode}-${question}-${shownVersion ? 'v' : 's'}`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? duration.instant * 0 : duration.fast, ease: easing.enter }}>
                    {grouped.map((g, gi) =>
                      g.kind === 'p' ? (
                        <p key={gi} className={s.p} data-lit={g.items[0].text.includes(`[${lit}]`) || undefined}>
                          <Inline text={g.items[0].text} sources={sources} onLight={setLit} lit={lit} />
                        </p>
                      ) : (
                        <ol key={gi} className={s.ul}>
                          {g.items.map((r) => (
                            <li key={r.key} data-lit={(lit !== null && r.text.includes(`[${lit}]`)) || undefined}>
                              <Inline text={r.text} sources={sources} onLight={setLit} lit={lit} />
                            </li>
                          ))}
                        </ol>
                      ),
                    )}
                  </motion.div>
                </AnimatePresence>
              )}
            </motion.div>

            {phase === 'stopped' && <p className={s.note}>Stopped before it finished. <Button type="button" variant="ghost" size="xs" className={s.link} onClick={() => regenerate('retry')}>Try again</Button></p>}

            <div className={s.actions} role="group" aria-label="Reply actions">
              <Button type="button" variant="ghost" size="sm" className={s.act} aria-label="Share link" disabled={streaming} onClick={doShare}>
                <Morph id={copied === 'share' ? 'ok' : 'ln'}>{copied === 'share' ? <Check size={iconSize.md} aria-hidden /> : <Share2 size={iconSize.md} aria-hidden />}</Morph>
                <span>Share link</span>
              </Button>
              <ActionMenu
                trigger={<Button type="button" variant="ghost" size="sm" className={s.act} aria-label="Rewrite" disabled={streaming}><PenLine size={iconSize.md} aria-hidden /><span>Rewrite</span></Button>}
                announce={false}
                actions={[
                  ...([['retry', 'Same again'], ['concise', 'Shorter'], ['detailed', 'Longer']] as const).map(([m, label]) => ({ id: m, label, run: () => { setDir(1); regenerate(m) } })),
                  ...answerModels.map((m) => ({ id: m, label: m, group: 'Switch model', icon: m === model ? <Check size={iconSize.md} aria-hidden /> : undefined, description: m === model ? 'Current' : undefined, run: () => { setDir(1); regenerate('model', m) } })),
                ]}
              />
              <Button type="button" variant="ghost" size="sm" className={s.act} aria-label="Copy text" disabled={streaming} onClick={doCopy}>
                <Morph id={copied === 'copy' ? 'ok' : 'cp'}>{copied === 'copy' ? <Check size={iconSize.md} aria-hidden /> : <ClipboardCopy size={iconSize.md} aria-hidden />}</Morph>
                <span>Copy text</span>
              </Button>
              <span className={s.rate}>
                <span className={s.rateLabel} aria-hidden>Useful?</span>
                <Button type="button" variant="ghost" size="sm" iconOnly className={s.icon} aria-label="Mark as useful" aria-pressed={feedback === 'up'} disabled={streaming} onClick={() => rate('up')}>
                  <Smile size={iconSize.md} aria-hidden />
                </Button>
                <ActionMenu
                  align="end"
                  announce={false}
                  trigger={
                    <Button type="button" variant="ghost" size="sm" iconOnly className={s.icon} aria-label="Mark as not useful" aria-pressed={feedback === 'down'} disabled={streaming}>
                      <Frown size={iconSize.md} aria-hidden />
                    </Button>
                  }
                  actions={['Wrong facts', 'Not useful', 'Too long', 'Something else'].map((r) => ({ id: r, label: r, group: 'What went wrong?', run: () => rate('down', r) }))}
                />
              </span>
            </div>

            <dl className={s.colophon}>
              <div><dt>Model</dt><dd><ModelGlyph kind={kindOf(model)} size={14} />{model}</dd></div>
              <div><dt>Length</dt><dd>{meta ? `${meta.tokens} tokens` : 'Counting'}</dd></div>
              <div><dt>Took</dt><dd>{meta ? `${meta.seconds.toFixed(1)}s` : 'Running'}</dd></div>
              {versions.length > 1 && !streaming && (
                <div>
                  <dt>Version</dt>
                  <dd className={s.versions}>
                    <Button type="button" variant="ghost" size="xs" iconOnly aria-label="Previous version" disabled={idx === 0} onClick={() => { setDir(-1); setIdx(idx - 1) }}>‹</Button>
                    <span className={s.vnum} aria-label={`Version ${idx + 1} of ${versions.length}`}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span key={idx} initial={reduce ? false : { opacity: 0, y: 6 * dir }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 * dir }} transition={reduce ? { duration: duration.instant * 0 } : { duration: duration.fast, ease: easing.enter }}>{idx + 1}</motion.span>
                      </AnimatePresence>
                      /{versions.length}
                    </span>
                    <Button type="button" variant="ghost" size="xs" iconOnly aria-label="Next version" disabled={idx >= versions.length - 1} onClick={() => { setDir(1); setIdx(idx + 1) }}>›</Button>
                  </dd>
                </div>
              )}
            </dl>
          </article>

          <div className={s.reasonWrap}>
            {/* reuse-ok: a full width disclosure row, the whole row is one hit area */}
            <button type="button" className={s.rowBtn} aria-expanded={openReason} aria-controls={`${uid}-reason`} onClick={() => setOpenReason(!openReason)}>
              <Morph id={phase === 'thinking' ? 'think' : 'done'}>
                {phase === 'thinking' ? <span className={s.shimmer}>Reading the sources</span> : `How it was worked out, ${thoughtFor}s`}
              </Morph>
              <ChevronDown size={iconSize.sm} aria-hidden className={s.chev} data-open={openReason || undefined} />
            </button>
            <AnimatePresence initial={false}>
              {openReason && (
                <motion.div id={`${uid}-reason`} className={s.panel} {...(reduce ? {} : collapseMotion)} exit={reduce ? undefined : collapseMotion.exit}>
                  <p className={s.reasonText}>{thinking}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className={s.foot}>
        <AnimatePresence initial={false}>
          {openIdeas && (
            <motion.ul id={`${uid}-ideas`} className={s.related} {...(reduce ? {} : collapseMotion)} exit={reduce ? undefined : collapseMotion.exit}>
              <GlideHighlight hover="[data-glide-row]" className={s.glide} />
              {followUps.map((q) => (
                <li key={q}>
                  {/* reuse-ok: the whole suggestion row is one hit area and long questions wrap */}
                  <button type="button" data-glide-row="" className={s.relatedBtn} disabled={streaming} onClick={() => sendFollow(q)}>
                    <span>{q}</span>
                  </button>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
        <form className={s.composerWrap} onSubmit={(e) => { e.preventDefault(); if (streaming) { setPhase('stopped'); setLive('Answer stopped'); return } sendFollow(draft); setDraft('') }}>
          <Button type="button" variant="ghost" size="sm" className={s.ideas} aria-expanded={openIdeas} aria-controls={`${uid}-ideas`} aria-label="Ideas" onClick={() => setOpenIdeas(!openIdeas)}>
            <Lightbulb size={iconSize.md} aria-hidden />
            <span className={s.ideasLabel}>Ideas</span>
          </Button>
          <InputGroup className={s.input}>
            <InputGroupInput ref={composer} aria-label="Ask a follow-up question" placeholder="Ask about the harvest" value={draft} onChange={(e) => setDraft(e.target.value)} />
          </InputGroup>
          <Button variant="primary" size="sm" iconOnly type="submit" className={s.send} aria-label={streaming ? 'Stop' : 'Send'} disabled={!streaming && !draft.trim()}>
            <Morph id={streaming ? 's' : 'a'}>{streaming ? <Square size={iconSize.xs} fill="currentColor" aria-hidden /> : <ArrowUp size={iconSize.md} aria-hidden />}</Morph>
          </Button>
        </form>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </section>
  )
}
