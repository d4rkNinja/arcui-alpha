'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Check, CircleAlert, LoaderCircle, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { connectorArt } from './integration-connect-art'
import styles from './integration-connect.module.css'

export type ConnectorMarkId = keyof typeof connectorArt

export type Connector = {
  /** Stable id. */
  id: string
  /** Tool name. */
  name: string
  /** What the assistant can do with the tool. */
  description: string
  /** Built-in line drawing id. */
  mark: ConnectorMarkId
  /** Account shown once connected. */
  account?: string
  /** Plain-language capabilities granted on connect. */
  scopes?: string[]
  /** What the first sync reads. */
  sync?: { count: number; noun: string }
  /** Fails the first attempt with a reason, then succeeds on retry. */
  failOnce?: string
}

export type IntegrationConnectProps = {
  /** Tools to show as tiles. */
  connectors?: Connector[]
  /** Ids connected on mount. */
  defaultConnected?: string[]
  /** Called with the new list after a connect or disconnect finishes. */
  onConnectedChange?: (ids: string[]) => void
  /** Used in the permissions heading and the announcements. */
  assistantName?: string
  /** Panel heading. */
  title?: string
  /** Shows the search field. */
  searchable?: boolean
  /** Placeholder for the search field. */
  searchPlaceholder?: string
  /** Plays a short scripted run once on screen. Stops at the first pointer or key press. */
  autoPlay?: boolean
  /** Class on the root panel. */
  className?: string
}

/** A small line drawing for a tool. Original artwork, not a brand logo. */
export function ConnectorMark({ mark, size = 24 }: { mark: ConnectorMarkId; size?: number }) {
  const art = connectorArt[mark]
  return (
    <span className={styles.mark} style={{ width: size + 8, height: size + 8, color: art.tone }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size - 4} height={size - 4} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {art.paths.map((d) => <path key={d} d={d} />)}
      </svg>
    </span>
  )
}

const samples: Connector[] = [
  { id: 'whistlepost', name: 'Whistlepost', description: 'Crew chat for the night shift', mark: 'dispatch', account: 'nightjar-crew', sync: { count: 2260, noun: 'messages' }, scopes: ['Read channel history', 'Post replies as Lamplighter', 'Look up crew members'] },
  { id: 'rosterhall', name: 'Roster Hall', description: 'Who works which carriage', mark: 'roster', account: 'Crew desk, Nightjar Sleeper', sync: { count: 187, noun: 'shifts' }, scopes: ['Read shift rosters', 'Suggest shift swaps'] },
  { id: 'timetable', name: 'Timetable Desk', description: 'Departures, delays and platform changes', mark: 'timetable', account: 'Line 7 timetable', sync: { count: 408, noun: 'services' }, scopes: ['Read timetables', 'Read delay notices', 'Post platform changes'] },
  { id: 'depot', name: 'Depot Files', description: 'Manuals and maintenance sheets', mark: 'depot', account: 'depot@nightjar.example', sync: { count: 4375, noun: 'files' }, scopes: ['Read files', 'Read sharing settings'] },
  { id: 'signalbox', name: 'Signal Box', description: 'Track faults and repair jobs', mark: 'signals', account: 'North line faults', sync: { count: 129, noun: 'fault reports' }, scopes: ['Read fault reports', 'Create and update fault reports'] },
  { id: 'berths', name: 'Berth Ledger', description: 'Sleeper bookings and berth plans', mark: 'berths', account: 'Nightjar bookings', sync: { count: 1064, noun: 'bookings' }, scopes: ['Read bookings', 'Add notes to bookings'] },
  { id: 'freight', name: 'Freight Sheet', description: 'Parcel and mail wagon manifests', mark: 'freight', account: 'Eastgate freight yard', sync: { count: 953, noun: 'manifests' }, scopes: ['Read manifests', 'Read wagon loads'], failOnce: 'The yard manager has to approve this first' },
  { id: 'lostprop', name: 'Lost Property Log', description: 'Items left on board', mark: 'lostprop', account: 'Lost property office', sync: { count: 3190, noun: 'entries' }, scopes: ['Read entries', 'Read claim status'] },
]

type Phase = 'idle' | 'authorizing' | 'syncing' | 'connected' | 'error'
type State = { phase: Phase; t: number; synced: number; failed: boolean; error?: string }
const idleState: State = { phase: 'idle', t: 0, synced: 0, failed: false }
const nf = new Intl.NumberFormat('en-US')

