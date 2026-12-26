'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, CircleAlert, Cloud, Columns3, FileText, GitBranch, HardDrive, Hash, Layers, LoaderCircle, Search, Share2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import styles from './integration-connect.module.css'

export type ConnectorMarkId = 'slack' | 'github' | 'notion' | 'drive' | 'linear' | 'jira' | 'salesforce' | 'hubspot'

export type Connector = {
  /** Stable id. */
  id: string
  /** App name. */
  name: string
  /** What the assistant can do with the app. */
  description: string
  /** Built-in generic mark id. */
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
  /** Apps to list. */
  connectors?: Connector[]
  /** Ids connected on mount. */
  defaultConnected?: string[]
  /** Called with the new list after a connect or disconnect finishes. */
  onConnectedChange?: (ids: string[]) => void
  /** Used in the scopes heading and the announcements. */
  assistantName?: string
  /** Card heading. */
  title?: string
  /** Shows the search field. */
  searchable?: boolean
  /** Placeholder for the search field. */
  searchPlaceholder?: string
  /** Plays a short scripted run once on screen. Stops at the first pointer or key press. */
  autoPlay?: boolean
  /** Class on the root card. */
  className?: string
}

const marks: Record<ConnectorMarkId, { icon: ReactNode; tone: string }> = {
  slack: { icon: <Hash size={14} />, tone: 'var(--tone-orchid)' },
  github: { icon: <GitBranch size={14} />, tone: 'var(--foreground)' },
  notion: { icon: <FileText size={14} />, tone: 'var(--foreground)' },
  drive: { icon: <HardDrive size={14} />, tone: 'var(--tone-teal)' },
  linear: { icon: <Layers size={14} />, tone: 'var(--tone-violet)' },
  jira: { icon: <Columns3 size={14} />, tone: 'var(--tone-sky)' },
  salesforce: { icon: <Cloud size={14} />, tone: 'var(--tone-sky)' },
  hubspot: { icon: <Share2 size={14} />, tone: 'var(--tone-rose)' },
}

/** A small generic glyph for an app. Not a brand logo. */
export function ConnectorMark({ mark, size = 24 }: { mark: ConnectorMarkId; size?: number }) {
  const m = marks[mark]
  return (
    <span className={styles.mark} style={{ width: size, height: size, color: m.tone }} aria-hidden="true">
      {m.icon}
    </span>
  )
}

const samples: Connector[] = [
  { id: 'slack', name: 'Slack', description: 'Search threads', mark: 'slack', account: 'northwind.slack.com', sync: { count: 1840, noun: 'messages' }, scopes: ['Read channel history', 'Post replies as Claude', 'Look up people'] },
  { id: 'github', name: 'GitHub', description: 'Search code and pull requests', mark: 'github', account: 'northwind-labs', sync: { count: 342, noun: 'pull requests' }, scopes: ['Read repositories', 'Read pull requests', 'Comment on issues'] },
  { id: 'notion', name: 'Notion', description: 'Find pages', mark: 'notion', account: 'Northwind workspace', sync: { count: 620, noun: 'pages' }, scopes: ['Read pages', 'Create pages'] },
  { id: 'drive', name: 'Google Drive', description: 'Find files', mark: 'drive', account: 'maya@northwind.co', sync: { count: 5612, noun: 'files' }, scopes: ['Read files', 'Read sharing settings'] },
  { id: 'linear', name: 'Linear', description: 'Manage issues', mark: 'linear', account: 'northwind', sync: { count: 214, noun: 'issues' }, scopes: ['Read issues', 'Create and update issues'] },
  { id: 'jira', name: 'Jira', description: 'Track tickets', mark: 'jira', account: 'northwind.atlassian.net', sync: { count: 980, noun: 'tickets' }, scopes: ['Read tickets', 'Comment on tickets'] },
  { id: 'salesforce', name: 'Salesforce', description: 'Find accounts', mark: 'salesforce', account: 'Northwind org', sync: { count: 1320, noun: 'accounts' }, scopes: ['Read accounts', 'Read opportunities'], failOnce: 'Needs admin approval' },
  { id: 'hubspot', name: 'HubSpot', description: 'View contacts', mark: 'hubspot', account: 'Northwind portal', sync: { count: 2480, noun: 'contacts' }, scopes: ['Read contacts', 'Read deals'] },
]

