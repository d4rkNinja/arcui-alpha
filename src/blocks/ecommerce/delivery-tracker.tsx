'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Check, MapPin, MessageCircle, Phone, PhoneOff, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Button } from '../../components/actions/button/button'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import { visitArt } from './delivery-tracker-art'
import styles from './delivery-tracker.module.css'

const stops = ['Booked', 'Van loaded', 'On the way', 'Nearly there', 'At the door']

type Stage = { title: string; detail: string; time: string; headline: string; eta: string; summary: string }

const stages: Stage[] = [
  { title: 'Visit booked', detail: 'Fernhill Mobile Vets confirmed the check up for Biscuit', time: '08:12', headline: 'Booked', eta: '14:45', summary: 'Fernhill Mobile Vets is preparing for Biscuit' },
  { title: 'Van loaded', detail: 'Vaccine kit and nail trim set packed and checked', time: '11:40', headline: 'Van loaded', eta: '14:45', summary: 'The van is stocked at the Oakbrook depot' },
  { title: 'On the way', detail: 'Dr. Tamsin Orlov left the depot', time: '13:05', headline: 'On the way', eta: '14:35', summary: 'Dr. Orlov is driving from Oakbrook' },
  { title: 'Nearly there', detail: 'Dr. Orlov is two minutes from Marlow Lane', time: '14:28', headline: 'Nearly there', eta: '14:30', summary: 'Dr. Orlov is nearly at your gate' },
  { title: 'At the door', detail: 'Dr. Orlov met you and Biscuit at the gate', time: '14:41', headline: 'At the door', eta: '14:41', summary: 'The visit has started at 14 Marlow Lane' },
]

const kitList = [
  { name: 'Booster vaccine kit', note: 'Two doses, cold packed', image: visitArt.kit },
  { name: 'Nail trim set', note: 'Clippers and a styptic pad', image: visitArt.trim },
]

const quickReplies = ['The gate is open', 'Biscuit is in the kitchen', 'Please call me']

type Line = { id: number; from: 'you' | 'vet'; text: string }

