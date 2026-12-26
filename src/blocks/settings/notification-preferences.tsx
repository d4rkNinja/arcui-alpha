'use client'
import { AtSign, Bell, BellOff, CalendarClock, Check, ClipboardList, Hash, Inbox, Mail, Minus, MessageCircle, Newspaper, ShieldAlert, Smartphone, UserRound, Undo2, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, draw, enter, fade, pop, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import {
  categories as defaultCategories, channels as defaultChannels, defaultOverrides, defaultRecipient, defaultRouting, projects as defaultProjects,
  type Channel, type ChannelId, type EventCategory, type NotificationEvent, type NotificationPreferencesState, type Overrides, type Project, type Recipient, type Routing,
} from './notification-preferences-data'
import s from './notification-preferences.module.css'

export type { Channel, ChannelId, EventCategory, NotificationEvent, NotificationPreferencesState, Overrides, Project, Recipient, Routing } from './notification-preferences-data'

export type NotificationPreferencesProps = {
  /** Block heading. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Event groups in display order, each event with its preview copy for every channel. */
  categories?: EventCategory[]
  /** Channel columns. Ids are email, push, slack and inApp. */
  channels?: Channel[]
  /** Initial workspace default: which channels each event goes to. */
  routing?: Routing
  /** Event ids that start muted. A muted event keeps its channel choices but sends nothing. */
  muted?: string[]
  /** Projects that can override the default. */
  projects?: Project[]
  /** Initial per-project cells, keyed by project then event. Only cells that differ from the default count. */
  overrides?: Overrides
  /** Who the preview is addressed to. */
  recipient?: Recipient
  /** Event shown in the preview on first render. Defaults to the first event. */
  defaultEvent?: string
  /** Called once changes settle, with the full state. Return a promise to report saving, saved and failure. */
  onChange?: (state: NotificationPreferencesState) => void | Promise<void>
  /** Class on the root section. */
  className?: string
}

const eventIcons: Record<NotificationEvent['icon'], LucideIcon> = { mention: AtSign, reply: MessageCircle, direct: Mail, assign: UserRound, due: CalendarClock, status: ClipboardList, security: ShieldAlert, digest: Newspaper }
const channelIcons: Record<ChannelId, LucideIcon> = { email: Mail, push: Smartphone, slack: Hash, inApp: Inbox }
const cellKey = (event: string, channel: ChannelId) => `${event}:${channel}`
type Status = 'saving' | 'saved' | 'error'
const statusText: Record<Status, string> = { saving: 'Saving', saved: 'Saved', error: "Couldn't save" }

/** Generic app mark for push, Slack and in-app previews. */
function AppMark() {
  return (
    <svg viewBox="0 0 24 24" className={s.appMark} aria-hidden="true">
      <path d="M4 12 12 5l8 7M4 19l8-7 8 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Check, mixed or empty mark used by the column headers. */
function HeadMark({ state }: { state: boolean | 'mixed' }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.box} data-state={String(state)} aria-hidden="true">
      <AnimatePresence initial={false}>
        {state !== false && (
          <motion.span key="fill" className={s.fill} initial={reduced ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
            {state === 'mixed' ? <Minus size={14} strokeWidth={3} /> : <Check size={14} strokeWidth={3} />}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

/** A notification routing matrix: events by channel, a live preview, autosave with undo, and project overrides. Sample content is fictional. */
export function NotificationPreferences({ title = 'Notifications', description = 'Choose how to receive each update.', categories = defaultCategories, channels = defaultChannels, routing = defaultRouting, muted = ['status'], projects = defaultProjects, overrides = defaultOverrides, recipient = defaultRecipient, defaultEvent, onChange, className }: NotificationPreferencesProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const events = categories.flatMap((c) => c.events)
  const [data, setData] = useState<NotificationPreferencesState>({ routing, muted, overrides })
  const [selected, setSelected] = useState(defaultEvent ?? events[0]?.id ?? '')
  const [status, setStatus] = useState<Status>('saved')
  const [ticks, setTicks] = useState<string[]>([])
  const [ripple, setRipple] = useState<Record<string, number>>({})
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [drawer, setDrawer] = useState(false)
  const [project, setProject] = useState(projects[0]?.id ?? '')
  const [pos, setPos] = useState({ r: 1, c: 0 })
  const history = useRef<NotificationPreferencesState[]>([])
  const dirty = useRef<Set<string>>(new Set())
  const latest = useRef(data)
  const serial = useRef(0)
  const debounce = useTimeout()
  const simulate = useTimeout()
  const clearTicks = useTimeout()
  const clearToast = useTimeout()
  const clearRipple = useTimeout()
  useEffect(() => { latest.current = data })

  const byId = new Map(events.map((e) => [e.id, e]))
  const channelLabel = (id: ChannelId) => channels.find((c) => c.id === id)?.label ?? id

  const finish = (ok: boolean) => {
    if (!ok) { setStatus('error'); setAnnounce("Couldn't save notification settings"); return }
    setStatus('saved')
    setTicks([...dirty.current])
    dirty.current = new Set()
    clearTicks(() => setTicks([]), 1800)
    setAnnounce('Notification settings saved')
  }
  const save = () => {
    setStatus('saving')
    if (!onChange) { simulate(() => finish(true), 600); return }
    Promise.resolve()
      .then(() => onChange(latest.current))
      .then(() => finish(true), () => finish(false))
  }
  const schedule = () => { setStatus('saving'); debounce(save, 380) }

  const commit = (next: NotificationPreferencesState, text: string, keys: string[], order?: Record<string, number>) => {
    history.current = [...history.current, latest.current].slice(-30)
    latest.current = next
    setData(next)
    keys.forEach((k) => dirty.current.add(k))
    serial.current += 1
    setToast({ id: serial.current, text })
    clearToast(() => setToast(null), 6000)
    setAnnounce(text)
    if (order) { setRipple(order); clearRipple(() => setRipple({}), 1200) }
    schedule()
  }
  const undo = () => {
    const prev = history.current.pop()
    if (!prev) return
    latest.current = prev
    setData(prev)
    setToast(null)
    setAnnounce('Last change undone')
    schedule()
  }
  const undoKey = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo() }
  }

  const on = (event: string, channel: ChannelId) => !!data.routing[event]?.[channel]
  const lockedOf = (event: NotificationEvent, channel: ChannelId) => event.locked?.[channel]
  const setCell = (event: NotificationEvent, channel: ChannelId) => {
    if (lockedOf(event, channel)) return
    const value = !on(event.id, channel)
    commit({ ...data, routing: { ...data.routing, [event.id]: { ...data.routing[event.id], [channel]: value } } }, `${event.label} by ${channelLabel(channel)} turned ${value ? 'on' : 'off'}`, [cellKey(event.id, channel)])
  }
  const columnState = (channel: ChannelId): boolean | 'mixed' => {
    const count = events.filter((e) => on(e.id, channel) || lockedOf(e, channel)).length
    return count === events.length ? true : count === 0 ? false : 'mixed'
  }
  const setColumn = (channel: ChannelId) => {
    const value = columnState(channel) !== true
    const order: Record<string, number> = {}
    const next: Routing = { ...data.routing }
    const keys: string[] = []
    events.forEach((e) => {
      if (lockedOf(e, channel) || on(e.id, channel) === value) return
      next[e.id] = { ...next[e.id], [channel]: value }
      order[cellKey(e.id, channel)] = keys.length
      keys.push(cellKey(e.id, channel))
    })
    if (!keys.length) return
    commit({ ...data, routing: next }, `${channelLabel(channel)} turned ${value ? 'on' : 'off'} for ${keys.length} events`, keys, order)
  }
  const toggleMute = (event: NotificationEvent) => {
    if (event.unmutable) return
    const isMuted = data.muted.includes(event.id)
    commit({ ...data, muted: isMuted ? data.muted.filter((m) => m !== event.id) : [...data.muted, event.id] }, `${event.label} ${isMuted ? 'unmuted' : 'muted'}`, [])
  }

  // Overrides: only cells that differ from the default count.
  const overrideCount = Object.values(data.overrides).reduce((total, byEvent) => total + Object.entries(byEvent).reduce((n, [event, cells]) => n + Object.entries(cells).filter(([channel, v]) => v !== undefined && v !== on(event, channel as ChannelId)).length, 0), 0)
  const effective = (proj: string, event: string, channel: ChannelId) => data.overrides[proj]?.[event]?.[channel] ?? on(event, channel)
  const setOverride = (proj: string, event: NotificationEvent, channel: ChannelId, value: boolean | undefined) => {
    const cells = { ...data.overrides[proj]?.[event.id] }
    if (value === undefined || value === on(event.id, channel)) delete cells[channel]
    else cells[channel] = value
    const forProject = { ...data.overrides[proj], [event.id]: cells }
    commit({ ...data, overrides: { ...data.overrides, [proj]: forProject } }, value === undefined ? `${event.label} by ${channelLabel(channel)} reset to default` : `${event.label} by ${channelLabel(channel)} ${value ? 'on' : 'off'} for this project`, [])
  }
  const resetProject = (proj: string) => commit({ ...data, overrides: { ...data.overrides, [proj]: {} } }, 'Project overrides reset', [])

  // Spreadsheet-style movement between event names, cells, mute buttons and column headers.
  const nav = (e: KeyboardEvent<HTMLTableElement>) => {
    const target = e.target as HTMLElement
    if (target.dataset.r === undefined) return
    const r = Number(target.dataset.r), c = Number(target.dataset.c)
    const find = (rr: number, cc: number) => e.currentTarget.querySelector<HTMLElement>(`[data-r="${rr}"][data-c="${cc}"]`)
    const rowEls = (rr: number) => [...e.currentTarget.querySelectorAll<HTMLElement>(`[data-r="${rr}"]`)]
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-r]')]
    let next: HTMLElement | null | undefined
    if (e.key === 'ArrowRight') next = find(r, c + 1)
    else if (e.key === 'ArrowLeft') next = find(r, c - 1)
    else if (e.key === 'ArrowDown') next = find(r + 1, c) ?? find(r + 1, c - 1)
    else if (e.key === 'ArrowUp') next = find(r - 1, c) ?? find(r - 1, c + 1)
    else if (e.key === 'Home') next = e.ctrlKey || e.metaKey ? all[0] : rowEls(r)[0]
    else if (e.key === 'End') next = e.ctrlKey || e.metaKey ? all[all.length - 1] : rowEls(r)[rowEls(r).length - 1]
    else return
    e.preventDefault()
    if (next) { setPos({ r: Number(next.dataset.r), c: Number(next.dataset.c) }); next.focus() }
  }
  const tab = (r: number, c: number) => (pos.r === r && pos.c === c ? 0 : -1)

  const current = byId.get(selected) ?? events[0]
  const isMuted = !!current && data.muted.includes(current.id)
  const active = current ? channels.filter((c) => on(current.id, c.id)) : []
  const sent = isMuted ? 0 : active.length
  let rowIndex = 0

  const previewCard = (ch: ChannelId) => {
    if (!current) return null
    const p = current.preview
    const actor = current.actor
    const mark = actor ? <img className={s.actor} src={v2Avatar(actor)} alt="" /> : <AppMark />
    if (ch === 'email') return <div className={s.mail}><div className={s.mailTop}><span className={s.mailFrom}>{recipient.workspace}</span><span className={s.time}>09:41</span></div><p className={s.mailSubject}>{p.email.subject}</p><p className={s.mailBody}>{p.email.preheader}</p></div>
    if (ch === 'push') return <div className={s.push}><span className={s.pushMark}><AppMark /></span><div className={s.pushText}><div className={s.mailTop}><span className={s.pushApp}>{recipient.workspace}</span><span className={s.time}>now</span></div><p className={s.mailSubject}>{p.push.title}</p><p className={s.mailBody}>{p.push.body}</p></div></div>
    if (ch === 'slack') return <div className={s.push}><span className={s.pushMark}><AppMark /></span><div className={s.pushText}><div className={s.mailTop}><span className={s.mailFrom}>{recipient.workspace} <span className={s.appTag}>App</span></span><span className={s.time}>09:41</span></div><p className={s.mailSubject}>{p.slack.lead}</p><p className={s.mailBody}>{p.slack.detail}</p></div></div>
    return <div className={s.push}><span className={s.pushMark}>{mark}</span><div className={s.pushText}><div className={s.mailTop}><span className={s.mailFrom}>{p.inApp.text}</span><span className={s.time}>now</span></div><p className={s.mailBody}>{p.inApp.context}</p></div></div>
  }
  const channelNote = (ch: ChannelId) => ch === 'email' ? recipient.email : ch === 'push' ? 'iPhone and Mac' : ch === 'slack' ? `Direct message from ${recipient.workspace}` : 'Notification center'

  const projectName = projects.find((p) => p.id === project)?.name ?? ''

  return (
    <section className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`} onKeyDown={undoKey}>
      <header className={s.top}>
        <div className={s.titles}>
          <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
          {description && <p className={s.description}>{description}</p>}
        </div>
        <div className={s.topActions}>
          <span className={s.status} data-status={status}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={status} className={s.statusText} {...(reduced ? fade : enter)}>
                {status === 'saved' && <Check size={13} aria-hidden="true" />}{statusText[status]}
                {status === 'error' && <button type="button" className={s.retry} onClick={save}>Retry</button>}
              </motion.span>
            </AnimatePresence>
            <span className={s.statusSizer} aria-hidden="true">Couldn&apos;t save Retry</span>
          </span>
          <button type="button" className={s.overrides} aria-haspopup="dialog" onClick={() => setDrawer(true)}>
            Project overrides <span className={s.count}>{overrideCount}</span>
          </button>
        </div>
      </header>

      <div className={s.layout}>
        <div className={s.matrixWrap}>
          <div className={s.scroll}>
            <table className={s.table} role="grid" aria-label="Notification routing" onKeyDown={nav}>
              <thead>
                <tr role="row">
                  <th scope="col" className={s.eventHead}>Event</th>
                  {channels.map((c, i) => {
                    const Icon = channelIcons[c.id]
                    return (
                      <th key={c.id} scope="col" role="columnheader" className={s.channelHead}>
                        <span className={s.headInner}>
                          <Icon size={16} aria-hidden="true" />
                          <span className={s.headBox} data-r={0} data-c={i + 1} tabIndex={tab(0, i + 1)} role="checkbox" aria-checked={columnState(c.id)} aria-label={`${c.label} for all events`} onClick={() => setColumn(c.id)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setColumn(c.id) } }} onFocus={() => setPos({ r: 0, c: i + 1 })}>
                            <HeadMark state={columnState(c.id)} />
                            <span className={s.headLabel}>{c.short}</span>
                          </span>
                        </span>
                      </th>
                    )
                  })}
                  <th scope="col" className={s.muteHead}><span className={s.srOnly}>Mute</span></th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <FragmentRows key={cat.id} label={cat.label} span={channels.length + 2}>
                    {cat.events.map((ev) => {
                      rowIndex += 1
                      const r = rowIndex
                      const Icon = eventIcons[ev.icon]
                      const isM = data.muted.includes(ev.id)
                      return (
                        <tr key={ev.id} role="row" className={s.eventRow} data-selected={selected === ev.id || undefined} data-muted={isM || undefined}>
                          <th scope="row" className={s.eventCell}>
                            {selected === ev.id && <motion.span layoutId={`${uid}-bar`} className={s.rail} transition={reduced ? { duration: 0 } : transitions.morph} aria-hidden="true" />}
                            <button type="button" className={s.eventButton} data-r={r} data-c={0} tabIndex={tab(r, 0)} aria-pressed={selected === ev.id} onClick={() => setSelected(ev.id)} onFocus={() => setPos({ r, c: 0 })}>
                              <Icon size={16} aria-hidden="true" />
                              <span className={s.eventName}>{ev.label}</span>
                              {isM && <span className={s.mutedTag}>Muted</span>}
                            </button>
                          </th>
                          {channels.map((c, i) => {
                            const lock = lockedOf(ev, c.id)
                            const key = cellKey(ev.id, c.id)
                            return (
                              <td key={c.id} role="gridcell" className={s.cell} data-dim={isM || undefined}>
                                <span className={s.boxWrap}>
                                  <span className={s.cellBox} data-r={r} data-c={i + 1} tabIndex={tab(r, i + 1)} role="checkbox" aria-checked={on(ev.id, c.id)} aria-disabled={!!lock || undefined} aria-label={`${ev.label} by ${c.label}${lock ? `. Always on: ${lock}` : ''}`} title={lock} onClick={() => setCell(ev, c.id)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setCell(ev, c.id) } }} onFocus={() => setPos({ r, c: i + 1 })}>
                                    <CellVisual checked={on(ev.id, c.id)} locked={!!lock} ripple={ripple[key]} />
                                  </span>
                                  <AnimatePresence>{ticks.includes(key) && <motion.span className={s.saved} aria-hidden="true" {...(reduced ? fade : pop)}><Check size={12} strokeWidth={3} /></motion.span>}</AnimatePresence>
                                </span>
                              </td>
                            )
                          })}
                          <td role="gridcell" className={s.muteCell}>
                            <button type="button" className={s.bell} data-r={r} data-c={channels.length + 1} tabIndex={tab(r, channels.length + 1)} aria-pressed={isM} aria-disabled={!!ev.unmutable || undefined} aria-label={ev.unmutable ?? `Mute ${ev.label}`} title={ev.unmutable} onClick={() => toggleMute(ev)} onFocus={() => setPos({ r, c: channels.length + 1 })}>
                              {isM ? <BellOff size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </FragmentRows>
                ))}
              </tbody>
            </table>
          </div>
          <AnimatePresence>
            {toast && (
              <motion.div key={toast.id} className={s.toast} role="status" {...(reduced ? fade : enter)}>
                <span className={s.toastText}>{toast.text}</span>
                <button type="button" className={s.undo} onClick={undo}><Undo2 size={14} aria-hidden="true" />Undo</button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <aside className={s.preview} aria-label="Preview">
          <h3 className={s.previewTitle}>Preview</h3>
          {current && (
            <motion.div key={current.id} className={s.previewBody} {...(reduced ? fade : enter)}>
              <p className={s.previewSub}>{current.label} · {isMuted ? 'Muted, nothing is sent' : `Sent to ${sent} of ${channels.length} channels`}</p>
              <div className={s.stack}>
                <AnimatePresence initial={false}>
                  {!isMuted && channels.filter((c) => on(current.id, c.id)).map((c) => {
                    const Icon = channelIcons[c.id]
                    return (
                      <motion.div key={c.id} className={s.channelBlock} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
                        <div className={s.channelRow}>
                          <div className={s.channelTop}><span className={s.channelName}><Icon size={14} aria-hidden="true" />{c.label}</span><span className={s.channelNote}>{channelNote(c.id)}</span></div>
                          {previewCard(c.id)}
                        </div>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
                {!isMuted && active.length === 0 && <p className={s.previewEmpty}>No channel is on for this event, so nothing is sent.</p>}
              </div>
            </motion.div>
          )}
        </aside>
      </div>

      <Dialog open={drawer} onOpenChange={setDrawer}>
        <DialogContent title="Project overrides" description="Choose a project, then change where its events go. Cells that differ from the default are marked." className={s.drawer}>
          <div onKeyDown={undoKey} className={s.drawerBody}>
            <div className={s.projects} role="radiogroup" aria-label="Project">
              {projects.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={project === p.id} className={s.projectButton} onClick={() => setProject(p.id)}>{p.name}</button>
              ))}
            </div>
            <div className={s.overrideList} role="group" aria-label={`${projectName} routing`}>
              {events.map((ev) => (
                <div key={ev.id} className={s.overrideRow}>
                  <span className={s.overrideName}>{ev.label}</span>
                  <span className={s.overrideCells}>
                    {channels.map((c) => {
                      const overridden = data.overrides[project]?.[ev.id]?.[c.id] !== undefined && data.overrides[project]?.[ev.id]?.[c.id] !== on(ev.id, c.id)
                      const lock = lockedOf(ev, c.id)
                      return (
                        <span key={c.id} className={s.overrideCell} data-overridden={overridden || undefined}>
                          <button type="button" role="checkbox" aria-checked={effective(project, ev.id, c.id)} aria-disabled={!!lock || undefined} aria-label={`${ev.label} by ${c.label} in ${projectName}${overridden ? ', differs from default' : ''}`} className={s.miniBox} data-on={effective(project, ev.id, c.id) || undefined} onClick={() => { if (!lock) setOverride(project, ev, c.id, !effective(project, ev.id, c.id)) }}>
                            {effective(project, ev.id, c.id) && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                          </button>
                          {overridden && <button type="button" className={s.reset} aria-label={`Reset ${ev.label} by ${c.label} to default`} onClick={() => setOverride(project, ev, c.id, undefined)}><Undo2 size={12} aria-hidden="true" /></button>}
                        </span>
                      )
                    })}
                  </span>
                </div>
              ))}
            </div>
            <div className={s.drawerFoot}>
              <span className={s.channelNote}>{channels.map((c) => c.label).join(', ')}</span>
              <button type="button" className={s.outline} onClick={() => resetProject(project)} disabled={!Object.keys(data.overrides[project] ?? {}).length}>Reset project</button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <p className={s.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

function CellVisual({ checked, locked, ripple }: { checked: boolean; locked: boolean; ripple?: number }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.box} data-state={String(checked)} data-locked={locked || undefined} data-ripple={ripple !== undefined || undefined} style={ripple !== undefined ? ({ '--i': ripple } as CSSProperties) : undefined}>
      <AnimatePresence initial={false}>
        {checked && (
          <motion.span key="fill" className={s.fill} initial={reduced ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
            <svg viewBox="0 0 24 24" className={s.tick} aria-hidden="true"><motion.path d="M6 12.500l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" {...(reduced ? {} : draw)} /></svg>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

function FragmentRows({ label, span, children }: { label: string; span: number; children: ReactNode }) {
  return (
    <>
      <tr role="row" className={s.categoryRow}><th scope="colgroup" colSpan={span} className={s.category}>{label}</th></tr>
      {children}
    </>
  )
}
