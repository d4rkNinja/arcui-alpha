'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Code2, FileText, Globe, Link2, Lock, Mail, MessageSquare, Share2, Users, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, draw, fade, pop, shake, transitions } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { delay, iconSize, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button, type ButtonStatus } from '../../actions/button/button'
import { Avatar } from '../../data-display/avatar/avatar'
import { Switch } from '../../inputs/switch/switch'
import { BottomSheet } from '../bottom-sheet/bottom-sheet'
import styles from './share-panel.module.css'

export type SharePerson = { id: string; name: string; /** Image URL. Initials are shown when omitted. */ avatar?: string }
export type ShareAccess = { value: string; label: string; description: string; icon: ReactNode }
export type ShareChannel = { id: string; label: string; icon: ReactNode; /** Shown once onChannel resolves. Keep it about as long as the label. */ doneLabel: string }
export type ShareSubmission = { people: SharePerson[]; access: string }
export type SharePanelProps = {
  /** Name of the thing being shared. It sits under the panel heading. */
  title?: string
  /** The address shown in the link row and written to the clipboard by Copy. */
  link?: string
  /** Alias of link. */
  url?: string
  /** People to send to. Plain names are accepted too. */
  people?: (SharePerson | string)[]
  /** Who may open the link. Listed in an inline listbox under the access row. */
  access?: ShareAccess[]
  /** Places to post to. Each button shows its own pending, done and failed state. */
  channels?: ShareChannel[]
  /** Starting access value. Defaults to the first entry in access. */
  defaultAccess?: string
  /** Receives the picked people and the access level. A returned promise holds the sending state, a rejection keeps the panel open with an error line. */
  onSend?: (submission: ShareSubmission) => void | Promise<unknown>
  /** Called with the channel id. A promise holds that button's pending state, a rejection shows Failed on it. */
  onChannel?: (channel: string) => void | Promise<unknown>
  /** Called after the link is copied, with the access level it was copied under. */
  onCopy?: (access: string) => void
  /** Text of the button that opens the panel. */
  label?: string
  /** Which edge of the button stays put while the panel grows. */
  align?: 'start' | 'end' | 'center'
  /** At 520px wide and below the panel opens as a draggable bottom sheet. */
  sheetOnPhones?: boolean
  /** Class on the root. */
  className?: string
}

const defaultPeople: SharePerson[] = ['Priya Raman', 'Marcus Webb', 'Elena Sato', 'Jonas Berg', 'Amara Okafor'].map((name) => ({ id: name.split(' ')[0].toLowerCase(), name }))
const defaultAccess: ShareAccess[] = [
  { value: 'invited', label: 'Invited people', description: 'Only people you add can open it', icon: <Lock size={iconSize.md} aria-hidden="true" /> },
  { value: 'team', label: 'Anyone at Northwind', description: 'Everyone in the workspace can view', icon: <Users size={iconSize.md} aria-hidden="true" /> },
  { value: 'public', label: 'Anyone with the link', description: 'No sign-in needed to view', icon: <Globe size={iconSize.md} aria-hidden="true" /> },
]
const defaultChannels: ShareChannel[] = [
  { id: 'email', label: 'Email', doneLabel: 'Drafted', icon: <Mail size={iconSize.md} aria-hidden="true" /> },
  { id: 'chat', label: 'Team chat', doneLabel: 'Posted', icon: <MessageSquare size={iconSize.md} aria-hidden="true" /> },
  { id: 'embed', label: 'Embed', doneLabel: 'Copied', icon: <Code2 size={iconSize.md} aria-hidden="true" /> },
]

/** The surface border is drawn inside its box, so the box is this much larger than the face it holds. */
const EDGE = 2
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
const listNames = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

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
  const hidden = reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }
  return (
    <motion.div ref={ref} className={cx(styles.face, className)} initial={hidden} animate={{ opacity: 1, scale: 1 }} exit={{ ...hidden, transition: transitions.exit }}
      // The content arrives as the surface starts to grow. Waiting longer than a beat leaves an empty box on screen.
      transition={{ ...transitions.enter, delay: reduced ? 0 : delay.follow }}>
      {children}
    </motion.div>
  )
}

