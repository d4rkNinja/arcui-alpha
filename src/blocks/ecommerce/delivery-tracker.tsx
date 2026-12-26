'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, MapPin, MessageCircle, Phone, PhoneOff, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Button } from '../../components/actions/button/button'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { art } from '../../utilities/art'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import styles from './delivery-tracker.module.css'

const stops = ['Ordered', 'Packed', 'Out for delivery', 'Arriving', 'Delivered']

type Stage = { title: string; detail: string; time: string; headline: string; eta: string; summary: string }

const stages: Stage[] = [
  { title: 'Order confirmed', detail: 'Halden Studio accepted your order', time: '08:12', headline: 'Ordered', eta: '14:45', summary: 'Halden Studio is preparing your order' },
  { title: 'Packed', detail: 'Two items wrapped and labeled', time: '11:40', headline: 'Packed', eta: '14:45', summary: 'Waiting for pickup in Altstetten' },
  { title: 'Out for delivery', detail: 'Mara picked up your order', time: '13:05', headline: 'Out for delivery', eta: '14:35', summary: 'Mara is on the way from Altstetten' },
  { title: 'Arriving', detail: 'Mara is two minutes away', time: '14:28', headline: 'Arriving', eta: '14:30', summary: 'Mara is almost at your door' },
  { title: 'Delivered', detail: 'Left with you at the door', time: '14:41', headline: 'Delivered', eta: '14:41', summary: 'Delivered to Seefeldstrasse 118' },
]

const items = [
  { name: 'Oak lounge chair', note: 'Natural oak, blue bouclé', image: art.chair },
  { name: 'Glass carafe set', note: 'Cobalt glass, two tumblers', image: art.vase },
]

const quickReplies = ['I am home', 'Leave it at the door', 'Please call me']

type Line = { id: number; from: 'you' | 'courier'; text: string }

/** Time that rolls character by character when it changes. */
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
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: '-60%', transition: transitions.exit }}
              transition={reduced ? { duration: 0 } : transitions.number}
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  )
}

