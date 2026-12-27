'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Minus, Plus, RotateCcw } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import { HoldToConfirm } from '../../components/actions/hold-to-confirm/hold-to-confirm'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { InlineCounter } from '../../components/kit/kit'
import { RINK_FLOOR, RINK_INNER, RINK_LANE, RINK_LINE, RINK_OUTER, RINK_SKATER, RINK_VIEWBOX, skaterAt } from './cancel-flow-art'
import s from './cancel-flow.module.css'

export interface CancelReason {
  id: 'price' | 'usage' | 'feature' | 'switch'
  label: string
}
const REASONS: CancelReason[] = [
  { id: 'usage', label: 'Rink visits have dropped off' },
  { id: 'switch', label: 'We are relocating this winter' },
  { id: 'price', label: 'The monthly fee is a stretch' },
  { id: 'feature', label: 'A session time or perk is missing' },
]
const STAGES = ['Reason', 'Counter offer', 'Last look'] as const
const RESUME = ['Dec 3', 'Jan 3', 'Feb 3']
const IMPACTS = ['Session entry stops on Nov 3 for all 3 skaters.', 'Lockers, skate sizes and lesson history are held for 45 days.', 'Restart the pass at any point inside that window.']

export interface CancelFlowProps {
  /** Pass name in the header band. */
  plan?: string
  /** Household, skater count and price line under the pass name. */
  summary?: string
  /** Current monthly price in dollars. */
  price?: number
  /** Renewal label shown as a chip. */
  renews?: string
  /** Called with the chosen reason id after the hold to cancel completes. */
  onCancel?: (reason: string) => void
  /** Called with the reason id and reason label when an offer is accepted. */
  onAccept?: (reason: string, offer: string) => void
}

