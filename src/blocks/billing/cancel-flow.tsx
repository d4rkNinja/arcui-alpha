'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Minus, Plus, RotateCcw } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import { HoldToConfirm } from '../../components/actions/hold-to-confirm/hold-to-confirm'
import { InlineCounter } from '../../components/kit/kit'
import s from './cancel-flow.module.css'

export interface CancelReason {
  id: 'price' | 'usage' | 'feature' | 'switch'
  label: string
}
const REASONS: CancelReason[] = [
  { id: 'price', label: 'Too expensive' },
  { id: 'usage', label: 'Not using it enough' },
  { id: 'feature', label: 'Missing a feature' },
  { id: 'switch', label: 'Moving to another tool' },
]
const STAGES = ['Reason', 'Offer', 'Confirm'] as const
const RESUME = ['Nov 14', 'Dec 14', 'Jan 14']
const IMPACTS = ['Access ends on Oct 14 and 8 seats lose access.', 'Your workspaces and data are kept for 30 days.', 'You can resume any time before then.']

export interface CancelFlowProps {
  /** Plan name in the header. */
  plan?: string
  /** Workspace, seat count and price line under the plan name. */
  summary?: string
  /** Current monthly price in dollars. */
  price?: number
  /** Renewal label shown as a badge. */
  renews?: string
  /** Called with the chosen reason id after the hold to cancel completes. */
  onCancel?: (reason: string) => void
  /** Called with the reason id and offer when an offer is accepted. */
  onAccept?: (reason: string, offer: string) => void
}

