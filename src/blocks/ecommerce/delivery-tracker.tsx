'use client'
import { AnimatePresence, motion } from 'motion/react'
import { MapPin, MessageCircle, Phone, PhoneOff, RotateCcw, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { orderArt } from './delivery-tracker-art'
import styles from './delivery-tracker.module.css'

const stops = ['Confirmed', 'Packed', 'On the way', 'Nearby', 'Delivered']

const stages = [
  { title: 'Order confirmed', detail: 'Northwind Supply received order 4821.', time: '08:12', eta: '14:45', summary: 'Northwind Supply is preparing your order' },
  { title: 'Packed', detail: 'Two items packed and labelled.', time: '11:40', eta: '14:45', summary: 'Waiting for the courier at the warehouse' },
  { title: 'Out for delivery', detail: 'Priya picked up your parcel.', time: '13:05', eta: '14:35', summary: 'Priya is 6 stops away' },
  { title: 'Arriving soon', detail: 'Priya is two minutes away.', time: '14:28', eta: '14:30', summary: 'Priya is turning into Alder Street' },
  { title: 'Delivered', detail: 'Left at the front desk.', time: '14:29', eta: '14:29', summary: 'Signed for at the front desk' },
]

const items = [
  { name: 'Desk lamp', note: 'Pine green, dimmable', image: orderArt.lamp },
  { name: 'Monitor arm', note: 'Single screen, clamp mount', image: orderArt.arm },
]

const quickReplies = ['Leave it at the desk', 'I am coming down', 'Please call me']

type Line = { id: number; from: 'you' | 'courier'; text: string }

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

/** Courier contact: a button that morphs into an inline panel with quick replies and a call control. Simulated. */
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
  const layout = reduced ? transitions.instant : transitions.layout
  const reply = (text: string) => {
    setLines((l) => [...l, { id: l.length, from: 'you', text }])
    setTyping(true)
    later(() => {
      setTyping(false)
      setLines((l) => [...l, { id: l.length, from: 'courier', text: text === 'Please call me' ? 'Calling in a minute.' : 'Got it, thank you.' }])
    }, 1400)
  }
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  const callText = call === 'idle' ? '' : call === 'ringing' ? 'Ringing Priya' : `On a call, ${mm}:${ss}`
  return open ? (
    // reuse-ok: the trigger morphs into this panel; not a selection marker
    <motion.div layoutId={`${id}-contact`} layout transition={layout} className={styles.panel} style={{ borderRadius: 'var(--radius-panel)' }} role="group" aria-label="Message the courier">
      {/* The box morphs from the trigger; its contents hold their shape and arrive as it opens. */}
      <motion.div layout="position" className={styles.panelBody} {...fade} transition={reduced ? transitions.instant : fade.transition}>
      <div className={styles.panelHead}>
        <Avatar name="Priya Raman" size="md" />
        <div className={styles.grow}>
          <p className={styles.strong}>Priya Raman</p>
          <p className={styles.muted}>Your courier. Simulated chat.</p>
        </div>
        <Button size="sm" variant="ghost" iconOnly aria-label="Close message panel" onClick={onClose}><X size={iconSize.md} aria-hidden="true" /></Button>
      </div>
      {lines.length > 0 && (
        <ul className={styles.lines} aria-label="Messages">
          {lines.map((l) => <li key={l.id} className={cx(styles.line, l.from === 'you' && styles.mine)}>{l.text}</li>)}
        </ul>
      )}
      <p className={styles.typing} role="status">{typing ? 'Priya is typing' : ''}</p>
      <div className={styles.replies} role="group" aria-label="Quick replies">
        {quickReplies.map((q) => <Button key={q} type="button" size="sm" variant="secondary" onClick={() => reply(q)}>{q}</Button>)}
      </div>
      <div className={styles.callRow}>
        {call === 'idle'
          ? <Button size="sm" variant="ghost" onClick={() => setCall('ringing')}><Phone size={iconSize.sm} aria-hidden="true" /> Call Priya</Button>
          : <Button size="sm" variant="danger" onClick={() => { setCall('idle'); setSeconds(0) }}><PhoneOff size={iconSize.sm} aria-hidden="true" /> End call</Button>}
        <span className={styles.muted} role="status">{callText}</span>
      </div>
      </motion.div>
    </motion.div>
  ) : (
    // reuse-ok: the trigger itself morphs into the message panel, and Button takes no layoutId
    <motion.button layoutId={`${id}-contact`} layout transition={layout} type="button" className={styles.contact} style={{ borderRadius: 'var(--radius-panel)' }} onClick={onOpen}>
      <Avatar name="Priya Raman" size="md" />
      <span className={styles.grow}>
        <span className={styles.strong}>Message Priya</span>
        <span className={styles.muted}>Your courier today</span>
      </span>
      <MessageCircle size={iconSize.md} aria-hidden="true" />
    </motion.button>
  )
}