function Tile({ c, s, open, inspectId, onConnect, onCancel, onToggle }: {
  c: Connector
  s: State
  open: boolean
  inspectId: string
  onConnect: () => void
  onCancel: () => void
  onToggle: () => void
}) {
  const reduced = useReducedMotion()
  const total = c.sync?.count ?? 0
  const connected = s.phase === 'connected'
  const busy = s.phase === 'authorizing' || s.phase === 'syncing'
  let line: ReactNode = c.description
  if (s.phase === 'authorizing') line = s.t < 4 ? `Handing over to ${c.name}` : `Waiting for ${c.name} to approve`
  else if (s.phase === 'syncing') line = `Reading ${nf.format(s.synced)} of ${nf.format(total)} ${c.sync?.noun ?? 'items'}`
  else if (s.phase === 'error') line = <span className={styles.errText}><CircleAlert size={iconSize.sm} aria-hidden="true" />{s.error}</span>
  else if (connected) line = `${c.account ?? ''}${c.sync ? ` · ${nf.format(total)} ${c.sync.noun}` : ''}`
  const key = `${s.phase}${s.phase === 'authorizing' ? (s.t < 4 ? 'a' : 'b') : ''}`
  const swap = reduced ? { initial: false as const } : { initial: { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: transitions.instant }
  const progress = s.phase === 'syncing' && total ? s.synced / total : s.phase === 'authorizing' ? 0.04 : 0
  return (
    <motion.li
      className={cx(styles.tile, connected && open && styles.tileOpen)}
      transition={transitions.enter}
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className={styles.tileTop}>
        <ConnectorMark mark={c.mark} />
        <span className={cx(styles.chip, connected && styles.chipOn, s.phase === 'error' && styles.chipErr)}>
          {connected ? 'On' : busy ? 'Linking' : s.phase === 'error' ? 'Blocked' : 'Off'}
        </span>
      </div>
      <span className={styles.name}>{c.name}</span>
      <div className={styles.status}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={key} className={styles.line} {...swap}>{line}</motion.span>
        </AnimatePresence>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.trackFill} style={{ transform: `scaleX(${progress})`, opacity: busy ? 1 : 0 }} />
        </span>
      </div>
      <div className={styles.action}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={s.phase} className={styles.actionInner} {...swap}>
            {connected ? (
              <button type="button" className={styles.btn} aria-expanded={open} aria-controls={inspectId} aria-label={`Manage ${c.name}`} onClick={onToggle}>
                <SlidersHorizontal size={iconSize.sm} aria-hidden="true" />
                Manage
              </button>
            ) : busy ? (
              <button type="button" className={styles.btn} onClick={onCancel} aria-label={`Cancel connecting ${c.name}`}>
                <LoaderCircle size={iconSize.sm} className={styles.spin} aria-hidden="true" />
                Cancel
              </button>
            ) : s.phase === 'error' ? (
              <button type="button" className={styles.btn} onClick={onConnect} aria-label={`Retry connecting ${c.name}`}>Retry</button>
            ) : (
              <button type="button" className={styles.btnPrimary} onClick={onConnect} aria-label={`Connect ${c.name}`}>Connect</button>
            )}
          </motion.span>
        </AnimatePresence>
      </div>
    </motion.li>
  )
}

