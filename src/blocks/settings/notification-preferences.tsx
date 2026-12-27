'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AtSign, Bell, BellOff, CalendarClock, Check, ChevronDown, ClipboardList, Inbox, Mail, MessageCircle, Minus, Newspaper, Radio, ShieldAlert, SlidersHorizontal, Smartphone, Undo2, UserRound, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { collapse, draw, enter, fade, pop, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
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
  /** Event groups in display order, each event with its sample message for every channel. */
  categories?: EventCategory[]
  /** Channels. Ids are email, push, slack and inApp. */
  channels?: Channel[]
  /** Starting routing for the whole team: which channels each event uses. */
  routing?: Routing
  /** Event ids that start silenced. A silenced event keeps its channel choices but sends nothing. */
  muted?: string[]
  /** Units that can differ from the team routing. */
  projects?: Project[]
  /** Starting per-unit cells, keyed by unit then event. Only cells that differ from the team routing count. */
  overrides?: Overrides
  /** Who the sample messages are addressed to. */
  recipient?: Recipient
  /** Event that starts open. Defaults to the vehicle assignment event, or the first event. */
  defaultEvent?: string
  /** Called once changes settle, with the full state. Return a promise to report saving, saved and failure. */
  onChange?: (state: NotificationPreferencesState) => void | Promise<void>
  /** Class on the root section. */
  className?: string
}

const eventIcons: Record<NotificationEvent['icon'], LucideIcon> = { mention: AtSign, reply: MessageCircle, direct: Radio, assign: UserRound, due: CalendarClock, status: ClipboardList, security: ShieldAlert, digest: Newspaper }
const channelIcons: Record<ChannelId, LucideIcon> = { email: Mail, push: Smartphone, slack: Radio, inApp: Inbox }
const cellKey = (event: string, channel: ChannelId) => `${event}:${channel}`
type Status = 'saving' | 'saved' | 'error'
const statusText: Record<Status, string> = { saving: 'Saving', saved: 'All changes stored', error: "Couldn't save" }

