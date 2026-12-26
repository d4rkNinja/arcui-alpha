'use client'
import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { Check, ChevronDown, ExternalLink, Globe, Link2, Lock, Mail, MessageSquare, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, scrim, shake, sheet, transitions } from '../../../design-system/motion/presets'
import { blur, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import styles from './share-panel.module.css'

export type SharePerson = { id: string; name: string; /** Image URL. A generated avatar is used when omitted. */ avatar?: string }
export type ShareAccess = { value: string; label: string; description: string; icon: ReactNode }
export type ShareChannel = { id: string; label: string; icon: ReactNode; /** Shown once onChannel resolves. Keep it about as long as the label. */ doneLabel: string }
export type ShareSubmission = { people: SharePerson[]; access: string }
export type SharePanelProps = {
  /** Name of the thing being shared, shown in the panel title as Share "title". */
  title?: string
  /** The URL shown in the link row and written to the clipboard by Copy. */
  link?: string
  /** Alias of link. */
  url?: string
  /** Recent people. Picking one flies its avatar up into the Send to row. Plain names are accepted too. */
  people?: (SharePerson | string)[]
  /** Access levels, shown in a listbox under the link. */
  access?: ShareAccess[]
  /** Channel buttons with in-place pending and done feedback. */
  channels?: ShareChannel[]
  /** Starting access value. Defaults to the first entry in access. */
  defaultAccess?: string
  /** Receives the picked people and access. A returned promise holds the sending state, a rejection keeps the panel open with an error. */
  onSend?: (submission: ShareSubmission) => void | Promise<unknown>
  /** Called with the channel id. A promise holds that button's pending state, a rejection shows Failed on it. */
  onChannel?: (channel: string) => void | Promise<unknown>
  /** Called after the link is copied, with the access level it was copied under. */
  onCopy?: (access: string) => void
  /** Trigger button text. */
  label?: string
  /** Which edge of the button stays put while the panel grows. */
  align?: 'start' | 'end' | 'center'
  /** Up to 520px wide the panel opens as a bottom sheet over a dimmed backdrop. */
  sheetOnPhones?: boolean
  /** Class on the root. */
  className?: string
}

const defaultPeople: SharePerson[] = ['Ana Ruiz', 'Sam Lee', 'Maya Chen', 'Leo Brandt', 'Ines Okafor'].map((name) => ({ id: name.split(' ')[0].toLowerCase(), name }))
const defaultAccess: ShareAccess[] = [
  { value: 'team', label: 'Team', description: 'Anyone on the team can view', icon: <Lock size={16} aria-hidden="true" /> },
  { value: 'comment', label: 'Team can comment', description: 'Teammates can view and comment', icon: <MessageSquare size={16} aria-hidden="true" /> },
  { value: 'public', label: 'Anyone with the link', description: 'Can view and comment', icon: <Globe size={16} aria-hidden="true" /> },
]
const defaultChannels: ShareChannel[] = [
  { id: 'slack', label: 'Slack', doneLabel: 'Posted', icon: <MessageSquare size={16} aria-hidden="true" /> },
  { id: 'email', label: 'Email', doneLabel: 'Sent', icon: <Mail size={16} aria-hidden="true" /> },
]

type Phase = 'closed' | 'panel' | 'sent'
type Pending = 'idle' | 'pending' | 'done' | 'error'
const phoneQuery = '(max-width: 520px)'
function usePhone() {
  return useSyncExternalStore(
    (cb) => {
      if (typeof window.matchMedia !== 'function') return () => undefined
      const m = window.matchMedia(phoneQuery)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(phoneQuery).matches,
    () => false,
  )
}
const avatarOf = (p: SharePerson) => p.avatar ?? v2Avatar(p.name)
const list = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

function CountRoll({ value }: { value: number }) {
  const reduced = useReducedMotion()
  const [prev, setPrev] = useState(value)
  const [dir, setDir] = useState(1)
  if (prev !== value) { setDir(value > prev ? 1 : -1); setPrev(value) }
  return (
    <span className={styles.roll}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 * dir }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 * dir }} transition={transitions.press}>{value}</motion.span>
      </AnimatePresence>
    </span>
  )
}

function Face({ current, onSize, className, children }: { current: boolean; onSize: (w: number, h: number) => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !current) return
    const report = () => onSize(el.offsetWidth, el.offsetHeight)
    report()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [current, onSize])
  const hidden = reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, filter: `blur(${blur.subtle}px)` }
  return (
    <motion.div ref={ref} className={cx(styles.face, className)} initial={hidden} animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={hidden} transition={transitions.press}>
      {children}
    </motion.div>
  )
}

