'use client'
import { ArrowLeft, Check } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { HoldToConfirm } from '../../components/actions/hold-to-confirm/hold-to-confirm'
import { Badge } from '../../components/data-display/badge/badge'
import { QuantityStepper } from '../../components/inputs/quantity-stepper/quantity-stepper'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { Collapse, InlineCounter, Mark } from '../../components/kit/kit'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { page, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import s from './cancel-flow.module.css'

export interface CancelReason {
  id: 'price' | 'usage' | 'feature' | 'switch'
  label: string
}
const REASONS: (CancelReason & { detail: string })[] = [
  { id: 'price', label: 'The monthly fee is a stretch', detail: 'The cost is hard to justify right now.' },
  { id: 'usage', label: 'We are not using it enough', detail: 'Work is quiet, or only a few people sign in.' },
  { id: 'feature', label: 'Something we need is missing', detail: 'A feature or integration is not there.' },
  { id: 'switch', label: 'We are moving to another tool', detail: 'The team has picked a different product.' },
]
const STAGES = ['Reason', 'Offer', 'Confirm'] as const
const FREEZE_UNTIL = ['Dec 14', 'Jan 14', 'Feb 14']

export interface CancelFlowProps {
  /** Plan name in the header. */
  plan?: string
  /** Workspace, seat count and price line under the plan name. */
  summary?: string
  /** Current monthly price in dollars. */
  price?: number
  /** Renewal label shown as a chip. */
  renews?: string
  /** Called with the chosen reason id after the hold to cancel completes. Resolve to finish, reject to show an error. */
  onCancel?: (reason: string) => void | Promise<void>
  /** Called with the reason id and reason label when an offer is accepted. Resolve to finish, reject to show an error. */
  onAccept?: (reason: string, offer: string) => void | Promise<void>
}

/** Animates its height to the natural height of the step inside it. */
function AutoHeight({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  useLayoutEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setHeight(node.offsetHeight))
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  return (
    <motion.div className={s.clip} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.collapse}>
      <div ref={inner} className={s.clipInner}>{children}</div>
    </motion.div>
  )
}