/** A panel of tiles for the tools a night train crew assistant can reach, grouped into connected and not connected. A tile hands over, waits for approval and runs a first read, then moves to the connected group. Manage opens a permissions strip under that group with Disconnect and an inline confirm. Simulated, nothing is sent. */
export function IntegrationConnect({
  connectors = samples,
  defaultConnected = ['signalbox', 'berths', 'lostprop'],
  onConnectedChange,
  assistantName = 'Lamplighter',
  title = 'Tools for the night desk',
  searchable = true,
  searchPlaceholder = 'Search tools',
  autoPlay = true,
  className,
}: IntegrationConnectProps) {
  const reduced = useReducedMotion()
  const [states, setStates] = useState<Record<string, State>>(() => Object.fromEntries(connectors.map((c) => [c.id, defaultConnected.includes(c.id) ? { ...idleState, phase: 'connected' as const, synced: c.sync?.count ?? 0 } : idleState])))
  const [arrivals, setArrivals] = useState<string[]>(defaultConnected)
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [auto, setAuto] = useState(autoPlay)
  const [visible, setVisible] = useState(false)
  const [step, setStep] = useState(0)
  const root = useRef<HTMLElement>(null)
  const prev = useRef<string>('')
  const prevConnected = useRef<Record<string, boolean>>({})
  const baseId = useId()
  const inspectId = `${baseId}-inspect`

  const get = (id: string) => states[id] ?? idleState
  const set = (id: string, patch: Partial<State>) => setStates((p) => ({ ...p, [id]: { ...(p[id] ?? idleState), ...patch } }))
  const connectedIds = connectors.filter((c) => get(c.id).phase === 'connected').map((c) => c.id)
  const connectedKey = connectedIds.join(',')

  useEffect(() => {
    const ids = connectedKey ? connectedKey.split(',') : []
    setArrivals((current) => {
      const kept = current.filter((id) => ids.includes(id))
      const next = [...kept, ...ids.filter((id) => !kept.includes(id))]
      return next.length === current.length && next.every((id, i) => id === current[i]) ? current : next
    })
  }, [connectedKey])

  useEffect(() => {
    const key = connectedIds.join(',')
    if (prev.current !== key) {
      if (prev.current !== '' || key !== defaultConnected.join(',')) onConnectedChange?.(connectedIds)
      prev.current = key
    }
  })

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const anyBusy = connectors.some((c) => ['authorizing', 'syncing'].includes(get(c.id).phase))
  useInterval(() => {
    setStates((prevStates) => {
      const next = { ...prevStates }
      for (const c of connectors) {
        const s = prevStates[c.id] ?? idleState
        if (s.phase === 'authorizing') {
          if (s.t >= 8) next[c.id] = c.failOnce && !s.failed ? { ...s, phase: 'error', error: c.failOnce, failed: true } : { ...s, phase: 'syncing', synced: 0, t: 0 }
          else next[c.id] = { ...s, t: s.t + 1 }
        } else if (s.phase === 'syncing') {
          const total = c.sync?.count ?? 0
          const synced = Math.min(total, s.synced + Math.max(1, Math.ceil(total / 16)))
          next[c.id] = synced >= total ? { ...s, phase: 'connected', synced } : { ...s, synced }
        }
      }
      return next
    })
  }, anyBusy ? 100 : null)

  const connect = (c: Connector) => {
    set(c.id, { phase: 'authorizing', t: 0, synced: 0, error: undefined })
    setMessage(`Connecting ${c.name}. Simulated, nothing left this page.`)
  }
  const done = connectedIds.length
  useEffect(() => {
    const changed = connectors.find((c) => get(c.id).phase === 'connected' && !prevConnected.current[c.id])
    if (changed) setMessage(`${changed.name} is connected${changed.sync ? `, ${nf.format(changed.sync.count)} ${changed.sync.noun} read` : ''}.`)
    const failed = connectors.find((c) => get(c.id).phase === 'error')
    if (failed) setMessage(`${failed.name} could not connect: ${get(failed.id).error}.`)
    prevConnected.current = Object.fromEntries(connectors.map((c) => [c.id, get(c.id).phase === 'connected']))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states])

  useEffect(() => {
    if (!auto || !visible || anyBusy || step > 2) return
    const first = connectors.find((c) => get(c.id).phase === 'idle')
    const gated = connectors.find((c) => c.failOnce)
    const t = window.setTimeout(() => {
      if (step === 0 && first && get(first.id).phase === 'idle') connect(first)
      else if (step === 1 && gated && get(gated.id).phase === 'idle') connect(gated)
      else if (step === 2 && gated && get(gated.id).phase === 'error') connect(gated)
      setStep((n) => n + 1)
    }, step === 0 ? 1600 : 1400)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, visible, anyBusy, step])

  const q = query.trim().toLowerCase()
  const shown = connectors.filter((c) => !q || [c.name, c.description, c.account ?? ''].some((v) => v.toLowerCase().includes(q)))
  const arrivalOrder = new Map(arrivals.map((id, index) => [id, index]))
  const onList = shown.filter((c) => get(c.id).phase === 'connected').sort((a, b) => (arrivalOrder.get(a.id) ?? connectors.length) - (arrivalOrder.get(b.id) ?? connectors.length))
  const offList = shown.filter((c) => get(c.id).phase !== 'connected')
  const open = connectors.find((c) => c.id === openId && get(c.id).phase === 'connected')

  const renderTile = (c: Connector) => (
    <Tile
      key={c.id}
      c={c}
      s={get(c.id)}
      open={openId === c.id}
      inspectId={inspectId}
      onConnect={() => connect(c)}
      onCancel={() => { set(c.id, { ...idleState, failed: get(c.id).failed }); setMessage(`Stopped connecting ${c.name}.`) }}
      onToggle={() => { setOpenId(openId === c.id ? null : c.id); setConfirmId(null) }}
    />
  )

  return (
    <section ref={root} data-house className={cx(styles.root, className)} aria-labelledby={`${baseId}-t`} onPointerDownCapture={() => setAuto(false)} onKeyDownCapture={() => setAuto(false)}>
      <header className={styles.head}>
        <h3 id={`${baseId}-t`} className={styles.title}>{title}</h3>
        <span className={styles.note}>Simulated links</span>
        {searchable && (
          <label className={styles.search}>
            <Search size={iconSize.md} aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }}
            />
          </label>
        )}
      </header>

      <div className={styles.group}>
        <h4 className={styles.groupHead}>Connected <span className={styles.groupCount}>{onList.length}</span></h4>
        <ul className={styles.grid}>
          <AnimatePresence initial={false}>{onList.map(renderTile)}</AnimatePresence>
        </ul>
        {onList.length === 0 && <p className={styles.empty}>{q ? `Nothing connected matches “${query}”.` : 'No tools connected yet. Pick one below.'}</p>}
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key={open.id} id={inspectId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
              <div className={styles.inspect} role="region" aria-label={`${open.name} permissions`}>
                <div className={styles.inspectHead}>
                  <span className={styles.inspectTitle}>{assistantName} may use {open.name}</span>
                  <button type="button" className={styles.close} aria-label={`Close ${open.name} permissions`} onClick={() => { setOpenId(null); setConfirmId(null) }}><X size={iconSize.sm} aria-hidden="true" /></button>
                </div>
                <div className={styles.inspectBody}>
                  <ul className={styles.scopes}>
                    {(open.scopes ?? []).map((sc) => (
                      <li key={sc}><Check size={iconSize.sm} aria-hidden="true" />{sc}</li>
                    ))}
                  </ul>
                  {confirmId === open.id ? (
                    <div className={styles.confirm} role="group" aria-label={`Disconnect ${open.name}`}>
                      <span>Disconnect {open.name}?</span>
                      <button type="button" className={styles.danger} onClick={() => { set(open.id, { ...idleState, failed: true }); setOpenId(null); setConfirmId(null); setMessage(`${open.name} is disconnected.`) }}>Disconnect</button>
                      <button type="button" className={styles.btn} onClick={() => setConfirmId(null)}>Keep</button>
                    </div>
                  ) : (
                    <button type="button" className={styles.btn} onClick={() => setConfirmId(open.id)}>Disconnect</button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={styles.group}>
        <h4 className={styles.groupHead}>Not connected <span className={styles.groupCount}>{offList.length}</span></h4>
        <ul className={styles.grid}>
          <AnimatePresence initial={false}>{offList.map(renderTile)}</AnimatePresence>
        </ul>
        {offList.length === 0 && <p className={styles.empty}>{q ? `Nothing here matches “${query}”.` : 'Every tool is connected.'}</p>}
      </div>

      <footer className={styles.foot}>
        <span className={styles.count}>{done} of {connectors.length} tools connected</span>
      </footer>
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}

/** Preview: the connector panel sits in a crew-settings workspace. The scripted approval sequence only runs after its control is pressed. */
export function IntegrationConnectDemo() {
  const uid = useId()
  const [walkthrough, setWalkthrough] = useState(0)

  return (
    <section className={styles.demo} data-house aria-labelledby={`${uid}-title`}>
      <header className={styles.demoBar}>
        <div className={styles.demoHeading}>
          <h3 id={`${uid}-title`} className={styles.demoTitle}>Nightjar operations</h3>
          <p className={styles.demoSub}>Crew assistant settings · night desk</p>
        </div>
        <button type="button" className={styles.demoAction} onClick={() => setWalkthrough((n) => n + 1)}>
          <RotateCcw size={iconSize.sm} aria-hidden="true" />
          {walkthrough ? 'Replay sample flow' : 'Show sample flow'}
        </button>
      </header>
      <IntegrationConnect key={walkthrough} autoPlay={walkthrough > 0} className={styles.demoPanel} />
      <p className={styles.sampleNote}>Sample tools. Linking and syncing are simulated; nothing leaves this page.</p>
    </section>
  )
}