/** A Share button that grows into a panel: people to send to, channels, who can open the link and the link itself. Sending folds it into a short confirmation. */
export function SharePanel({ title = 'Q3 roadmap', link, url, people: peopleProp, access = defaultAccess, channels = defaultChannels, defaultAccess: startAccess, onSend, onChannel, onCopy, label = 'Share', align = 'end', sheetOnPhones = true, className }: SharePanelProps) {
  const href = link ?? url ?? 'https://app.northwind.example/d/q3-roadmap'
  const people: SharePerson[] = peopleProp ? peopleProp.map((p) => (typeof p === 'string' ? { id: p.toLowerCase().replace(/\s+/g, '-'), name: p } : p)) : defaultPeople
  const reduced = useReducedMotion()
  const phone = usePhone()
  const asSheet = sheetOnPhones && phone
  const uid = useId()
  const later = useTimeout()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const firstPerson = useRef<HTMLButtonElement>(null)
  const doneBtn = useRef<HTMLButtonElement>(null)
  const accessBtn = useRef<HTMLButtonElement>(null)
  const alive = useRef(true)
  const refocus = useRef(false)
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState<string[] | null>(null)
  const [accessValue, setAccessValue] = useState(startAccess ?? access[0]?.value ?? '')
  const [listOpen, setListOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [copy, setCopy] = useState<ButtonStatus>('idle')
  const [state, setState] = useState<Record<string, ButtonStatus>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [shakes, setShakes] = useState(0)
  const [closed, setClosed] = useState({ w: 96, h: 36 })
  // One size per face: a face revived mid-exit does not report again, so its last size has to survive a close.
  const [sizes, setSizes] = useState<{ panel?: typeof closed; sent?: typeof closed }>({})
  /** Where the trigger sat when the panel opened, so a tall panel can slide up to stay on screen. */
  const [spot, setSpot] = useState({ top: 0, height: 800 })
  const current = access.find((a) => a.value === accessValue) ?? access[0]
  const chosen = picked.map((id) => people.find((p) => p.id === id)).filter((p): p is SharePerson => !!p)
  const morphing = open && !asSheet

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const sizeClosed = useCallback((w: number, h: number) => setClosed((c) => (c.w === w && c.h === h ? c : { w, h })), [])
  const measure = useCallback((face: 'panel' | 'sent', w: number, h: number) => setSizes((s) => (s[face]?.w === w && s[face]?.h === h ? s : { ...s, [face]: { w, h } })), [])
  const sizePanel = useCallback((w: number, h: number) => measure('panel', w, h), [measure])
  const sizeSent = useCallback((w: number, h: number) => measure('sent', w, h), [measure])
  const size = (sent ? sizes.sent : sizes.panel) ?? closed

  const reset = () => { setOpen(false); setSent(null); setListOpen(false); setBusy(false); setError('') }
  const close = () => { refocus.current = true; reset() }
  const show = () => {
    const box = trigger.current?.getBoundingClientRect()
    if (box) setSpot({ top: box.top, height: window.innerHeight })
    setSent(null); setNote(''); setOpen(true)
  }
  useEffect(() => {
    if (!open && refocus.current) { refocus.current = false; trigger.current?.focus() }
    if (open && !asSheet) (sent ? doneBtn : firstPerson).current?.focus({ preventScroll: true })
  }, [open, sent, asSheet])
  const listWasOpen = useRef(false)
  useEffect(() => {
    if (listOpen) document.getElementById(`${uid}-list`)?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
    else if (listWasOpen.current) accessBtn.current?.focus({ preventScroll: true })
    listWasOpen.current = listOpen
  }, [listOpen, uid])
  // In the phone sheet, Escape belongs to the open access list first. The sheet listens on the document, so this has to hear it earlier.
  useEffect(() => {
    if (!listOpen || !asSheet) return
    const first = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setListOpen(false)
    }
    window.addEventListener('keydown', first, true)
    return () => window.removeEventListener('keydown', first, true)
  }, [listOpen, asSheet])
  useEffect(() => {
    if (!morphing) return
    const away = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) { refocus.current = false; setOpen(false); setSent(null); setListOpen(false) } }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [morphing])

  const copyLink = async () => {
    try { await navigator.clipboard?.writeText(href) } catch { /* the link stays visible so it can be copied by hand */ }
    onCopy?.(accessValue)
    setCopy('success'); setNote('Link copied')
    later(() => setCopy('idle'), 1800)
  }
  const chooseAccess = (value: string) => { setAccessValue(value); setListOpen(false); setNote(`Access is now ${access.find((a) => a.value === value)?.label ?? value}`) }
  const toggle = (p: SharePerson) => {
    setPicked((ids) => (ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id]))
    setError('')
    setNote(picked.includes(p.id) ? `Removed ${p.name}` : `Added ${p.name}`)
  }
  const runChannel = async (c: ShareChannel) => {
    if (state[c.id] === 'loading') return
    setState((s) => ({ ...s, [c.id]: 'loading' }))
    try {
      await onChannel?.(c.id)
      if (!alive.current) return
      setState((s) => ({ ...s, [c.id]: 'success' })); setNote(`${c.label}: ${c.doneLabel}`)
    } catch {
      if (alive.current) { setState((s) => ({ ...s, [c.id]: 'error' })); setNote(`${c.label}: failed`) }
    }
  }
  const send = async () => {
    if (busy) return
    // The row of people shakes and the reason is written under the button, so it is not left to motion or a screen reader alone.
    if (!chosen.length) { setShakes((n) => n + 1); setError('Choose at least one person first.'); return }
    setBusy(true); setError('')
    try {
      await onSend?.({ people: chosen, access: accessValue })
      if (!alive.current) return
      const names = chosen.map((p) => p.name)
      setNote(`Sent to ${listNames(names)}`)
      setBusy(false); setPicked([]); setListOpen(false); setSent(names)
    } catch {
      if (alive.current) { setBusy(false); setError('Nothing was sent. Check the connection and try again.') }
    }
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    if (listOpen) { e.preventDefault(); setListOpen(false) }
    else if (!asSheet && open) close()
  }
  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const options = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'))
    const at = options.indexOf(document.activeElement as HTMLElement)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    options[next]?.focus()
  }

  const count = chosen.length
  const sendLabel = count === 0 ? 'Send' : count === 1 ? `Send to ${chosen[0].name.split(' ')[0]}` : `Send to ${count} people`
  const body = (
    <div className={styles.body} onKeyDown={onKeyDown}>
      <motion.div key={shakes} className={styles.people} role="group" aria-label="Send to" animate={shakes && !reduced ? shake.animate : undefined} transition={shake.transition}>
        {people.map((p, k) => {
          const on = picked.includes(p.id)
          return (
            <button key={p.id} ref={k === 0 ? firstPerson : undefined} type="button" className={styles.person} aria-pressed={on} aria-label={p.name} onClick={() => toggle(p)}>
              <span className={styles.avatarRing}>
                <Avatar name={p.name} src={p.avatar} size="lg" aria-hidden="true" />
                <AnimatePresence initial={false}>
                  {on && <motion.span key="tick" className={styles.badge} aria-hidden="true" {...(reduced ? fade : pop)}><Check size={iconSize.xs} strokeWidth={3} /></motion.span>}
                </AnimatePresence>
              </span>
              <span aria-hidden="true">{p.name.split(' ')[0]}</span>
            </button>
          )
        })}
      </motion.div>

      <div>
        <Button type="button" className={styles.full} loading={busy} onClick={send}>{sendLabel}</Button>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>

      {channels.length > 0 && (
        <div className={styles.channels} role="group" aria-label="Post to">
          {channels.map((c) => (
            <Button key={c.id} type="button" variant="secondary" className={styles.channel} status={state[c.id] ?? 'idle'} successLabel={c.doneLabel} errorLabel="Failed" onClick={() => runChannel(c)}>
              {c.icon}{c.label}
            </Button>
          ))}
        </div>
      )}

      <div className={styles.linkBlock}>
        <div className={styles.linkRow}>
          <span className={styles.rowIcon}><Link2 size={iconSize.md} aria-hidden="true" /></span>
          <span className={styles.url}>{href.replace(/^https?:\/\//, '')}</span>
          <Button type="button" variant="secondary" size="sm" status={copy} successLabel="Copied" onClick={copyLink}>Copy link</Button>
        </div>
        {current && (
          <>
            <button ref={accessBtn} type="button" className={styles.access} aria-haspopup="listbox" aria-expanded={listOpen} aria-controls={`${uid}-list`} onClick={() => setListOpen((v) => !v)}>
              <span className={styles.rowIcon}>{current.icon}</span>
              <span className={styles.accessText}><span className={styles.accessLabel}>{current.label}</span><span className={styles.accessHint}>{current.description}</span></span>
              <ChevronDown size={iconSize.md} aria-hidden="true" className={styles.chevron} data-open={listOpen || undefined} />
            </button>
            <AnimatePresence initial={false}>
              {listOpen && (
                <motion.div className={styles.listWrap} {...(reduced ? fade : collapse)}>
                  <div id={`${uid}-list`} role="listbox" aria-label="Who can open the link" className={styles.list} onKeyDown={onListKey}>
                    <GlideHighlight selector='[role="option"]:focus-visible' hover='[role="option"]' className={styles.glide} />
                    {access.map((a) => (
                      <button key={a.value} type="button" role="option" aria-selected={a.value === accessValue} tabIndex={a.value === accessValue ? 0 : -1} className={styles.option} onClick={() => chooseAccess(a.value)}>
                        <span className={styles.rowIcon}>{a.icon}</span>
                        <span className={styles.accessText}><span className={styles.accessLabel}>{a.label}</span></span>
                        {a.value === accessValue && <Check size={iconSize.md} aria-hidden="true" className={styles.tick} />}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
    </div>
  )

  const confirmation = sent && (
    <div className={styles.sent} onKeyDown={onKeyDown}>
      <span className={styles.sentCheck} aria-hidden="true">
        <svg viewBox="0 0 24 24" width={iconSize.lg} height={iconSize.lg}><motion.path d="M5 13l4 4L19 7" {...(reduced ? {} : draw)} /></svg>
      </span>
      <p className={styles.sentTitle}>Sent</p>
      <p className={styles.sentText}>{listNames(sent)} can open {title}.</p>
      <Button ref={doneBtn} type="button" variant="secondary" className={styles.full} onClick={close}>Done</Button>
    </div>
  )

  const lift = morphing ? Math.max(0, Math.min(spot.top - 16, spot.top + size.h + EDGE - (spot.height - 16))) : 0
  const anchor = align === 'start' ? { left: 0 } : align === 'center' ? { left: '50%', translate: '-50% 0' } : { right: 0 }
  return (
    <div ref={root} data-house="" className={cx(styles.root, className)} data-align={align} style={{ width: closed.w + EDGE, height: closed.h + EDGE, '--share-room': `${spot.height - 32}px` } as CSSProperties}>
      <motion.div className={styles.surface} data-open={morphing || undefined} style={anchor} initial={false}
        animate={{ width: (morphing ? size.w : closed.w) + EDGE, height: (morphing ? size.h : closed.h) + EDGE, y: -lift }}
        transition={reduced ? transitions.instant : spring.morph}>
        <AnimatePresence initial={false}>
          {!morphing && (
            <Face key="closed" current onSize={sizeClosed}>
              <button ref={trigger} type="button" className={styles.trigger} aria-haspopup="dialog" aria-expanded={open} onClick={show}>
                <Share2 size={iconSize.md} aria-hidden="true" /><span>{label}</span>
              </button>
            </Face>
          )}
          {morphing && !sent && (
            <Face key="panel" current onSize={sizePanel} className={styles.panelFace}>
              <div role="dialog" aria-labelledby={`${uid}-title`} aria-describedby={`${uid}-name`} onKeyDown={onKeyDown}>
                <div className={styles.head}>
                  <div className={styles.heading}>
                    <h3 id={`${uid}-title`} className={styles.title}>{label}</h3>
                    <p id={`${uid}-name`} className={styles.name}><FileText size={iconSize.sm} aria-hidden="true" /><span>{title}</span></p>
                  </div>
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close" onClick={close}><X size={iconSize.md} aria-hidden="true" /></Button>
                </div>
                {body}
              </div>
            </Face>
          )}
          {morphing && sent && (
            <Face key="sent" current onSize={sizeSent} className={styles.sentFace}>
              <div role="dialog" aria-label="Sent">{confirmation}</div>
            </Face>
          )}
        </AnimatePresence>
      </motion.div>
      {asSheet && (
        <BottomSheet open={open} onOpenChange={(next) => { if (!next) close() }} title={sent ? 'Sent' : label} description={title} detents={[0.86]}>
          <div data-house="">{sent ? confirmation : body}</div>
        </BottomSheet>
      )}
      <span className={styles.sr} role="status" aria-live="polite">{note}</span>
    </div>
  )
}

/** A sample document header with the Share button on it, and a switch that makes sending and posting fail. */
export function SharePanelDemo() {
  const [fail, setFail] = useState(false)
  const settle = (ms: number) => new Promise<void>((resolve, reject) => window.setTimeout(() => (fail ? reject(new Error('Sample failure')) : resolve()), ms))
  return (
    <div className={styles.demo} data-house="">
      <section className={styles.doc} aria-label="Q3 roadmap">
        <span className={styles.docIcon} aria-hidden="true"><FileText size={iconSize.md} /></span>
        <div className={styles.docText}>
          <h2 className={styles.docTitle}>Q3 roadmap</h2>
          <p className={styles.docMeta}>Edited by Priya</p>
        </div>
        <SharePanel title="Q3 roadmap" align="end" onSend={() => settle(900)} onChannel={() => settle(900)} />
      </section>
      <Switch className={styles.switch} checked={fail} onCheckedChange={setFail} label="Simulate failure" />
    </div>
  )
}
