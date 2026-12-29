'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, CircleAlert, LoaderCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { SearchField } from '../../inputs/search-field/search-field'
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
  /** Tools to list. */
  connectors?: Connector[]
  /** Ids connected on mount. */
  defaultConnected?: string[]
  /** Called with the new list after a connect or disconnect finishes. */
  onConnectedChange?: (ids: string[]) => void
  /** Used in the permissions heading. */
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
  { id: 'chat', name: 'Team chat', description: 'Search threads', mark: 'chat', account: 'northwind', sync: { count: 2260, noun: 'messages' }, scopes: ['Read channel history', 'Post replies when you ask'] },
  { id: 'code', name: 'Code host', description: 'Review pull requests', mark: 'code', account: 'northwind-labs', sync: { count: 342, noun: 'pull requests' }, scopes: ['Read repositories', 'Comment on pull requests'] },
  { id: 'docs', name: 'Documents', description: 'Find pages', mark: 'docs', account: 'Northwind wiki', sync: { count: 1180, noun: 'pages' }, scopes: ['Read pages', 'Create drafts'] },
  { id: 'drive', name: 'Cloud drive', description: 'Open files', mark: 'drive', account: 'Maya\'s drive', sync: { count: 5612, noun: 'files' }, scopes: ['Read files', 'Read sharing settings'] },
  { id: 'issues', name: 'Issue tracker', description: 'Manage issues', mark: 'issues', account: 'Northwind product', sync: { count: 129, noun: 'issues' }, scopes: ['Read issues', 'Create and update issues'] },
  { id: 'support', name: 'Help desk', description: 'Track support tickets', mark: 'support', account: 'Support inbox', sync: { count: 953, noun: 'tickets' }, scopes: ['Read tickets', 'Draft replies'], failOnce: 'A workspace admin has to approve this' },
  { id: 'crm', name: 'Customer records', description: 'Find accounts', mark: 'crm', account: 'Northwind sales', sync: { count: 408, noun: 'accounts' }, scopes: ['Read accounts', 'Add notes'] },
]

type Phase = 'idle' | 'authorizing' | 'syncing' | 'connected' | 'error'
type State = { phase: Phase; t: number; synced: number; failed: boolean; error?: string }
const idleState: State = { phase: 'idle', t: 0, synced: 0, failed: false }
const nf = new Intl.NumberFormat('en-US')