/** Cancellation in three steps: a reason, an offer that answers it, and a deliberate hold. Nothing is sent anywhere. */
export function CancelFlow({ plan = 'Team plan', summary = 'Halcyon Studio · 8 seats · $96 a month', price = 96, renews = 'Renews Oct 14', onCancel, onAccept }: CancelFlowProps) {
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
  const accept = () => { setOutcome('kept'); setAnnounce('Offer applied. Your plan stays active.'); onAccept?.(reason, selected?.label ?? '') }
  const confirm = () => { setOutcome('cancelled'); setAnnounce('Cancellation scheduled.'); onCancel?.(reason) }
  const restart = () => { setOutcome(''); setReason(''); setStage(0); setNote(''); setMonths(1); setAnnounce('Cancellation undone.') }

  const slide = (d: number) => reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, x: 24 * d }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -24 * d } }

  const discounted = Math.round(price * 0.7 * 100) / 100
  const offer = (() => {
    switch (reason) {
      case 'price': return { title: 'Stay for 30% off for three months', body: 'Your plan keeps every seat and feature. The discount applies from the next renewal.', from: price, to: discounted, decimals: 2, note: 'a month' }
      case 'usage': return { title: 'Pause instead of cancelling', body: 'Billing stops while paused. Your workspace stays as it is.', from: price, to: 0, decimals: 0, note: 'while paused' }
      case 'feature': return { title: 'Tell us what is missing', body: 'We read every note. Keep the plan while we look at it, and we will follow up.', from: price, to: price, decimals: 0, note: 'a month' }
      default: return { title: 'Switch to Solo and keep your data', body: 'One seat with your workspaces and exports, for a fraction of the price.', from: price, to: 12, decimals: 0, note: 'a month' }
    }
  })()

  return (
    <motion.section className={s.card} aria-labelledby={`${uid}-t`} {...enter}>
      <header className={s.head}>
        <div className={s.grow}>
          <h3 id={`${uid}-t`} className={s.plan}>{plan}</h3>
          <p className={s.muted}>{summary}</p>
        </div>
        <span className={s.badge}>{renews}</span>
      </header>

      <ol className={s.progress} aria-label="Progress">
        {STAGES.map((label, i) => (
          <li key={label} className={s.seg} data-state={outcome ? 'done' : i < stage ? 'done' : i === stage ? 'current' : 'todo'} aria-current={!outcome && i === stage ? 'step' : undefined}>
            <span className={s.track}><motion.span className={s.fill} initial={false} animate={{ scaleX: outcome || i <= stage ? 1 : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} /></span>
            <span className={s.segLabel}>{label}</span>
          </li>
        ))}
      </ol>

      <div className={s.body}>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={outcome || stage} className={s.step} {...slide(dir)} transition={reduced ? { duration: 0 } : transitions.enter}>
            {outcome === 'kept' && (
              <div className={s.result}>
                <span className={s.tick}><Check size={18} aria-hidden="true" /></span>
                <h4 className={s.q}>Offer applied</h4>
                <p className={s.muted}>Your plan stays active. This is a demo, so nothing changed.</p>
                <Button variant="secondary" onClick={restart}><RotateCcw size={16} aria-hidden="true" />Start over</Button>
              </div>
            )}
            {outcome === 'cancelled' && (
              <div className={s.result}>
                <span className={s.tick} data-tone="danger"><Check size={18} aria-hidden="true" /></span>
                <h4 className={s.q}>Your plan ends on Oct 14</h4>
                <p className={s.muted}>Your data stays for 30 days. This is a demo, so nothing changed.</p>
                <Button variant="secondary" onClick={restart}><RotateCcw size={16} aria-hidden="true" />Undo cancellation</Button>
              </div>
            )}
            {!outcome && stage === 0 && (
              <>
                <div>
                  <h4 className={s.q}>Why are you cancelling?</h4>
                  <p className={s.muted}>Demo only. Your subscription stays unchanged.</p>
                </div>
                <div role="group" aria-label="Reason" className={s.reasons} onKeyDown={onKeys}>
                  {REASONS.map((r, i) => {
                    const on = r.id === reason
                    return (
                      <button key={r.id} ref={(n) => { refs.current[i] = n }} type="button" className={s.reason} aria-pressed={on} tabIndex={on || (!reason && i === 0) ? 0 : -1} onClick={() => setReason(r.id)}>
                        {on && <motion.span layoutId={`${uid}-sel`} className={s.glide} transition={reduced ? { duration: 0 } : transitions.layout} />}
                        <span className={s.reasonLabel}>{r.label}</span>
                        <span className={s.radio} data-on={on || undefined} aria-hidden="true">{on && <Check size={12} />}</span>
                      </button>
                    )
                  })}
                </div>
              </>
            )}
            {!outcome && stage === 1 && (
              <>
                <div>
                  <h4 className={s.q}>{offer.title}</h4>
                  <p className={s.muted}>{offer.body}</p>
                </div>
                <div className={s.price} aria-label="Price change">
                  <span className={s.old}>${offer.from}</span>
                  <span className={s.arrow} aria-hidden="true">to</span>
                  <span className={s.now}><InlineCounter value={offer.to} prefix="$" decimals={offer.decimals} label="New monthly price" /></span>
                  <span className={s.muted}>{offer.note}</span>
                </div>
                {reason === 'usage' && (
                  <div className={s.pause}>
                    <span id={`${uid}-pl`} className={s.label}>Pause length</span>
                    <div className={s.spin}>
                      <Button iconOnly size="sm" variant="secondary" aria-label="Shorter pause" disabled={months <= 1} onClick={() => setPause(months - 1)}><Minus size={16} aria-hidden="true" /></Button>
                      <div role="spinbutton" tabIndex={0} aria-labelledby={`${uid}-pl`} aria-valuemin={1} aria-valuemax={3} aria-valuenow={months} aria-valuetext={`${months} ${months === 1 ? 'month' : 'months'}, resumes ${RESUME[months - 1]}`} className={s.value} onKeyDown={onSpin}>
                        <InlineCounter value={months} /> <span>{months === 1 ? 'month' : 'months'}</span>
                      </div>
                      <Button iconOnly size="sm" variant="secondary" aria-label="Longer pause" disabled={months >= 3} onClick={() => setPause(months + 1)}><Plus size={16} aria-hidden="true" /></Button>
                    </div>
                    <span className={s.muted}>Resumes {RESUME[months - 1]}</span>
                  </div>
                )}
                {reason === 'feature' && (
                  <label className={s.field}>
                    <span className={s.label}>What would you need?</span>
                    <textarea className={s.textarea} rows={3} value={note} placeholder="A feature, an integration, anything" onChange={(e) => setNote(e.target.value)} />
                  </label>
                )}
                <div><Button onClick={accept}>Accept offer</Button></div>
              </>
            )}
            {!outcome && stage === 2 && (
              <>
                <div>
                  <h4 className={s.q}>Confirm cancellation</h4>
                  <p className={s.muted}>Here is what changes on Oct 14.</p>
                </div>
                <ul className={s.impacts}>{IMPACTS.map((t) => <li key={t}>{t}</li>)}</ul>
                <div className={s.hold}>
                  <HoldToConfirm label="Hold to cancel plan" confirmedLabel="Cancelled" tone="danger" onConfirm={confirm} onHoldChange={setHolding} />
                  <span className={s.muted} aria-hidden="true">{holding ? 'Keep holding' : ''}</span>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {!outcome && (
        <footer className={s.foot}>
          {stage > 0 && <Button variant="ghost" onClick={() => go(stage - 1)}>Back</Button>}
          {stage === 0 && <Button disabled={!reason} onClick={() => go(1)}>Continue</Button>}
          {stage === 1 && <Button variant="ghost" onClick={() => go(2)}>No thanks, keep cancelling</Button>}
        </footer>
      )}
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </motion.section>
  )
}