/** Cancelling a rink season pass: a side rail of steps, a reason list, an offer that answers it and a deliberate hold. Nothing is sent anywhere. */
export function CancelFlow({ plan = 'Family season pass', summary = 'Okonkwo-Vale household · 3 skaters · $36 a month', price = 36, renews = 'Next charge Nov 3', onCancel, onAccept }: CancelFlowProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [reason, setReason] = useState('')
  const [stage, setStage] = useState(0)
  const [dir, setDir] = useState(1)
  const [outcome, setOutcome] = useState<'' | 'kept' | 'cancelled'>('')
  const [months, setMonths] = useState(1)
  const [note, setNote] = useState('')
  const [holding, setHolding] = useState(false)
  const [announce, setAnnounce] = useState('')
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const selected = REASONS.find((r) => r.id === reason)
  const still = reduced ? transitions.instant : undefined

  const go = (to: number) => { setDir(to > stage ? 1 : -1); setStage(to); setAnnounce(`Step ${to + 1} of 3, ${STAGES[to]}.`) }
  const onKeys = (e: KeyboardEvent) => {
    const i = REASONS.findIndex((r) => r.id === reason)
    const keys: Record<string, number> = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: REASONS.length - 1 }
    if (!(e.key in keys)) return
    e.preventDefault()
    const n = i < 0 ? (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'End' ? REASONS.length - 1 : 0) : (keys[e.key] + REASONS.length) % REASONS.length
    setReason(REASONS[n].id)
    refs.current[n]?.focus()
  }
  const setPause = (n: number) => setMonths(Math.max(1, Math.min(3, n)))
  const onSpin = (e: KeyboardEvent) => {
    const map: Record<string, number> = { ArrowUp: months + 1, ArrowRight: months + 1, ArrowDown: months - 1, ArrowLeft: months - 1, Home: 1, End: 3 }
    if (!(e.key in map)) return
    e.preventDefault()
    setPause(map[e.key])
  }
  const accept = () => { setOutcome('kept'); setAnnounce('Offer taken. The pass carries on.'); onAccept?.(reason, selected?.label ?? '') }
  const confirm = () => { setOutcome('cancelled'); setAnnounce('Cancellation scheduled for Nov 3.'); onCancel?.(reason) }
  const restart = () => { setOutcome(''); setReason(''); setStage(0); setNote(''); setMonths(1); setAnnounce('Reversed. Back at the first step.') }

  const slide = (d: number) => reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, x: 24 * d }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -24 * d } }

  const discounted = Math.round(price * 0.7 * 100) / 100
  const offer = (() => {
    switch (reason) {
      case 'price': return { title: 'Stay for 30% off for three months', body: 'All skaters keep entry and lesson credits. The lower fee begins with the next charge.', from: price, to: discounted, decimals: 2, note: 'a month' }
      case 'usage': return { title: 'Freeze the pass instead of ending it', body: 'Nothing is charged during the freeze. Lockers and lesson credits stay put.', from: price, to: 0, decimals: 0, note: 'while frozen' }
      case 'feature': return { title: 'Tell the floor crew what you need', body: 'Every note is read by the crew. Keep the pass while they look, and they will write back.', from: price, to: price, decimals: 0, note: 'a month' }
      default: return { title: 'Drop to a solo pass and keep your history', body: 'One skater keeps the same locker and lesson history at a lower fee.', from: price, to: 9, decimals: 0, note: 'a month' }
    }
  })()
  const share = offer.from > 0 ? Math.max(0, Math.min(1, offer.to / offer.from)) : 0
  const skater = skaterAt(stage, outcome)

  return (
    <motion.section className={s.panel} data-house="" aria-labelledby={`${uid}-t`} {...enter}>
      <header className={s.band}>
        <div className={s.grow}>
          <h3 id={`${uid}-t`} className={s.plan}>{plan}</h3>
          <p className={s.muted}>{summary}</p>
        </div>
        <span className={s.chip}>{renews}</span>
        {!outcome && (
          <div className={s.bandActions}>
            {stage > 0 && <Button size="sm" variant="ghost" onClick={() => go(stage - 1)}>Back</Button>}
            {stage === 0 && <Button size="sm" disabled={!reason} onClick={() => go(1)}>Continue</Button>}
            {stage === 1 && <Button size="sm" variant="ghost" onClick={() => go(2)}>No thanks, end the pass</Button>}
          </div>
        )}
      </header>

      <div className={s.layout}>
        <aside className={s.side}>
          <ol className={s.steps} aria-label="Progress">
            {STAGES.map((label, i) => {
              const state = outcome ? 'done' : i < stage ? 'done' : i === stage ? 'current' : 'todo'
              return (
                <li key={label} className={s.stepItem} data-state={state} aria-current={!outcome && i === stage ? 'step' : undefined}>
                  <span className={s.dot}>{state === 'done' ? <Check size={iconSize.xs} aria-hidden="true" /> : i + 1}</span>
                  <span className={s.rail} aria-hidden="true">
                    <motion.span className={s.railFill} initial={false} animate={{ scaleY: outcome || i < stage ? 1 : 0 }} transition={still ?? transitions.spring} />
                  </span>
                  <span className={s.stepLabel}>{label}</span>
                </li>
              )
            })}
          </ol>
          <svg className={s.art} viewBox={RINK_VIEWBOX} aria-hidden="true" focusable="false">
            <path d={RINK_OUTER} fill={RINK_FLOOR} stroke={RINK_LINE} strokeWidth={1.5} />
            <path d={RINK_INNER} fill="var(--surface)" stroke={RINK_LINE} strokeWidth={1} />
            <path d={RINK_LANE} fill="none" stroke={RINK_LINE} strokeWidth={0.8} strokeDasharray="3 3" />
            <motion.circle r={4.5} fill={RINK_SKATER} initial={false} animate={{ cx: skater.x, cy: skater.y }} transition={still ?? transitions.layout} />
          </svg>
        </aside>

        <div className={s.body}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={outcome || stage} className={s.step} {...slide(dir)} transition={still ?? transitions.enter}>
              {outcome === 'kept' && (
                <div className={s.result}>
                  <span className={s.tick}><Check size={iconSize.lg} aria-hidden="true" /></span>
                  <h4 className={s.q}>Offer taken</h4>
                  <p className={s.muted}>The pass carries on as before. Rehearsal only, so no account was touched.</p>
                  <Button variant="secondary" onClick={restart}><RotateCcw size={iconSize.md} aria-hidden="true" />Run it again</Button>
                </div>
              )}
              {outcome === 'cancelled' && (
                <div className={s.result}>
                  <span className={s.tick} data-tone="danger"><Check size={iconSize.lg} aria-hidden="true" /></span>
                  <h4 className={s.q}>Pass ends Nov 3</h4>
                  <p className={s.muted}>Lockers and lesson history are held for 45 days. Rehearsal only, so no account was touched.</p>
                  <Button variant="secondary" onClick={restart}><RotateCcw size={iconSize.md} aria-hidden="true" />Reverse this</Button>
                </div>
              )}
              {!outcome && stage === 0 && (
                <>
                  <div>
                    <h4 className={s.q}>What changed for your household?</h4>
                    <p className={s.muted}>Sample flow, nothing here changes your pass.</p>
                  </div>
                  <div role="group" aria-label="Why you are leaving" className={s.reasons} onKeyDown={onKeys}>
                    {REASONS.map((r, i) => {
                      const on = r.id === reason
                      return (
                        // reuse-ok: the whole tile is one hit area exposed as a pressed button; RadioCards would change its role and draw its own dot
                        <button key={r.id} ref={(n) => { refs.current[i] = n }} type="button" className={s.reason} aria-pressed={on} tabIndex={on || (!reason && i === 0) ? 0 : -1} onClick={() => setReason(r.id)}>
                          <span className={s.radio} data-on={on || undefined} aria-hidden="true">{on && <Check size={iconSize.xs} />}</span>
                          <span className={s.reasonLabel}>{r.label}</span>
                        </button>
                      )
                    })}
                    <GlideHighlight selector='[aria-pressed="true"]' className={s.glide} />
                  </div>
                </>
              )}
              {!outcome && stage === 1 && (
                <>
                  <div>
                    <h4 className={s.q}>{offer.title}</h4>
                    <p className={s.muted}>{offer.body}</p>
                  </div>
                  <div className={s.ledger} role="group" aria-label="Price change">
                    <div className={s.ledgerRow}>
                      <span className={s.ledgerKey}>Now</span>
                      <span className={s.meter} aria-hidden="true"><span className={s.meterFill} data-tone="old" /></span>
                      <span className={s.old}>${offer.from}</span>
                    </div>
                    <div className={s.ledgerRow}>
                      <span className={s.ledgerKey}>If you stay</span>
                      <span className={s.meter} aria-hidden="true">
                        <motion.span className={s.meterFill} initial={false} animate={{ scaleX: share }} transition={still ?? transitions.spring} />
                      </span>
                      <span className={s.now}><InlineCounter value={offer.to} prefix="$" decimals={offer.decimals} label="New monthly price" /></span>
                    </div>
                    <p className={s.ledgerNote}>{offer.note}</p>
                  </div>
                  {reason === 'usage' && (
                    <div className={s.pause}>
                      <span id={`${uid}-pl`} className={s.label}>Freeze length</span>
                      <div className={s.spin}>
                        <Button iconOnly size="sm" variant="secondary" aria-label="Shorter freeze" disabled={months <= 1} onClick={() => setPause(months - 1)}><Minus size={iconSize.md} aria-hidden="true" /></Button>
                        <div role="spinbutton" tabIndex={0} aria-labelledby={`${uid}-pl`} aria-valuemin={1} aria-valuemax={3} aria-valuenow={months} aria-valuetext={`${months} ${months === 1 ? 'month' : 'months'}, back on ${RESUME[months - 1]}`} className={s.value} onKeyDown={onSpin}>
                          <InlineCounter value={months} /> <span>{months === 1 ? 'month' : 'months'}</span>
                        </div>
                        <Button iconOnly size="sm" variant="secondary" aria-label="Longer freeze" disabled={months >= 3} onClick={() => setPause(months + 1)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
                      </div>
                      <span className={s.muted}>Sessions restart {RESUME[months - 1]}</span>
                    </div>
                  )}
                  {reason === 'feature' && (
                    <Textarea label="What should the crew add?" rows={3} value={note} placeholder="An earlier session, a quiet hour, anything" onChange={(e) => setNote(e.target.value)} />
                  )}
                  <div><Button onClick={accept}>Accept offer</Button></div>
                </>
              )}
              {!outcome && stage === 2 && (
                <>
                  <div>
                    <h4 className={s.q}>Review what ends</h4>
                    <p className={s.muted}>Effective Nov 3.</p>
                  </div>
                  <ul className={s.impacts}>{IMPACTS.map((t) => <li key={t}>{t}</li>)}</ul>
                  <div className={s.hold}>
                    <HoldToConfirm label="Hold to cancel pass" confirmedLabel="Cancelled" tone="danger" onConfirm={confirm} onHoldChange={setHolding} />
                    <span className={s.muted} aria-hidden="true">{holding ? 'Keep holding' : ''}</span>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </motion.section>
  )
}