type Phase = 'idle' | 'authorizing' | 'syncing' | 'connected' | 'error'
type State = { phase: Phase; t: number; synced: number; failed: boolean; error?: string }
const idleState: State = { phase: 'idle', t: 0, synced: 0, failed: false }
const nf = new Intl.NumberFormat('en-US')

function Row({ c, s, open, confirm, assistant, onConnect, onCancel, onToggle, onAskDisconnect, onDisconnect, onKeep }: {
  c: Connector
  s: State
  open: boolean
  confirm: boolean
  assistant: string
  onConnect: () => void
  onCancel: () => void
  onToggle: () => void
  onAskDisconnect: () => void
  onDisconnect: () => void
  onKeep: () => void
}) {
  const reduced = useReducedMotion()
  const detailsId = useId()
  const total = c.sync?.count ?? 0
  const connected = s.phase === 'connected'
  const busy = s.phase === 'authorizing' || s.phase === 'syncing'
  let line: ReactNode = c.description
  if (s.phase === 'authorizing') line = s.t < 4 ? `Redirecting to ${c.name}` : `Authorizing ${c.name}`
  else if (s.phase === 'syncing') line = `Syncing ${nf.format(s.synced)} of ${nf.format(total)} ${c.sync?.noun ?? 'items'}`
  else if (s.phase === 'error') line = <span className={styles.errText}><CircleAlert size={13} aria-hidden="true" />{s.error}</span>
  else if (connected) line = `${c.account ?? ''}${c.sync ? ` · ${nf.format(total)} ${c.sync.noun}` : ''}`
  const key = `${s.phase}${s.phase === 'authorizing' ? (s.t < 4 ? 'a' : 'b') : ''}`
  const swap = reduced ? { initial: false as const } : { initial: { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: duration.fast } }
  return (
    <li className={styles.item}>
      <div className={styles.row}>
        <ConnectorMark mark={c.mark} />
        <div className={styles.text}>
          <span className={styles.name}>{c.name}</span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={key} className={styles.line} {...swap}>{line}</motion.span>
          </AnimatePresence>
        </div>
        <div className={styles.action}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={s.phase} className={styles.actionInner} {...swap}>
              {connected ? (
                <button type="button" className={styles.connected} aria-expanded={open} aria-controls={detailsId} onClick={onToggle}>
                  <Check size={15} aria-hidden="true" className={styles.check} />
                  Connected
                  <ChevronDown size={15} aria-hidden="true" className={cx(styles.chev, open && styles.chevOpen)} />
                </button>
              ) : busy ? (
                <button type="button" className={styles.btn} onClick={onCancel} aria-label={`Cancel connecting ${c.name}`}>
                  <LoaderCircle size={14} className={styles.spin} aria-hidden="true" />
                  Cancel
                </button>
              ) : s.phase === 'error' ? (
                <button type="button" className={styles.btn} onClick={onConnect} aria-label={`Retry connecting ${c.name}`}>Retry</button>
              ) : (
                <button type="button" className={styles.btn} onClick={onConnect} aria-label={`Connect ${c.name}`}>Connect</button>
              )}
            </motion.span>
          </AnimatePresence>
        </div>
        <span className={styles.hair} aria-hidden="true">
          <span className={styles.hairFill} style={{ transform: `scaleX(${s.phase === 'syncing' && total ? s.synced / total : s.phase === 'authorizing' ? 0.04 : 0})`, opacity: busy ? 1 : 0 }} />
        </span>
      </div>
      <AnimatePresence initial={false}>
        {connected && open && (
          <motion.div id={detailsId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
            <div className={styles.details}>
              <p className={styles.scopesTitle}>{assistant} can</p>
              <ul className={styles.scopes}>
                {(c.scopes ?? []).map((sc) => (
                  <li key={sc}><Check size={13} aria-hidden="true" />{sc}</li>
                ))}
              </ul>
              {confirm ? (
                <div className={styles.confirm} role="group" aria-label={`Disconnect ${c.name}`}>
                  <span>Disconnect {c.name}?</span>
                  <button type="button" className={styles.danger} onClick={onDisconnect}>Disconnect</button>
                  <button type="button" className={styles.btn} onClick={onKeep}>Keep</button>
                </div>
              ) : (
                <button type="button" className={styles.btn} onClick={onAskDisconnect}>Disconnect</button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

/** A "Connect your tools" card for an AI assistant. Each app redirects, authorizes and runs a first sync, then lists its granted scopes and offers Disconnect with an inline confirm. Simulated, nothing is sent. */
export function IntegrationConnect({
  connectors = samples,
  defaultConnected = ['github', 'drive'],
  onConnectedChange,
  assistantName = 'Claude',
  title = 'Connect your tools',
  searchable = true,
  searchPlaceholder = 'Search apps',
  autoPlay = true,
  className,
}: IntegrationConnectProps) {
  const [states, setStates] = useState<Record<string, State>>(() => Object.fromEntries(connectors.map((c) => [c.id, defaultConnected.includes(c.id) ? { ...idleState, phase: 'connected' as const, synced: c.sync?.count ?? 0 } : idleState])))
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [auto, setAuto] = useState(autoPlay)
  const [visible, setVisible] = useState(false)
  const [step, setStep] = useState(0)
  const root = useRef<HTMLElement>(null)
  const prev = useRef<string>('')
  const searchId = useId()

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
    setMessage(`Connecting ${c.name}. Simulated, nothing was sent.`)
  }
  const done = connectors.filter((c) => get(c.id).phase === 'connected').length
  useEffect(() => {
    const changed = connectors.find((c) => get(c.id).phase === 'connected' && !(prev2.current[c.id]))
    if (changed) setMessage(`${changed.name} connected${changed.sync ? `, ${nf.format(changed.sync.count)} ${changed.sync.noun} synced` : ''}.`)
    const failed = connectors.find((c) => get(c.id).phase === 'error')
    if (failed) setMessage(`${failed.name} failed: ${get(failed.id).error}.`)
    prev2.current = Object.fromEntries(connectors.map((c) => [c.id, get(c.id).phase === 'connected']))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states])
  const prev2 = useRef<Record<string, boolean>>({})

  useEffect(() => {
    if (!auto || !visible || anyBusy || step > 2) return
    const slack = connectors[0]
    const sf = connectors.find((c) => c.failOnce)
    const t = window.setTimeout(() => {
      if (step === 0 && slack && get(slack.id).phase === 'idle') connect(slack)
      else if (step === 1 && sf && get(sf.id).phase === 'idle') connect(sf)
      else if (step === 2 && sf && get(sf.id).phase === 'error') connect(sf)
      setStep((n) => n + 1)
    }, step === 0 ? 1600 : 1400)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, visible, anyBusy, step])

  const q = query.trim().toLowerCase()
  const list = connectors.filter((c) => !q || [c.name, c.description, c.account ?? ''].some((v) => v.toLowerCase().includes(q)))

  return (
    <section ref={root} className={cx(styles.root, className)} aria-labelledby={`${searchId}-t`} onPointerDownCapture={() => setAuto(false)} onKeyDownCapture={() => setAuto(false)}>
      <header className={styles.head}>
        <h3 id={`${searchId}-t`} className={styles.title}>{title}</h3>
        <span className={styles.count}>{done} of {connectors.length} connected</span>
      </header>
      {searchable && (
        <label className={styles.search}>
          <Search size={16} aria-hidden="true" />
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
      <ul className={styles.list}>
        {list.map((c) => (
          <Row
            key={c.id}
            c={c}
            s={get(c.id)}
            open={openId === c.id}
            confirm={confirmId === c.id}
            assistant={assistantName}
            onConnect={() => connect(c)}
            onCancel={() => { set(c.id, { ...idleState, failed: get(c.id).failed }); setMessage(`Cancelled connecting ${c.name}.`) }}
            onToggle={() => { setOpenId(openId === c.id ? null : c.id); setConfirmId(null) }}
            onAskDisconnect={() => setConfirmId(c.id)}
            onDisconnect={() => { set(c.id, { ...idleState, failed: true }); setOpenId(null); setConfirmId(null); setMessage(`${c.name} disconnected.`) }}
            onKeep={() => setConfirmId(null)}
          />
        ))}
        {list.length === 0 && <li className={styles.empty}>No apps match &ldquo;{query}&rdquo;.</li>}
      </ul>
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}