/** A Share button that springs open into a panel with copy link, access level, channels and recent people, then folds into a sent confirmation. */
export function SharePanel({ title = 'Q3 roadmap', link, url, people: peopleProp, access = defaultAccess, channels = defaultChannels, defaultAccess: startAccess, onSend, onChannel, onCopy, label = 'Share', align = 'end', sheetOnPhones = true, className }: SharePanelProps) {
  const href = link ?? url ?? 'https://example.com/d/q3-roadmap'
  const people: SharePerson[] = peopleProp ? peopleProp.map((p) => (typeof p === 'string' ? { id: p.toLowerCase().replace(/\s+/g, '-'), name: p } : p)) : defaultPeople
  const reduced = useReducedMotion()
  const phone = usePhone()
  const asSheet = sheetOnPhones && phone
  const uid = useId()
  const copyLater = useTimeout()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const copyBtn = useRef<HTMLButtonElement>(null)
  const doneBtn = useRef<HTMLButtonElement>(null)
  const accessBtn = useRef<HTMLButtonElement>(null)
  const alive = useRef(true)
  const refocus = useRef(false)
  const controls = useDragControls()
  const [phase, setPhase] = useState<Phase>('closed')
  const [accessValue, setAccessValue] = useState(startAccess ?? access[0]?.value ?? '')
  const [listOpen, setListOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [copied, setCopied] = useState(false)
  const [state, setState] = useState<Record<string, Pending>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [sentTo, setSentTo] = useState<string[]>([])
  const [shakes, setShakes] = useState(0)
  const [closed, setClosed] = useState({ w: 86, h: 32 })
  const [size, setSize] = useState({ w: 86, h: 32 })
  const current = access.find((a) => a.value === accessValue) ?? access[0]
  const chosen = picked.map((id) => people.find((p) => p.id === id)).filter((p): p is SharePerson => !!p)

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const faceSize = useCallback((key: string) => (w: number, h: number) => {
    if (key === 'closed') setClosed((c) => (c.w === w && c.h === h ? c : { w, h }))
    setSize((s) => (s.w === w && s.h === h ? s : { w, h }))
  }, [])
  const sizeClosed = useCallback((w: number, h: number) => faceSize('closed')(w, h), [faceSize])
  const sizePanel = useCallback((w: number, h: number) => faceSize('panel')(w, h), [faceSize])

  const close = () => { refocus.current = true; setPhase('closed'); setListOpen(false); setBusy(false); setError(''); setSize(closed) }
  const open = () => { setPhase('panel'); setNote('') }
  useEffect(() => {
    if (phase === 'closed' && refocus.current) { refocus.current = false; trigger.current?.focus() }
    if (phase === 'panel') copyBtn.current?.focus()
    if (phase === 'sent') doneBtn.current?.focus()
  }, [phase])
  const listWasOpen = useRef(false)
  useEffect(() => {
    if (listOpen) root.current?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')?.focus({ preventScroll: true })
    else if (listWasOpen.current) accessBtn.current?.focus({ preventScroll: true })
    listWasOpen.current = listOpen
  }, [listOpen])
  useEffect(() => {
    if (phase === 'closed' || asSheet) return
    const away = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) { refocus.current = false; setPhase('closed'); setListOpen(false); setSize(closed) } }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [phase, asSheet, closed])

  const copy = async () => {
    try { await navigator.clipboard?.writeText(href) } catch { /* the link is still shown for manual copy */ }
    onCopy?.(accessValue)
    setCopied(true); setNote('Link copied')
    copyLater(() => setCopied(false), 1800)
  }
  const chooseAccess = (value: string) => { setAccessValue(value); setListOpen(false); setNote(`Access set to ${access.find((a) => a.value === value)?.label ?? value}`) }
  const togglePerson = (p: SharePerson) => {
    setPicked((ids) => (ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id]))
    setNote(picked.includes(p.id) ? `Removed ${p.name}` : `Added ${p.name}`)
  }
  const runChannel = async (c: ShareChannel) => {
    if (state[c.id] === 'pending') return
    setState((s) => ({ ...s, [c.id]: 'pending' }))
    try {
      await onChannel?.(c.id)
      if (!alive.current) return
      setState((s) => ({ ...s, [c.id]: 'done' })); setNote(`${c.label}: ${c.doneLabel}`)
    } catch {
      if (alive.current) { setState((s) => ({ ...s, [c.id]: 'error' })); setNote(`${c.label}: Failed`) }
    }
  }
  const send = async () => {
    if (busy) return
    if (!chosen.length) { setShakes((n) => n + 1); setNote('Pick at least one person'); return }
    setBusy(true); setError('')
    try {
      await onSend?.({ people: chosen, access: accessValue })
      if (!alive.current) return
      const names = chosen.map((p) => p.name)
      setSentTo(names); setNote(`Sent to ${list(names)}`)
      setBusy(false); setPicked([]); setPhase('sent'); setListOpen(false)
    } catch {
      if (alive.current) { setBusy(false); setError('Could not send. Try again.') }
    }
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    if (listOpen) setListOpen(false)
    else if (phase !== 'closed') close()
  }
  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft']
    if (!keys.includes(e.key)) return
    e.preventDefault()
    const opts = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'))
    const at = opts.indexOf(document.activeElement as HTMLElement)
    const next = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? at + 1 : at - 1
    opts[(next + opts.length) % opts.length]?.focus()
  }

  const panel = (
    <div className={styles.panel} role="dialog" aria-modal={asSheet || undefined} aria-labelledby={`${uid}-title`} onKeyDown={onKeyDown}>
      <div className={styles.head}>
        <h3 id={`${uid}-title`} className={styles.title}>Share &ldquo;{title}&rdquo;</h3>
        <button type="button" className={styles.icon} aria-label="Close" onClick={close}><X size={16} aria-hidden="true" /></button>
      </div>
      <div className={styles.linkRow}>
        <Link2 size={16} aria-hidden="true" className={styles.linkIcon} />
        <span className={styles.url}>{href}</span>
        <button ref={copyBtn} type="button" className={styles.copy} data-done={copied || undefined} onClick={copy}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={copied ? 'copied' : 'copy'} className={styles.copyText} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }} transition={transitions.press}>
              {copied ? <><Check size={14} aria-hidden="true" /> Copied</> : 'Copy'}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
      {current && (
        <div className={styles.accessBlock}>
          <button ref={accessBtn} type="button" className={styles.access} aria-haspopup="listbox" aria-expanded={listOpen} aria-controls={`${uid}-list`} onClick={() => setListOpen((v) => !v)}>
            <span className={styles.accessIcon}>{current.icon}</span>
            <span className={styles.accessText}><span className={styles.accessLabel}>{current.label}</span><span className={styles.accessHint}>{current.description}</span></span>
            <ChevronDown size={16} aria-hidden="true" className={styles.chevron} data-open={listOpen || undefined} />
          </button>
          <AnimatePresence initial={false}>
            {listOpen && (
              <motion.div className={styles.listWrap} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : collapse)}>
                <div id={`${uid}-list`} role="listbox" aria-label="Who has access" className={styles.list} onKeyDown={onListKey}>
                  {access.map((a) => (
                    <button key={a.value} type="button" role="option" aria-selected={a.value === accessValue} tabIndex={a.value === accessValue ? 0 : -1} className={styles.option} onClick={() => chooseAccess(a.value)}>
                      <span className={styles.accessIcon}>{a.icon}</span>
                      <span className={styles.accessText}><span className={styles.accessLabel}>{a.label}</span><span className={styles.accessHint}>{a.description}</span></span>
                      {a.value === accessValue && <Check size={16} aria-hidden="true" className={styles.tick} />}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
      {channels.length > 0 && (
        <div className={styles.channels}>
          {channels.map((c) => {
            const s = state[c.id] ?? 'idle'
            return (
              <button key={c.id} type="button" className={styles.channel} data-state={s} aria-busy={s === 'pending' || undefined} onClick={() => runChannel(c)}>
                <span className={styles.channelIcon} aria-hidden="true">{s === 'pending' ? <span className={styles.spin} /> : s === 'done' ? <Check size={16} /> : s === 'error' ? <X size={16} /> : c.icon}</span>
                <span>{s === 'done' ? c.doneLabel : s === 'error' ? 'Failed' : c.label}</span>
              </button>
            )
          })}
        </div>
      )}
      <motion.div key={shakes} className={styles.sendTo} animate={shakes && !reduced ? shake.animate : undefined} transition={shake.transition} data-empty={chosen.length === 0 || undefined}>
        <p className={styles.sendLabel} id={`${uid}-to`}>Send to</p>
        <div className={styles.chips} role="group" aria-labelledby={`${uid}-to`}>
          <AnimatePresence initial={false}>
            {chosen.map((p) => (
              <motion.span key={p.id} className={styles.chip} layout={!reduced} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} transition={spring.snappy}>
                <motion.img layoutId={reduced ? undefined : `${uid}-${p.id}`} src={avatarOf(p)} alt="" className={styles.chipAvatar} transition={spring.morph} />
                <span className={styles.chipName}>{p.name.split(' ')[0]}</span>
                <button type="button" className={styles.chipRemove} aria-label={`Remove ${p.name}`} onClick={() => togglePerson(p)}><X size={12} aria-hidden="true" /></button>
              </motion.span>
            ))}
          </AnimatePresence>
          {!chosen.length && <span className={styles.placeholder}>Pick someone below</span>}
        </div>
        <div className={styles.recent} role="group" aria-label="Recent people">
          {people.map((p) => {
            const on = picked.includes(p.id)
            return (
              <button key={p.id} type="button" className={styles.person} aria-pressed={on} onClick={() => togglePerson(p)}>
                <span className={styles.avatarSlot}>{!on && <motion.img layoutId={reduced ? undefined : `${uid}-${p.id}`} src={avatarOf(p)} alt="" className={styles.avatar} transition={spring.morph} />}{on && <span className={styles.avatarGhost} aria-hidden="true"><Check size={14} /></span>}</span>
                <span className={styles.personName}>{p.name.split(' ')[0]}</span>
              </button>
            )
          })}
        </div>
      </motion.div>
      <div className={styles.foot}>
        <p className={styles.error} role={error ? 'alert' : undefined}>{error}</p>
        <button type="button" className={styles.send} disabled={busy} onClick={send}>
          {busy ? <span className={styles.spinLight} aria-hidden="true" /> : null}
          <span>Send</span>
          {chosen.length > 0 && <CountRoll value={chosen.length} />}
        </button>
      </div>
    </div>
  )
  const sent = (
    <div className={styles.sent} role="dialog" aria-modal={asSheet || undefined} aria-label="Shared" onKeyDown={onKeyDown}>
      <span className={styles.sentCheck} aria-hidden="true"><Check size={20} strokeWidth={2.25} /></span>
      <p className={styles.sentText}>Sent to {list(sentTo)}</p>
      <button ref={doneBtn} type="button" className={styles.done} onClick={close}>Done</button>
    </div>
  )

  const radius = phase === 'closed' ? closed.h / 2 : 24
  const anchor = align === 'start' ? { left: 0 } : align === 'center' ? { left: '50%', translate: '-50% 0' } : { right: 0 }
  return (
    <div ref={root} className={cx(styles.root, className)} data-align={align} style={{ width: closed.w, height: closed.h }}>
      <motion.div className={styles.surface} data-phase={phase} style={anchor} initial={false}
        animate={{ width: asSheet && phase !== 'closed' ? closed.w : size.w, height: asSheet && phase !== 'closed' ? closed.h : size.h, borderRadius: asSheet && phase !== 'closed' ? closed.h / 2 : radius }}
        transition={reduced ? transitions.instant : spring.morph}>
        <AnimatePresence initial={false}>
          {(phase === 'closed' || asSheet) && (
            <Face key="closed" current={phase === 'closed' || asSheet} onSize={sizeClosed}>
              <button ref={trigger} type="button" className={styles.trigger} aria-haspopup="dialog" aria-expanded={phase !== 'closed'} onClick={open}>
                <ExternalLink size={16} aria-hidden="true" /><span>{label}</span>
              </button>
            </Face>
          )}
          {!asSheet && phase === 'panel' && <Face key="panel" current onSize={sizePanel} className={styles.panelFace}>{panel}</Face>}
          {!asSheet && phase === 'sent' && <Face key="sent" current onSize={sizePanel} className={styles.sentFace}>{sent}</Face>}
        </AnimatePresence>
      </motion.div>
      <AnimatePresence>
        {asSheet && phase !== 'closed' && (
          <div className={styles.sheetLayer}>
            <motion.div className={styles.scrim} {...scrim} onClick={close} aria-hidden="true" />
            <motion.div className={styles.sheet} {...sheet('bottom')} drag="y" dragControls={controls} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.5 }}
              onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) close() }}>
              <div className={styles.grabber} onPointerDown={(e) => controls.start(e)} aria-hidden="true"><span /></div>
              {phase === 'panel' ? panel : sent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <span className={styles.sr} role="status" aria-live="polite">{note}</span>
    </div>
  )
}

/** The Share button centred in a roomy stage, with a switch that makes sends and channel posts succeed or fail. */
export function SharePanelDemo() {
  const [outcome, setOutcome] = useState('success')
  const settle = (ms: number) => new Promise<void>((resolve, reject) => window.setTimeout(() => (outcome === 'failure' ? reject(new Error('Simulated failure')) : resolve()), ms))
  return (
    <div className={styles.demo}>
      <div className={styles.stage}>
        <SharePanel title="Q3 roadmap" align="center" onSend={() => settle(700)} onChannel={() => settle(900)} />
      </div>
      <div className={styles.simulate}>
        <span className={styles.simulateLabel}>Simulate</span>
        <SegmentedControl label="Simulated result" value={outcome} onValueChange={setOutcome} options={[{ value: 'success', label: 'Success' }, { value: 'failure', label: 'Failure' }]} />
      </div>
    </div>
  )
}