/** Order tracker: the stage and arrival time, a route with a gliding marker, a growing update log, the parcel and a way to message the courier. Simulated. */
export function DeliveryTracker({ className, defaultStage = 2 }: {
  /** Extra class on the root element. */
  className?: string
  /** Index of the stop shown first, 0 to 4. */
  defaultStage?: number
}) {
  const reduced = useReducedMotion()
  const last = stops.length - 1
  const [at, setAt] = useState(Math.min(Math.max(defaultStage, 0), last))
  const [contact, setContact] = useState(false)
  const stage = stages[at]
  const done = at === last
  const share = at / last
  const glide = reduced ? transitions.instant : transitions.layout
  const events = stages.slice(0, at + 1).reverse()
  return (
    <section className={cx(styles.root, className)} data-house="" aria-label="Order delivery">
      <header className={styles.head}>
        <div className={styles.headText}>
          <h2 className={styles.title}><TextMorph>{stage.title}</TextMorph></h2>
          <p className={styles.summary}>{stage.summary}</p>
        </div>
        <div className={styles.eta}>
          <RollingTime value={stage.eta} label={done ? `Delivered at ${stage.eta}` : `Estimated arrival ${stage.eta}`} />
          <span className={styles.muted}>{done ? 'Delivered today' : 'Window 14:00 to 15:00'}</span>
        </div>
      </header>

      <div className={styles.route}>
        <div className={styles.rail} aria-hidden="true">
          <span className={styles.track}>
            <motion.span className={styles.fill} initial={false} animate={{ scaleX: share }} transition={glide} />
          </span>
          {stops.map((s, i) => <span key={s} className={styles.dot} data-done={i <= at || undefined} style={{ left: `${(i / last) * 100}%` }} />)}
          <motion.span className={styles.markerRail} initial={false} animate={{ x: `${share * 100}%` }} transition={glide}>
            <span className={styles.marker} />
          </motion.span>
        </div>
        <ol className={styles.stops} aria-label="Delivery progress">
          {stops.map((s, i) => (
            <li key={s} data-current={i === at || undefined} aria-current={i === at ? 'step' : undefined}>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.block}>
        <h3 className={styles.heading}>Updates</h3>
        <ol className={styles.updates}>
          <AnimatePresence initial={false}>
            {events.map((e, i) => (
              <motion.li key={e.title} className={styles.updateWrap} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
                <div className={styles.update} data-current={i === 0 || undefined}>
                  <span className={styles.pin} aria-hidden="true" />
                  <div className={styles.grow}>
                    <p className={styles.updateTitle}>{e.title}</p>
                    <p className={styles.updateText}>{e.detail}</p>
                  </div>
                  <time className={styles.updateTime}>{e.time}</time>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      </div>

      <AnimatePresence initial={false}>
        {at >= 2 && !done && (
          <motion.div key="contact" className={styles.clip} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
            <div className={styles.block}>
              <CourierContact open={contact} onOpen={() => setContact(true)} onClose={() => setContact(false)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.block}>
        <h3 className={styles.heading}>Order 4821, {items.length} items</h3>
        <ul className={styles.items}>
          {items.map((it) => (
            <li key={it.name} className={styles.item}>
              <img className={styles.thumb} src={it.image} alt="" width={48} height={48} />
              <div className={styles.grow}>
                <p className={styles.strong}>{it.name}</p>
                <p className={styles.muted}>{it.note}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className={styles.address}><MapPin size={iconSize.md} aria-hidden="true" />24 Alder Street, apartment 3</p>
      </div>

      <div className={styles.demo}>
        <span className={styles.muted}>Sample order, updates are simulated.</span>
        <Button size="sm" variant="secondary" onClick={() => { if (done) { setAt(0); setContact(false) } else setAt(at + 1) }}>
          {done ? <><RotateCcw size={iconSize.sm} aria-hidden="true" /> Start again</> : 'Next update'}
        </Button>
      </div>
      <p className={styles.srOnly} role="status">{`${stage.title}. ${stage.summary}. ${done ? 'Delivered' : `Estimated arrival ${stage.eta}`}.`}</p>
    </section>
  )
}