/** A cancellation flow: a reason, an offer that answers it, then a deliberate hold. Nothing is sent anywhere. */
export function CancelFlow({ plan = 'Team plan', summary = 'Northwind workspace, 8 seats, $96 a month', price = 96, renews = 'Renews Nov 14', onCancel, onAccept }: CancelFlowProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [reason, setReason] = useState<CancelReason['id'] | ''>('')
  const [stage, setStage] = useState(0)
  const [dir, setDir] = useState(1)
  const [outcome, setOutcome] = useState<'' | 'kept' | 'cancelled'>('')
  const [months, setMonths] = useState(1)
  const [note, setNote] = useState('')
  const [announce, setAnnounce] = useState('')
  const [accepting, setAccepting] = useState<ButtonStatus>('idle')
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')
  const [noteError, setNoteError] = useState('')
  const later = useTimeout()
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const busy = accepting === 'loading' || accepting === 'success' || cancelling
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const selected = REASONS.find((r) => r.id === reason)
  const endDate = renews.replace(/^Renews\s+/i, '')

  useEffect(() => {
    if (!moved.current) return
    // The new step mounts after the old one has left, so wait one exit before moving focus to its heading.
    const id = window.setTimeout(() => heading.current?.focus({ preventScroll: true }), reduced ? 0 : 320)
    return () => window.clearTimeout(id)
  }, [stage, outcome, reduced])

  const go = (to: number) => { moved.current = true; setAccepting('idle'); setError(''); setNoteError(''); setDir(to > stage ? 1 : -1); setStage(to); setAnnounce(`Step ${to + 1} of 3, ${STAGES[to]}.`) }
  const onKeys = (event: KeyboardEvent) => {
    const i = REASONS.findIndex((r) => r.id === reason)
    const step: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
    if (!(event.key in step)) return
    event.preventDefault()
    const n = i < 0 ? 0 : (i + step[event.key] + REASONS.length) % REASONS.length
    setReason(REASONS[n].id)
    refs.current[n]?.focus()
  }
  /** Runs the handler, or a short simulated wait without one. */
  const request = async (result: void | Promise<void> | undefined) => {
    await Promise.all([result, new Promise<void>((resolve) => later(resolve, 700))])
  }
  const finish = (next: 'kept' | 'cancelled', text: string) => { moved.current = true; setDir(1); setOutcome(next); setAnnounce(text) }
  const accept = async () => {
    if (busy) return
    if (reason === 'feature' && !note.trim()) {
      setNoteError('Add a sentence about what is missing.')
      noteRef.current?.focus()
      return
    }
    setAccepting('loading')
    setError('')
    try {
      await request(onAccept?.(reason, selected?.label ?? ''))
      setAccepting('success')
      finish('kept', 'Offer accepted. Your plan carries on.')
    } catch {
      setAccepting('error')
      setError('The offer could not be applied. Your plan has not changed.')
    }
  }
  const confirm = async () => {
    setCancelling(true)
    setError('')
    try {
      await request(onCancel?.(reason))
      finish('cancelled', `Cancellation scheduled for ${endDate}.`)
    } catch {
      setError('The cancellation did not go through. Hold again to retry.')
    } finally {
      setCancelling(false)
    }
  }
  const restart = () => { moved.current = true; setDir(-1); setOutcome(''); setReason(''); setStage(0); setNote(''); setMonths(1); setAccepting('idle'); setError(''); setNoteError(''); setAnnounce('Back at the first step.') }

  const discounted = Math.round(price * 0.7 * 100) / 100
  const offer = {
    price: { title: 'Stay for 30% off for three months', body: 'Keep every project, seat and integration at a lower price.', to: discounted, per: 'a month', points: ['Applies to your next three invoices', `Saves $${((price - discounted) * 3).toFixed(2)} in total`, `Returns to $${price} a month after that`], action: 'Accept offer' },
    usage: { title: 'Pause the plan instead', body: 'Nothing is charged while paused. Projects and members stay as they are.', to: 0, per: 'while paused', points: [`Billing restarts on ${FREEZE_UNTIL[months - 1]}`, 'Everyone keeps read access'], action: 'Pause plan' },
    feature: { title: 'Tell us what is missing', body: 'Send a note with the request and keep the plan while we reply.', to: price, per: 'a month', points: ['Your note goes to the product team', 'Nothing about your plan changes'], action: 'Send note and stay' },
    switch: { title: 'Keep your history on a solo plan', body: 'One seat keeps every project readable and exportable.', to: 12, per: 'a month', points: [`Starts on ${endDate}`, 'Full export stays available'], action: 'Switch to solo' },
  }[reason || 'price']
  const losses = [`Editing stops on ${endDate} for all 8 members`, 'Projects are kept read only for 45 days', 'You can restart inside that window']
  const slide = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: transitions.instant } : page(dir)

  return (
    <section className={s.root} aria-labelledby={`${uid}-t`}>
      <header className={s.header}>
        <div className={s.grow}>
          <h3 id={`${uid}-t`} className={s.title}>{plan}</h3>
          <p className={s.muted}>{summary}</p>
        </div>
        <Badge tone={outcome === 'cancelled' ? 'danger' : 'neutral'}>{outcome === 'cancelled' ? `Ends ${endDate}` : renews}</Badge>
      </header>

      <ol className={s.steps} aria-label="Progress">
        {STAGES.map((label, i) => (
          <li key={label} data-on={outcome || i <= stage ? '' : undefined} aria-current={!outcome && i === stage ? 'step' : undefined}>
            <span className={s.track} aria-hidden="true"><motion.span initial={false} animate={{ scaleX: outcome || i <= stage ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} /></span>
            {label}
          </li>
        ))}
      </ol>

      <AutoHeight>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={outcome || stage} className={s.step} {...slide}>
            {outcome ? (
              <div className={s.result}>
                <Mark />
                <h4 ref={heading} tabIndex={-1} className={s.question}>{outcome === 'kept' ? 'You are staying' : `Your plan ends ${endDate}`}</h4>
                <p className={s.muted}>{outcome === 'kept' ? 'The offer is applied to your plan. ' : 'You keep full access until then. '}Simulated, no account was changed.</p>
                <Button variant="secondary" onClick={restart}>Start over</Button>
              </div>
            ) : stage === 0 ? (
              <>
                <div>
                  <h4 ref={heading} tabIndex={-1} className={s.question}>Why are you cancelling?</h4>
                  <p className={s.muted}>Sample flow. Nothing here changes a real plan.</p>
                </div>
                <div role="group" aria-label="Reason for cancelling" className={s.reasons} onKeyDown={onKeys}>
                  <ElasticIndicator selector="[data-selected]" className={s.selected} />
                  <GlideHighlight hover="[data-reason]" className={s.highlight} />
                  {REASONS.map((r, i) => (
                    <div key={r.id} className={s.reason} data-reason="" data-selected={r.id === reason ? '' : undefined}>
                      <span className={s.radio} aria-hidden="true"><Check size={iconSize.xs} /></span>
                      <span className={s.grow}>
                        {/* reuse-ok: each row is one pressed button stretched over the row; RadioCards would expose a radio and draw its own selection */}
                        <button ref={(node) => { refs.current[i] = node }} type="button" className={s.reasonLabel} aria-pressed={r.id === reason} aria-describedby={`${uid}-${r.id}`} tabIndex={r.id === reason || (!reason && i === 0) ? 0 : -1} onClick={() => setReason(r.id)}>{r.label}</button>
                        <span id={`${uid}-${r.id}`} className={s.muted}>{r.detail}</span>
                      </span>
                    </div>
                  ))}
                </div>
                <div className={s.actions}>
                  <Button disabled={!reason} onClick={() => go(1)}>Continue</Button>
                </div>
              </>
            ) : stage === 1 ? (
              <>
                <div>
                  <h4 ref={heading} tabIndex={-1} className={s.question}>{offer.title}</h4>
                  <p className={s.muted}>{offer.body}</p>
                </div>
                <div className={s.offer}>
                  <p className={s.priceLine}>
                    <span className={s.price}><InlineCounter value={offer.to} prefix="$" decimals={offer.to % 1 ? 2 : 0} /></span>
                    <span className={s.muted}>{offer.per}</span>
                    {offer.to < price && <del className={s.was}>${price}</del>}
                  </p>
                  <ul className={s.points}>
                    {offer.points.map((point) => <li key={point}><Check size={iconSize.sm} aria-hidden="true" />{point}</li>)}
                  </ul>
                </div>
                {reason === 'usage' && (
                  <div className={s.pause}>
                    <span>Months paused</span>
                    <QuantityStepper label="months paused" value={months} min={1} max={3} removable={false} onValueChange={setMonths} />
                  </div>
                )}
                {reason === 'feature' && <Textarea ref={noteRef} label="What should we add?" rows={3} maxLength={500} value={note} error={noteError || undefined} readOnly={busy} onChange={(event) => { setNote(event.target.value); if (event.target.value.trim()) setNoteError('') }} />}
                <div role="alert"><Collapse open={!!error}><p className={s.error}>{error}</p></Collapse></div>
                <div className={s.actions}>
                  <Button className={s.back} variant="ghost" disabled={busy} onClick={() => go(0)}><ArrowLeft size={iconSize.sm} aria-hidden="true" />Back</Button>
                  <Button variant="ghost" disabled={busy} onClick={() => go(2)}>Continue to cancel</Button>
                  <Button status={accepting} successLabel="Done" errorLabel="Try again" onClick={() => void accept()}>{offer.action}</Button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h4 ref={heading} tabIndex={-1} className={s.question}>Confirm cancellation</h4>
                  <p className={s.muted}>Here is what changes for your team.</p>
                </div>
                <ul className={s.losses}>{losses.map((text) => <li key={text}>{text}</li>)}</ul>
                <HoldToConfirm className={s.hold} label="Hold to cancel plan" holdingLabel="Keep holding" confirmedLabel="Cancelling" tone="danger" confirmed={cancelling} onConfirm={() => void confirm()} />
                <div role="alert"><Collapse open={!!error}><p className={s.error}>{error}</p></Collapse></div>
                <div className={s.actions}>
                  <Button className={s.back} variant="ghost" disabled={cancelling} onClick={() => go(1)}><ArrowLeft size={iconSize.sm} aria-hidden="true" />Back</Button>
                  <Button variant="secondary" disabled={cancelling} onClick={restart}>Keep my plan</Button>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </AutoHeight>
      <span className={s.srOnly} role="status">{announce}</span>
    </section>
  )
}