/** One tool: what it is doing on the left, the one thing you can do with it on the right, and its permissions underneath. */
function Row({ c, s, open, panelId, assistantName, onConnect, onCancel, onToggle, onDisconnect }: {
  c: Connector
  s: State
  open: boolean
  panelId: string
  assistantName: string
  onConnect: () => void
  onCancel: () => void
  onToggle: () => void
  onDisconnect: () => void
}) {
  const reduced = useReducedMotion()
  const [confirming, setConfirming] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const total = c.sync?.count ?? 0
  const connected = s.phase === 'connected'
  const busy = s.phase === 'authorizing' || s.phase === 'syncing'
  const failed = s.phase === 'error'
  const shown = connected && open
  useEffect(() => { if (!shown) setConfirming(false) }, [shown])

  let line: ReactNode = c.description
  if (s.phase === 'authorizing') line = s.t < 4 ? `Redirecting to ${c.name}` : 'Waiting for approval'
  else if (s.phase === 'syncing') line = `Syncing ${nf.format(s.synced)} of ${nf.format(total)} ${c.sync?.noun ?? 'items'}`
  else if (failed) line = <><CircleAlert size={iconSize.sm} aria-hidden="true" />{s.error}</>
  else if (connected) line = [c.account, c.sync ? `${nf.format(total)} ${c.sync.noun}` : ''].filter(Boolean).join(' · ')
  const key = `${s.phase}${s.phase === 'authorizing' && s.t >= 4 ? 'b' : ''}`
  const progress = s.phase === 'syncing' && total ? 0.2 + (0.8 * s.synced) / total : Math.min(0.2, s.t / 40)

  return (
    <li className={styles.row} data-state={s.phase}>
      <div className={styles.main}>
        <ConnectorMark mark={c.mark} />
        <div className={styles.text}>
          <span className={styles.name}>{c.name}</span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={key} className={styles.line} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={transitions.enter}>{line}</motion.span>
          </AnimatePresence>
        </div>
        {/* One button for every state, so focus stays put while the label changes. */}
        <Button
          ref={toggle}
          size="sm"
          variant={connected || busy ? 'ghost' : 'secondary'}
          className={styles.action}
          aria-label={connected ? `Connected, manage ${c.name}` : busy ? `Cancel connecting ${c.name}` : failed ? `Retry connecting ${c.name}` : `Connect ${c.name}`}
          aria-expanded={connected ? open : undefined}
          aria-controls={shown ? panelId : undefined}
          onClick={connected ? onToggle : busy ? onCancel : onConnect}
        >
          {connected && <Check size={iconSize.sm} className={styles.ok} aria-hidden="true" />}
          {busy && <LoaderCircle size={iconSize.sm} className={styles.spin} aria-hidden="true" />}
          {connected ? <span className={styles.stateWord}>Connected</span> : busy ? 'Cancel' : failed ? 'Retry' : 'Connect'}
          {connected && <ChevronDown size={iconSize.sm} className={styles.chevron} aria-hidden="true" />}
        </Button>
      </div>
      <span className={styles.track} data-on={busy || undefined} aria-hidden="true"><span className={styles.trackFill} style={{ transform: `scaleX(${busy ? progress : 0})` }} /></span>
      <AnimatePresence initial={false}>
        {shown && (
          <motion.div id={panelId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <div className={styles.panel} role="region" aria-label={`${c.name} permissions`}>
              <p className={styles.panelTitle}>{assistantName} can</p>
              <ul className={styles.scopes}>
                {(c.scopes ?? []).map((scope) => <li key={scope}><Check size={iconSize.sm} aria-hidden="true" />{scope}</li>)}
              </ul>
              {confirming ? (
                <div className={styles.confirm} role="group" aria-label={`Disconnect ${c.name}`}>
                  <span>Disconnect {c.name}?</span>
                  <Button size="sm" variant="ghost" autoFocus onClick={() => setConfirming(false)}>Keep</Button>
                  <Button size="sm" variant="danger" onClick={() => { onDisconnect(); toggle.current?.focus() }}>Disconnect</Button>
                </div>
              ) : (
                <div className={styles.confirm}><Button size="sm" variant="soft" onClick={() => setConfirming(true)}>Disconnect</Button></div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

/** The tools an assistant can reach, one row each. A row redirects, waits for approval and runs a first sync in place, then lists what was granted and offers Disconnect with a confirm. Simulated, nothing is sent. */
export function IntegrationConnect({
  connectors = samples,
  defaultConnected = ['code', 'drive'],
  onConnectedChange,
  assistantName = 'Assistant',
  title = 'Connect your tools',
  searchable = true,
  searchPlaceholder = 'Search tools',
  autoPlay = true,
  className,
}: IntegrationConnectProps) {
  const [states, setStates] = useState<Record<string, State>>(() => Object.fromEntries(connectors.map((c) => [c.id, defaultConnected.includes(c.id) ? { ...idleState, phase: 'connected' as const, synced: c.sync?.count ?? 0 } : idleState])))
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [auto, setAuto] = useState(autoPlay)
  const [visible, setVisible] = useState(false)
  const [step, setStep] = useState(0)
  const root = useRef<HTMLElement>(null)
  const prev = useRef<string>('')
  const prevConnected = useRef<Record<string, boolean>>({})
  const baseId = useId()

  const get = (id: string) => states[id] ?? idleState
  const set = (id: string, patch: Partial<State>) => setStates((p) => ({ ...p, [id]: { ...(p[id] ?? idleState), ...patch } }))
  const connectedIds = connectors.filter((c) => get(c.id).phase === 'connected').map((c) => c.id)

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

  return (
    <section ref={root} data-house="" className={cx(styles.root, className)} aria-labelledby={`${baseId}-t`} onPointerDownCapture={() => setAuto(false)} onKeyDownCapture={() => setAuto(false)}>
      <header className={styles.head}>
        <h3 id={`${baseId}-t`} className={styles.title}>{title}</h3>
        <span className={styles.count}>
          <span aria-hidden="true"><AnimatedCounter value={done} size="sm" /> of {connectors.length} connected</span>
          <span className={styles.sr}>{done} of {connectors.length} tools connected</span>
        </span>
      </header>
      {searchable && (
        <div className={styles.search}><SearchField label={searchPlaceholder} placeholder={searchPlaceholder} value={query} onValueChange={setQuery} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} /></div>
      )}
      <ul className={styles.list}>
        <GlideHighlight hover="li" className={styles.highlight} />
        {shown.map((c) => (
          <Row
            key={c.id}
            c={c}
            s={get(c.id)}
            open={openId === c.id}
            panelId={`${baseId}-${c.id}`}
            assistantName={assistantName}
            onConnect={() => connect(c)}
            onCancel={() => { set(c.id, { ...idleState, failed: get(c.id).failed }); setMessage(`Stopped connecting ${c.name}.`) }}
            onToggle={() => setOpenId(openId === c.id ? null : c.id)}
            onDisconnect={() => { set(c.id, { ...idleState, failed: true }); setOpenId(null); setMessage(`${c.name} is disconnected.`) }}
          />
        ))}
      </ul>
      {shown.length === 0 && (
        <div className={styles.empty}>
          <p>No tools match "{query}".</p>
          <Button size="sm" variant="soft" onClick={() => setQuery('')}>Clear search</Button>
        </div>
      )}
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}

/** Preview: the list alone. Every connection here is simulated. */
export function IntegrationConnectDemo() {
  return (
    <div className={styles.demo} data-house="">
      <IntegrationConnect autoPlay={false} />
      <p className={styles.sampleNote}>Sample tools. Connecting is simulated and nothing leaves this page.</p>
    </div>
  )
}