/** Small ridge mark used where an alert has no person behind it. */
function RidgeMark() {
  return (
    <svg viewBox="0 0 24 24" className={s.appMark} aria-hidden="true">
      <path d="M2 19 9 7l4 7 3-4 6 9z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Check, mixed or empty mark used by the channel master toggles. */
function HeadMark({ state }: { state: boolean | 'mixed' }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.headBoxMark} data-state={String(state)} aria-hidden="true">
      <AnimatePresence initial={false}>
        {state !== false && (
          <motion.span key="fill" className={s.fill} initial={reduced ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
            {state === 'mixed' ? <Minus size={iconSize.xs} strokeWidth={3} /> : <Check size={iconSize.xs} strokeWidth={3} />}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

/** A callout alert routing block. Alerts are a list of expandable cards. Opening one shows a switch and a sample message for every channel, plus a silence control. A channel bar above the list switches a channel for every alert at once. A footer holds the saved state, undo and per unit overrides. Sample content is fictional. */
export function NotificationPreferences({ title = 'Callout alerts', description = 'Choose how each kind of alert reaches you.', categories = defaultCategories, channels = defaultChannels, routing = defaultRouting, muted = ['summary'], projects = defaultProjects, overrides = defaultOverrides, recipient = defaultRecipient, defaultEvent, onChange, className }: NotificationPreferencesProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const events = categories.flatMap((c) => c.events)
  const [data, setData] = useState<NotificationPreferencesState>({ routing, muted, overrides })
  const [openId, setOpenId] = useState(defaultEvent ?? events.find((e) => e.id === 'vehicle')?.id ?? events[0]?.id ?? '')
  const [status, setStatus] = useState<Status>('saved')
  const [ticks, setTicks] = useState<string[]>([])
  const [ripple, setRipple] = useState<Record<string, number>>({})
  const [strip, setStrip] = useState<{ id: number; text: string } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [panel, setPanel] = useState(false)
  const [project, setProject] = useState(projects[0]?.id ?? '')
  const history = useRef<NotificationPreferencesState[]>([])
  const dirty = useRef<Set<string>>(new Set())
  const latest = useRef(data)
  const serial = useRef(0)
  const debounce = useTimeout()
  const simulate = useTimeout()
  const clearTicks = useTimeout()
  const clearStrip = useTimeout()
  const clearRipple = useTimeout()
  useEffect(() => { latest.current = data })

  const channelLabel = (id: ChannelId) => channels.find((c) => c.id === id)?.label ?? id

  const finish = (ok: boolean) => {
    if (!ok) { setStatus('error'); setAnnounce("Couldn't save alert settings"); return }
    setStatus('saved')
    setTicks([...dirty.current])
    dirty.current = new Set()
    clearTicks(() => setTicks([]), 1800)
    setAnnounce('Alert settings saved')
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
    setStrip({ id: serial.current, text })
    clearStrip(() => setStrip(null), 6000)
    setAnnounce(text)
    if (order) { setRipple(order); clearRipple(() => setRipple({}), 1200) }
    schedule()
  }
  const undo = () => {
    const prev = history.current.pop()
    if (!prev) return
    latest.current = prev
    setData(prev)
    setStrip(null)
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
  const columnCount = (channel: ChannelId) => events.filter((e) => on(e.id, channel) || lockedOf(e, channel)).length
  const columnState = (channel: ChannelId): boolean | 'mixed' => {
    const count = columnCount(channel)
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
    commit({ ...data, muted: isMuted ? data.muted.filter((m) => m !== event.id) : [...data.muted, event.id] }, `${event.label} ${isMuted ? 'switched back on' : 'silenced'}`, [])
  }

  // Overrides: only cells that differ from the team routing count.
  const overrideCount = Object.values(data.overrides).reduce((total, byEvent) => total + Object.entries(byEvent).reduce((n, [event, cells]) => n + Object.entries(cells).filter(([channel, v]) => v !== undefined && v !== on(event, channel as ChannelId)).length, 0), 0)
  const effective = (proj: string, event: string, channel: ChannelId) => data.overrides[proj]?.[event]?.[channel] ?? on(event, channel)
  const setOverride = (proj: string, event: NotificationEvent, channel: ChannelId, value: boolean | undefined) => {
    const cells = { ...data.overrides[proj]?.[event.id] }
    if (value === undefined || value === on(event.id, channel)) delete cells[channel]
    else cells[channel] = value
    const forProject = { ...data.overrides[proj], [event.id]: cells }
    commit({ ...data, overrides: { ...data.overrides, [proj]: forProject } }, value === undefined ? `${event.label} by ${channelLabel(channel)} reset to the team setting` : `${event.label} by ${channelLabel(channel)} ${value ? 'on' : 'off'} for this unit`, [])
  }
  const resetProject = (proj: string) => commit({ ...data, overrides: { ...data.overrides, [proj]: {} } }, 'Unit overrides reset', [])

  // Arrow keys move between the card headers.
  const nav = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.dataset.head === undefined) return
    const heads = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-head]')]
    const i = heads.indexOf(target)
    const next = e.key === 'ArrowDown' ? heads[i + 1] : e.key === 'ArrowUp' ? heads[i - 1] : e.key === 'Home' ? heads[0] : e.key === 'End' ? heads[heads.length - 1] : undefined
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    next?.focus()
  }

  const sample = (ev: NotificationEvent, ch: ChannelId) => {
    const p = ev.preview
    const mark = ev.actor ? <img className={s.actor} src={v2Avatar(ev.actor)} alt="" /> : <RidgeMark />
    if (ch === 'email') return <><p className={s.sampleLead}>{p.email.subject}</p><p className={s.sampleBody}>{p.email.preheader}</p></>
    if (ch === 'push') return <><p className={s.sampleLead}>{p.push.title}</p><p className={s.sampleBody}>{p.push.body}</p></>
    if (ch === 'slack') return <><p className={s.sampleLead}>{p.slack.lead}</p><p className={s.sampleBody}>{p.slack.detail}</p></>
    return <div className={s.sampleRow}>{mark}<div><p className={s.sampleLead}>{p.inApp.text}</p><p className={s.sampleBody}>{p.inApp.context}</p></div></div>
  }
  const channelNote = (ch: ChannelId) => ch === 'email' ? recipient.email : ch === 'push' ? 'Pager app on your phone' : ch === 'slack' ? `Radio relay of ${recipient.workspace}` : 'Board at the base hut'

  const projectName = projects.find((p) => p.id === project)?.name ?? ''
  const projectLead = projects.find((p) => p.id === project)?.lead ?? ''
  const panelAnim = reduced ? fade : collapse

  const eventCard = (ev: NotificationEvent) => {
    const Icon = eventIcons[ev.icon]
    const isM = data.muted.includes(ev.id)
    const isOpen = openId === ev.id
    const live = channels.filter((c) => on(ev.id, c.id))
    const saved = ticks.some((k) => k.startsWith(`${ev.id}:`))
    return (
      <li key={ev.id} className={s.card} data-open={isOpen || undefined} data-muted={isM || undefined}>
        <h4 className={s.cardHeading}>
          <button type="button" className={s.cardHead} data-head="" aria-expanded={isOpen} aria-controls={`${uid}-${ev.id}`} onClick={() => setOpenId(isOpen ? '' : ev.id)}>
            <Icon size={iconSize.md} aria-hidden="true" className={s.cardIcon} />
            <span className={s.cardName}>{ev.label}</span>
            {isM && <span className={s.mutedTag}>Silenced</span>}
            <span className={s.pips} aria-hidden="true">
              {channels.map((c) => { const Ch = channelIcons[c.id]; return <span key={c.id} className={s.pip} data-on={on(ev.id, c.id) || undefined}><Ch size={12} /></span> })}
            </span>
            <span className={s.srOnly}>{isM ? 'Nothing is sent. ' : ''}{live.length ? `On: ${live.map((c) => c.label).join(', ')}` : 'All channels off'}</span>
            <AnimatePresence>{saved && <motion.span className={s.saved} aria-hidden="true" {...(reduced ? fade : pop)}><Check size={iconSize.xs} strokeWidth={3} /></motion.span>}</AnimatePresence>
            <motion.span className={s.chev} aria-hidden="true" animate={{ rotate: isOpen ? 180 : 0 }} transition={reduced ? transitions.instant : transitions.press}><ChevronDown size={iconSize.md} /></motion.span>
          </button>
        </h4>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div id={`${uid}-${ev.id}`} key="body" className={s.cardBody} style={{ overflow: 'hidden' }} {...panelAnim}>
              <p className={s.cardNote}>{isM ? `Silenced, nothing goes out to ${recipient.name}.` : live.length ? `Goes out on ${live.length} of ${channels.length} channels.` : 'No channel is on, so nothing is sent.'}</p>
              <ul className={s.channelList}>
                {channels.map((c) => {
                  const Ch = channelIcons[c.id]
                  const lock = lockedOf(ev, c.id)
                  const key = cellKey(ev.id, c.id)
                  const checked = on(ev.id, c.id)
                  return (
                    <li key={c.id} className={s.channelRow} data-off={!checked || isM || undefined}>
                      <div className={s.channelSide}>
                        <span className={s.boxWrap}>
                          <span className={s.cellBox} tabIndex={0} role="checkbox" aria-checked={checked} aria-disabled={!!lock || undefined} aria-label={`${ev.label} by ${c.label}${lock ? `. Always on: ${lock}` : ''}`} title={lock} onClick={() => setCell(ev, c.id)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setCell(ev, c.id) } }}>
                            <CellVisual checked={checked} locked={!!lock} ripple={ripple[key]} />
                          </span>
                        </span>
                        <span className={s.channelText}><span className={s.channelName}><Ch size={14} aria-hidden="true" />{c.label}</span><span className={s.channelNote}>{channelNote(c.id)}</span></span>
                      </div>
                      <div className={s.sampleBox}>{sample(ev, c.id)}</div>
                    </li>
                  )
                })}
              </ul>
              <div className={s.silenceRow}>
                <button type="button" className={s.silence} aria-pressed={isM} aria-disabled={!!ev.unmutable || undefined} title={ev.unmutable} onClick={() => toggleMute(ev)}>
                  {isM ? <BellOff size={iconSize.md} aria-hidden="true" /> : <Bell size={iconSize.md} aria-hidden="true" />}
                  {ev.unmutable ? 'Cannot be silenced' : isM ? 'Silenced, tap to resume' : 'Silence this alert'}
                </button>
                {ev.unmutable && <span className={s.channelNote}>{ev.unmutable}</span>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </li>
    )
  }

  return (
    <section data-house="" className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`} onKeyDown={undoKey}>
      <header className={s.top}>
        <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
        {description && <p className={s.description}>{description}</p>}
      </header>

      <div className={s.channelBar} role="group" aria-label="All alerts by channel">
        <span className={s.barLabel}>Switch a channel for every alert</span>
        <div className={s.barItems}>
          {channels.map((c) => {
            const Icon = channelIcons[c.id]
            return (
              <span key={c.id} className={s.barItem} role="checkbox" tabIndex={0} aria-checked={columnState(c.id)} aria-label={`${c.label} for all events, ${columnCount(c.id)} of ${events.length}`} onClick={() => setColumn(c.id)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setColumn(c.id) } }}>
                <HeadMark state={columnState(c.id)} />
                <Icon size={iconSize.sm} aria-hidden="true" />
                <span className={s.barName}>{c.short}</span>
                <span className={s.barCount}>{columnCount(c.id)} of {events.length}</span>
              </span>
            )
          })}
        </div>
      </div>

      <div className={s.list} onKeyDown={nav}>
        {categories.map((cat) => (
          <section key={cat.id} className={s.group} aria-label={cat.label}>
            <h3 className={s.groupTitle}>{cat.label}</h3>
            <ul className={s.cards}>{cat.events.map(eventCard)}</ul>
          </section>
        ))}
      </div>

      <AnimatePresence initial={false}>
        {strip && (
          <motion.div key={strip.id} className={s.strip} style={{ overflow: 'hidden' }} {...panelAnim}>
            <div className={s.stripInner} role="status">
              <span className={s.stripText}>{strip.text}</span>
              <button type="button" className={s.undo} onClick={undo}><Undo2 size={iconSize.sm} aria-hidden="true" />Undo</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {panel && (
          <motion.div id={`${uid}-units`} key="units" className={s.units} style={{ overflow: 'hidden' }} onKeyDown={(e) => { if (e.key === 'Escape') setPanel(false) }} {...panelAnim}>
            <div className={s.unitsGrid}>
              <div className={s.unitIndex} role="radiogroup" aria-label="Unit">
                {projects.map((p) => (
                  <button key={p.id} type="button" role="radio" aria-checked={project === p.id} className={s.unitButton} onClick={() => setProject(p.id)}>
                    <span>{p.name}</span>
                    <span className={s.unitLead}>Led by {p.lead}</span>
                  </button>
                ))}
              </div>
              <div className={s.unitMain}>
                <p className={s.unitHelp}>Change where this unit receives each alert. Switches that differ from the team setting are marked.</p>
                <div className={s.overrideList} role="group" aria-label={`${projectName} routing`}>
                  <div className={s.overrideHead} aria-hidden="true"><span>Alert</span><span className={s.overrideCells}>{channels.map((c) => <span key={c.id} className={s.overrideColumn}>{c.short}</span>)}</span></div>
                  {events.map((ev) => (
                    <div key={ev.id} className={s.overrideRow}>
                      <span className={s.overrideName}>{ev.label}</span>
                      <span className={s.overrideCells}>
                        {channels.map((c) => {
                          const overridden = data.overrides[project]?.[ev.id]?.[c.id] !== undefined && data.overrides[project]?.[ev.id]?.[c.id] !== on(ev.id, c.id)
                          const lock = lockedOf(ev, c.id)
                          const value = effective(project, ev.id, c.id)
                          return (
                            <span key={c.id} className={s.overrideCell} data-overridden={overridden || undefined}>
                              <button type="button" role="checkbox" aria-checked={value} aria-disabled={!!lock || undefined} aria-label={`${ev.label} by ${c.label} in ${projectName}${overridden ? ', differs from team setting' : ''}`} className={s.miniBox} data-on={value || undefined} onClick={() => { if (!lock) setOverride(project, ev, c.id, !value) }}>
                                {value && <Check size={iconSize.xs} strokeWidth={3} aria-hidden="true" />}
                              </button>
                              {overridden && <button type="button" className={s.reset} aria-label={`Reset ${ev.label} by ${c.label} to team setting`} onClick={() => setOverride(project, ev, c.id, undefined)}><Undo2 size={iconSize.xs} aria-hidden="true" /></button>}
                            </span>
                          )
                        })}
                      </span>
                    </div>
                  ))}
                </div>
                <div className={s.unitFoot}>
                  <span className={s.channelNote}>{projectName}, led by {projectLead}</span>
                  <button type="button" className={s.outline} onClick={() => resetProject(project)} disabled={!Object.keys(data.overrides[project] ?? {}).length}>Reset unit</button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className={s.foot}>
        <span className={s.status} data-status={status}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={status} className={s.statusText} {...(reduced ? fade : enter)}>
              {status === 'saved' && <Check size={iconSize.sm} aria-hidden="true" />}{statusText[status]}
              {status === 'error' && <button type="button" className={s.retry} onClick={save}>Retry</button>}
            </motion.span>
          </AnimatePresence>
          <span className={s.statusSizer} aria-hidden="true">Couldn&apos;t save Retry</span>
        </span>
        <button type="button" className={s.overrides} aria-expanded={panel} aria-controls={`${uid}-units`} onClick={() => setPanel(!panel)}>
          <SlidersHorizontal size={iconSize.sm} aria-hidden="true" />Unit overrides <span className={s.count}>{overrideCount}</span>
        </button>
      </footer>
      <p className={s.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

function CellVisual({ checked, locked, ripple }: { checked: boolean; locked: boolean; ripple?: number }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.track} data-state={String(checked)} data-locked={locked || undefined} data-ripple={ripple !== undefined || undefined} style={ripple !== undefined ? ({ '--i': ripple } as CSSProperties) : undefined}>
      <span className={s.thumb}>
        <AnimatePresence initial={false}>
          {checked && (
            <motion.svg key="tick" viewBox="0 0 24 24" className={s.tick} aria-hidden="true" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
              <motion.path d="M6 12.500l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" {...(reduced ? {} : draw)} />
            </motion.svg>
          )}
        </AnimatePresence>
      </span>
    </span>
  )
}