/** Arrival time that rolls character by character when it changes. */
function RollingTime({ value, label }: { value: string; label: string }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.time} role="img" aria-label={label}>
      {[...value].map((char, i) => (
        <span key={i} className={styles.slot} aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={char}
              className={styles.char}
              initial={reduced ? false : { opacity: 0, y: '60%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, y: '-60%', transition: transitions.exit }}
              transition={reduced ? transitions.instant : transitions.number}
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  )
}

/** Vet contact: a button that morphs into an inline panel with quick replies and a call control. Simulated. */
function VetContact({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const reduced = useReducedMotion()
  const id = useId()
  const later = useTimeout()
  const [lines, setLines] = useState<Line[]>([])
  const [typing, setTyping] = useState(false)
  const [call, setCall] = useState<'idle' | 'ringing' | 'live'>('idle')
  const [seconds, setSeconds] = useState(0)
  useInterval(() => setSeconds((s) => s + 1), call === 'live' ? 1000 : null)
  useInterval(() => { setCall('live'); setSeconds(0) }, call === 'ringing' ? 1800 : null)
  const layout = reduced ? transitions.instant : transitions.layout
  const reply = (text: string) => {
    setLines((l) => [...l, { id: l.length, from: 'you', text }])
    setTyping(true)
    later(() => {
      setTyping(false)
      setLines((l) => [...l, { id: l.length, from: 'vet', text: text === 'Please call me' ? 'I will ring you in a minute.' : 'Understood, see you soon.' }])
    }, 1400)
  }
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  const callText = call === 'idle' ? '' : call === 'ringing' ? 'Ringing Dr. Orlov' : `On a call with Dr. Orlov, ${mm}:${ss}`
  return (
    <div className={styles.contactWrap}>
      {open ? (
        // reuse-ok: the trigger morphs into this panel; not a selection marker
        <motion.div layoutId={`${id}-contact`} layout transition={layout} className={styles.panel} style={{ borderRadius: 'var(--frame-radius)' }} role="group" aria-label="Message the vet">
          <div className={styles.panelHead}>
            <Avatar name="Tamsin Orlov" src={v2Avatar('Tamsin Orlov')} size="md" />
            <div className={styles.grow}>
              <p className={styles.itemName}>Dr. Tamsin Orlov</p>
              <p className={styles.itemNote}>Your vet, simulated chat</p>
            </div>
            <Button size="sm" variant="ghost" iconOnly aria-label="Close message panel" onClick={onClose}><X size={iconSize.md} /></Button>
          </div>
          <div className={styles.panelBody}>
            {lines.length > 0 && (
              <ul className={styles.lines} aria-label="Messages">
                {lines.map((l) => <li key={l.id} className={cx(styles.line, l.from === 'you' && styles.mine)}>{l.text}</li>)}
              </ul>
            )}
            <p className={styles.typing} role="status" aria-label={typing ? 'Dr. Orlov is typing' : undefined}>
              {typing && <><span className={styles.dots} aria-hidden="true"><i /><i /><i /></span>Dr. Orlov is typing</>}
            </p>
            <div className={styles.replies} role="group" aria-label="Quick replies">
              {quickReplies.map((q) => <Button key={q} type="button" size="sm" variant="secondary" onClick={() => reply(q)}>{q}</Button>)}
            </div>
            <div className={styles.callRow}>
              {call === 'idle'
                ? <Button size="sm" variant="secondary" onClick={() => setCall('ringing')}><Phone size={iconSize.sm} /> Call Dr. Orlov</Button>
                : <Button size="sm" variant="danger" onClick={() => { setCall('idle'); setSeconds(0) }}><PhoneOff size={iconSize.sm} /> End call</Button>}
              <span className={styles.itemNote} role="status" aria-live="polite">{callText}</span>
            </div>
          </div>
        </motion.div>
      ) : (
        // reuse-ok: the trigger itself morphs into the message panel, and Button takes no layoutId
        <motion.button layoutId={`${id}-contact`} layout transition={layout} type="button" className={styles.contact} style={{ borderRadius: 'var(--radius-pill)' }} onClick={onOpen}>
          <Avatar name="Tamsin Orlov" src={v2Avatar('Tamsin Orlov')} size="sm" />
          <span>Message Dr. Orlov</span>
          <MessageCircle size={iconSize.md} aria-hidden="true" />
        </motion.button>
      )}
    </div>
  )
}

/** Home visit tracker: a vertical route with a gliding marker, a rolling arrival time, a growing update log and a way to message the vet. Simulated. */
export function DeliveryTracker({ className, defaultStage = 1 }: {
  /** Extra class on the root element. */
  className?: string
  /** Index of the stop shown first, 0 to 4. */
  defaultStage?: number
}) {
  const reduced = useReducedMotion()
  const [at, setAt] = useState(Math.min(Math.max(defaultStage, 0), stops.length - 1))
  const [contact, setContact] = useState(false)
  const stage = stages[at]
  const done = at === stops.length - 1
  const last = stops.length - 1
  const glide = reduced ? transitions.instant : transitions.layout
  const events = stages.slice(0, at + 1).reverse()
  return (
    <div className={cx(styles.root, className)} data-house="">
      <section className={styles.panelFrame} aria-label="Home visit progress">
        <header className={styles.head}>
          <h2 className={styles.title}><TextMorph>{stage.headline}</TextMorph></h2>
          <div className={styles.headEnd}>
            <span className={styles.etaLabel}>{done ? 'Arrived' : 'Arrival'}</span>
            <RollingTime value={stage.eta} label={done ? `Arrived at ${stage.eta}` : `Estimated arrival ${stage.eta}`} />
            <Button size="sm" onClick={() => { if (done) { setAt(0); setContact(false) } else setAt(at + 1) }}>
              {done ? <><Check size={iconSize.md} /> Restart demo</> : 'Next update'}
            </Button>
          </div>
        </header>
        <p className={styles.summary}>{stage.summary}. <span className={styles.itemNote}>Arrival window 14:00 to 15:00.</span></p>

        <div className={styles.body}>
          <div className={styles.routeCol}>
            <h3 className={styles.heading}>Visit route</h3>
            <ol className={styles.route} aria-label="Visit progress" style={{ ['--rows' as string]: String(stops.length) }}>
              <li className={styles.track} aria-hidden="true">
                <motion.span className={styles.fill} initial={false} animate={{ scaleY: at / last }} transition={glide} />
              </li>
              {stops.map((s, i) => (
                <li key={s} className={styles.stop} data-state={i < at ? 'done' : i === at ? 'current' : 'todo'} aria-current={i === at ? 'step' : undefined}>
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.stopLabel}>{s}</span>
                  <span className={styles.stopTime}>{i <= at ? stages[i].time : 'Pending'}</span>
                </li>
              ))}
              <motion.li className={styles.marker} aria-hidden="true" initial={false} animate={{ top: `${((at + 0.5) / stops.length) * 100}%` }} transition={glide} />
            </ol>
          </div>

          <div className={styles.detail}>
            <div className={styles.block}>
              <h3 className={styles.heading}>Visit log</h3>
              <ol className={styles.updates}>
                <AnimatePresence initial={false} mode="popLayout">
                  {events.map((e, i) => (
                    <motion.li
                      key={e.title}
                      layout={reduced ? false : 'position'}
                      className={styles.update}
                      data-current={i === 0 || undefined}
                      initial={reduced ? false : { opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }}
                      transition={reduced ? transitions.instant : transitions.enter}
                    >
                      <time className={styles.updateTime}>{e.time}</time>
                      <div>
                        <p className={styles.updateTitle}>{e.title}</p>
                        <p className={styles.updateText}>{e.detail}</p>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            </div>

            {at >= 2 && !done && (
              <div className={styles.block}>
                <VetContact open={contact} onOpen={() => setContact(true)} onClose={() => setContact(false)} />
              </div>
            )}

            <div className={styles.block}>
              <div className={styles.split}>
                <h3 className={styles.heading}>Packed for Biscuit</h3>
                <span className={styles.count}>{kitList.length} packed</span>
              </div>
              <ul className={styles.items}>
                {kitList.map((it) => (
                  <li key={it.name} className={styles.item}>
                    <img className={styles.thumb} src={it.image} alt="" width={44} height={44} />
                    <div>
                      <p className={styles.itemName}>{it.name}</p>
                      <p className={styles.itemNote}>{it.note}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className={styles.address}><MapPin size={iconSize.md} aria-hidden="true" />14 Marlow Lane, Oakbrook</p>
            </div>
          </div>
        </div>
        <footer className={styles.foot}>
          <span className={styles.itemNote}>Demo data. Last update {stage.time}.</span>
        </footer>
      </section>
      <p className={styles.srOnly} role="status" aria-live="polite">{`${stage.headline}. ${stage.summary}. ${done ? 'Arrived' : `Estimated arrival ${stage.eta}`}.`}</p>
    </div>
  )
}