/** Courier contact: a button that morphs into a panel with quick replies and a call control. Simulated. */
function CourierContact({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const reduced = useReducedMotion()
  const id = useId()
  const later = useTimeout()
  const [lines, setLines] = useState<Line[]>([])
  const [typing, setTyping] = useState(false)
  const [call, setCall] = useState<'idle' | 'ringing' | 'live'>('idle')
  const [seconds, setSeconds] = useState(0)
  useInterval(() => setSeconds((s) => s + 1), call === 'live' ? 1000 : null)
  useInterval(() => { setCall('live'); setSeconds(0) }, call === 'ringing' ? 1800 : null)
  const layout = reduced ? { duration: 0 } : transitions.layout
  const reply = (text: string) => {
    setLines((l) => [...l, { id: l.length, from: 'you', text }])
    setTyping(true)
    later(() => {
      setTyping(false)
      setLines((l) => [...l, { id: l.length, from: 'courier', text: text === 'Please call me' ? 'Calling you in a minute.' : 'Got it, thank you.' }])
    }, 1400)
  }
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  const callText = call === 'idle' ? '' : call === 'ringing' ? 'Calling Mara' : `On a call with Mara, ${mm}:${ss}`
  return (
    <div className={styles.contactWrap}>
      {open ? (
        <motion.div layoutId={`${id}-contact`} layout transition={layout} className={styles.panel} style={{ borderRadius: 'var(--radius-panel)' }} role="group" aria-label="Contact courier">
          <div className={styles.panelHead}>
            <Avatar name="Mara" src={v2Avatar('Mara')} size="md" />
            <div className={styles.grow}>
              <p className={styles.itemName}>Mara</p>
              <p className={styles.itemNote}>Your courier, simulated chat</p>
            </div>
            <Button size="sm" variant="ghost" iconOnly aria-label="Close contact panel" onClick={onClose}><X size={16} /></Button>
          </div>
          {lines.length > 0 && (
            <ul className={styles.lines} aria-label="Messages">
              {lines.map((l) => <li key={l.id} className={cx(styles.line, l.from === 'you' && styles.mine)}>{l.text}</li>)}
            </ul>
          )}
          <p className={styles.typing} role="status" aria-label={typing ? 'Mara is typing' : undefined}>
            {typing && <><span className={styles.dots} aria-hidden="true"><i /><i /><i /></span>Mara is typing</>}
          </p>
          <div className={styles.replies} role="group" aria-label="Quick replies">
            {quickReplies.map((q) => <button key={q} type="button" className={styles.chip} onClick={() => reply(q)}>{q}</button>)}
          </div>
          <div className={styles.callRow}>
            {call === 'idle'
              ? <Button size="sm" variant="secondary" onClick={() => setCall('ringing')}><Phone size={14} /> Call Mara</Button>
              : <Button size="sm" variant="danger" onClick={() => { setCall('idle'); setSeconds(0) }}><PhoneOff size={14} /> End call</Button>}
            <span className={styles.itemNote} role="status" aria-live="polite">{callText}</span>
          </div>
        </motion.div>
      ) : (
        <motion.button layoutId={`${id}-contact`} layout transition={layout} type="button" className={styles.contact} style={{ borderRadius: 'var(--radius-pill)' }} onClick={onOpen}>
          <Avatar name="Mara" src={v2Avatar('Mara')} size="sm" />
          <span>Contact Mara</span>
          <MessageCircle size={16} aria-hidden="true" />
        </motion.button>
      )}
    </div>
  )
}

/** Order tracker: a marker glides between stops, the arrival time rolls, updates stack up, and the courier can be contacted. Simulated. */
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
  const pct = (at / (stops.length - 1)) * 100
  const spring = reduced ? { duration: 0 } : transitions.layout
  const events = stages.slice(0, at + 1).reverse()
  return (
    <div className={cx(styles.root, className)}>
      <section className={styles.card} aria-label="Order tracking">
        <header className={styles.head}>
          <div className={styles.row}>
            <h2 className={styles.title}><TextMorph>{stage.headline}</TextMorph></h2>
            <RollingTime value={stage.eta} label={done ? `Delivered at ${stage.eta}` : `Estimated arrival ${stage.eta}`} />
          </div>
          <div className={cx(styles.row, styles.sub)}>
            <p>{stage.summary}</p>
            <p className={styles.window}>Delivery window 14:00–15:00</p>
          </div>
          <ol className={styles.route} aria-label="Delivery progress" style={{ ['--at' as string]: String(at) }}>
            <li className={styles.track} aria-hidden="true">
              <motion.span className={styles.fill} initial={false} animate={{ scaleX: pct / 100 }} transition={spring} />
            </li>
            {stops.map((s, i) => (
              <li key={s} className={styles.stop} data-state={i < at ? 'done' : i === at ? 'current' : 'todo'} aria-current={i === at ? 'step' : undefined} style={{ ['--p' as string]: `${(i / (stops.length - 1)) * 100}%` }} data-edge={i === 0 ? 'start' : i === stops.length - 1 ? 'end' : undefined}>
                <span className={styles.dot} aria-hidden="true" />
                <span className={styles.stopLabel}>{s}</span>
              </li>
            ))}
            <motion.li className={styles.marker} aria-hidden="true" initial={false} animate={{ left: `${pct}%` }} transition={spring} />
          </ol>
        </header>

        <div className={styles.section}>
          <h3 className={styles.heading}>Updates</h3>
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
                  exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: transitions.exit }}
                  transition={reduced ? { duration: 0 } : transitions.enter}
                >
                  <time className={styles.updateTime}>{e.time}</time>
                  <span className={styles.rail} aria-hidden="true"><i /></span>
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
          <div className={styles.contactSection}>
            <CourierContact open={contact} onOpen={() => setContact(true)} onClose={() => setContact(false)} />
          </div>
        )}

        <div className={styles.section}>
          <div className={cx(styles.row, styles.seller)}>
            <h3 className={styles.heading}>Halden Studio</h3>
            <span className={styles.count}>2 items</span>
          </div>
          <ul className={styles.items}>
            {items.map((it) => (
              <li key={it.name} className={styles.item}>
                <img className={styles.thumb} src={it.image} alt="" width={44} height={44} />
                <div>
                  <p className={styles.itemName}>{it.name}</p>
                  <p className={styles.itemNote}>{it.note}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className={styles.address}><MapPin size={16} aria-hidden="true" />Seefeldstrasse 118, 8008 Zürich</p>
        </div>

        <footer className={styles.foot}>
          <span className={styles.itemNote}>Demo · Updated {stage.time}</span>
          <Button size="md" onClick={() => { if (done) { setAt(0); setContact(false) } else setAt(at + 1) }}>
            {done ? <><Check size={16} /> Restart demo</> : 'Next update'}
          </Button>
        </footer>
      </section>
      <p className={styles.srOnly} role="status" aria-live="polite">{`${stage.headline}. ${stage.summary}. ${done ? 'Delivered' : `Estimated arrival ${stage.eta}`}.`}</p>
    </div>
  )
}
