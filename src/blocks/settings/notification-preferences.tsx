'use client'
import { AtSign, Bell, BellOff, CalendarClock, Check, ClipboardList, Hash, Inbox, LoaderCircle, Mail, MessageCircle, MessagesSquare, Newspaper, ShieldAlert, Smartphone, Undo2, UserRound, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { Badge } from '../../components/data-display/badge/badge'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Drawer, DrawerClose, DrawerContent } from '../../components/overlays/drawer/drawer'
import { collapse, defocus, fade, pop, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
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
  /** Starting routing: which channels each event uses. */
  routing?: Routing
  /** Event ids that start muted. A muted event keeps its channel choices but sends nothing. */
  muted?: string[]
  /** Projects that can differ from the default routing. */
  projects?: Project[]
  /** Starting per-project cells, keyed by project then event. Only cells that differ from the default routing count. */
  overrides?: Overrides
  /** Who the sample messages are addressed to. */
  recipient?: Recipient
  /** Event whose preview shows first. Defaults to the first event. */
  defaultEvent?: string
  /** Called once changes settle, with the full state. Return a promise to report saving, saved and failure. */
  onChange?: (state: NotificationPreferencesState) => void | Promise<void>
  /** Class on the root section. */
  className?: string
}

const eventIcons: Record<NotificationEvent['icon'], LucideIcon> = { mention: AtSign, reply: MessageCircle, direct: MessagesSquare, assign: UserRound, due: CalendarClock, status: ClipboardList, security: ShieldAlert, digest: Newspaper }
const channelIcons: Record<ChannelId, LucideIcon> = { email: Mail, push: Smartphone, slack: Hash, inApp: Inbox }
const cellKey = (event: string, channel: ChannelId) => `${event}:${channel}`
type Status = 'saving' | 'saved' | 'error'
const listNames = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** Notification routing: a matrix of events by channel with column and row controls, autosave with undo, project overrides in a drawer and a live preview of every enabled channel. Sample content is fictional. */
export function NotificationPreferences({ title = 'Notifications', description = 'Choose how to receive each update.', categories = defaultCategories, channels = defaultChannels, routing = defaultRouting, muted = ['status'], projects = defaultProjects, overrides = defaultOverrides, recipient = defaultRecipient, defaultEvent, onChange, className }: NotificationPreferencesProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const events = categories.flatMap((c) => c.events)
  const [data, setData] = useState<NotificationPreferencesState>({ routing, muted, overrides })
  const [selectedId, setSelectedId] = useState(defaultEvent ?? events[0]?.id ?? '')
  const [status, setStatus] = useState<Status>('saved')
  const [ticks, setTicks] = useState<string[]>([])
  const [ripple, setRipple] = useState<Record<string, number>>({})
  const [strip, setStrip] = useState<{ id: number; text: string } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [panel, setPanel] = useState(false)
  const overridesButton = useRef<HTMLButtonElement>(null)
  const [view, setView] = useState<ChannelId>('email')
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
  const alive = useRef(true)
  useEffect(() => { latest.current = data })
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const channelLabel = (id: ChannelId) => channels.find((c) => c.id === id)?.label ?? id

  const finish = (ok: boolean) => {
    if (!alive.current) return
    if (!ok) { setStatus('error'); setAnnounce('Could not save notification settings'); return }
    setStatus('saved')
    setTicks([...dirty.current])
    dirty.current = new Set()
    clearTicks(() => setTicks([]), 1600)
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
    setSelectedId(event.id)
    if (lockedOf(event, channel) || data.muted.includes(event.id)) return
    const value = !on(event.id, channel)
    commit({ ...data, routing: { ...data.routing, [event.id]: { ...data.routing[event.id], [channel]: value } } }, `${event.label} by ${channelLabel(channel)} turned ${value ? 'on' : 'off'}`, [cellKey(event.id, channel)])
  }
  const columnCount = (channel: ChannelId) => events.filter((e) => on(e.id, channel) || lockedOf(e, channel)).length
  const columnState = (channel: ChannelId): boolean | 'indeterminate' => {
    const count = columnCount(channel)
    return count === events.length ? true : count === 0 ? false : 'indeterminate'
  }
  /** A column change fills one row after the next, so the eye can follow what it touched. */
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
    commit({ ...data, routing: next }, `${channelLabel(channel)} turned ${value ? 'on' : 'off'} for ${keys.length} ${keys.length === 1 ? 'event' : 'events'}`, keys, order)
  }
  const toggleMute = (event: NotificationEvent) => {
    setSelectedId(event.id)
    if (event.unmutable) return
    const isMuted = data.muted.includes(event.id)
    commit({ ...data, muted: isMuted ? data.muted.filter((m) => m !== event.id) : [...data.muted, event.id] }, `${event.label} ${isMuted ? 'unmuted' : 'muted'}`, [])
  }

  // Overrides: only cells that differ from the default routing count.
  const differences = (projectId: string) => events.flatMap((event) => channels.filter((c) => {
    const value = data.overrides[projectId]?.[event.id]?.[c.id]
    return value !== undefined && value !== on(event.id, c.id)
  }).map((channel) => ({ event, channel })))
  const overrideCount = projects.reduce((total, p) => total + differences(p.id).length, 0)
  const setOverride = (projectId: string, event: NotificationEvent, channel: ChannelId, value: boolean | undefined) => {
    const cells = { ...data.overrides[projectId]?.[event.id] }
    if (value === undefined || value === on(event.id, channel)) delete cells[channel]
    else cells[channel] = value
    const forProject = { ...data.overrides[projectId], [event.id]: cells }
    commit({ ...data, overrides: { ...data.overrides, [projectId]: forProject } }, value === undefined ? `${event.label} by ${channelLabel(channel)} reset to your default` : `${event.label} by ${channelLabel(channel)} ${value ? 'on' : 'off'} for this project`, [])
  }
  const resetProject = (projectId: string) => commit({ ...data, overrides: { ...data.overrides, [projectId]: {} } }, 'Project overrides reset', [])

  // Arrow keys move between event names.
  const nav = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.dataset.head === undefined || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const heads = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-head]')]
    const i = heads.indexOf(target)
    const next = e.key === 'ArrowDown' ? heads[i + 1] : e.key === 'ArrowUp' ? heads[i - 1] : e.key === 'Home' ? heads[0] : heads[heads.length - 1]
    e.preventDefault()
    next?.focus()
    next?.click()
  }

  const selected = events.find((e) => e.id === selectedId) ?? events[0]
  const selectedMuted = selected ? data.muted.includes(selected.id) : false
  const live = selected && !selectedMuted ? channels.filter((c) => on(selected.id, c.id) || lockedOf(selected, c.id)) : []
  const silent = channels.filter((c) => !live.includes(c))
  const destination = (channel: ChannelId) => (channel === 'email' ? recipient.email : channel === 'push' ? 'Phone and laptop' : channel === 'slack' ? `Message from ${recipient.workspace}` : `${recipient.workspace} inbox`)
  const message = (event: NotificationEvent, channel: ChannelId) => {
    const p = event.preview
    const [title, body] = channel === 'email' ? [p.email.subject, p.email.preheader] : channel === 'push' ? [p.push.title, p.push.body] : channel === 'slack' ? [p.slack.lead, p.slack.detail] : [p.inApp.text, p.inApp.context]
    return (
      <div className={s.message}>
        {event.actor
          ? <img className={s.actor} src={v2Avatar(event.actor)} alt="" />
          : <span className={s.appMark} aria-hidden="true"><Bell size={iconSize.md} /></span>}
        <div>
          <p className={s.messageTitle}>{title}</p>
          <p className={s.messageBody}>{body}</p>
        </div>
      </div>
    )
  }

  const unfold = reduced ? { ...collapse, transition: transitions.instant } : collapse
  const swap = { ...fade, transition: reduced ? transitions.instant : fade.transition }
  const projectDifferences = differences(project)
  const projectName = projects.find((p) => p.id === project)?.name ?? ''
  // The preview follows the channel the person picked while it stays on, and falls back to the first one that is.
  const shown = live.find((c) => c.id === view) ?? live[0]

  return (
    <section data-house="" className={cx(s.root, className)} aria-labelledby={`${uid}-title`} onKeyDown={undoKey}>
      <header className={s.header}>
        <div className={s.headText}>
          <h2 id={`${uid}-title`} className={s.title}>{title}</h2>
          {description && <p className={s.description}>{description}</p>}
        </div>
        <div className={s.headActions}>
          <span className={s.status}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={status} className={s.statusInner} data-status={status} {...swap}>
                {status === 'saving' ? <LoaderCircle className={s.spinner} size={iconSize.sm} aria-hidden="true" /> : status === 'saved' ? <Check size={iconSize.sm} aria-hidden="true" /> : null}
                {status === 'saving' ? 'Saving' : status === 'saved' ? 'Saved' : 'Not saved'}
              </motion.span>
            </AnimatePresence>
          </span>
          {status === 'error' && <Button type="button" variant="ghost" size="sm" onClick={save}>Retry</Button>}
          <Button ref={overridesButton} type="button" variant="secondary" aria-haspopup="dialog" aria-expanded={panel} onClick={() => setPanel(true)}>
            <span className={s.face}>Project overrides<span className={s.counter}>{overrideCount}</span></span>
          </Button>
        </div>
      </header>

      <div role="table" aria-label="Notification routing" className={s.matrix} onKeyDown={nav}>
        <div role="row" className={s.headRow}>
          <span role="columnheader" className={s.corner}>Event</span>
          {channels.map((c) => {
            const Icon = channelIcons[c.id]
            const id = `${uid}-all-${c.id}`
            return (
              <span key={c.id} role="columnheader" className={s.column}>
                <Icon size={iconSize.md} aria-hidden="true" />
                <label className={s.columnToggle} htmlFor={id}>
                  <Checkbox id={id} checked={columnState(c.id)} aria-label={`${c.label} for all events, ${columnCount(c.id)} of ${events.length} on`} onCheckedChange={() => setColumn(c.id)} />
                  <span>{c.short}</span>
                </label>
              </span>
            )
          })}
          <span role="columnheader"><span className={s.srOnly}>Mute</span></span>
        </div>

        <div className={s.rows}>
          <GlideHighlight selector='[data-selected="true"]' className={s.selection} />
          {categories.map((category) => (
            <div key={category.id} role="rowgroup" aria-label={category.label}>
              <p className={s.groupTitle} role="presentation">{category.label}</p>
              {category.events.map((event) => {
                const Icon = eventIcons[event.icon]
                const isMuted = data.muted.includes(event.id)
                return (
                  <div key={event.id} role="row" className={s.row} data-selected={event.id === selected?.id} data-muted={isMuted || undefined}>
                    <span role="rowheader" className={s.eventCell}>
                      {/* reuse-ok: the event name is a quiet row selector, not an action button */}
                      <button type="button" className={s.eventButton} data-head="" aria-pressed={event.id === selected?.id} onClick={() => setSelectedId(event.id)}>
                        <Icon size={iconSize.md} aria-hidden="true" />
                        <span>{event.label}</span>
                      </button>
                      {isMuted && <Badge size="sm">Muted</Badge>}
                    </span>
                    {channels.map((c) => {
                      const key = cellKey(event.id, c.id)
                      const lock = lockedOf(event, c.id)
                      const order = ripple[key]
                      return (
                        <span key={c.id} role="cell" className={s.cell}>
                          <span className={s.box} data-ripple={order !== undefined || undefined} style={order !== undefined ? ({ '--i': order } as CSSProperties) : undefined}>
                            <Checkbox
                              className={lock || isMuted ? s.locked : undefined}
                              checked={!!lock || on(event.id, c.id)}
                              aria-disabled={!!lock || isMuted || undefined}
                              aria-label={`${event.label} by ${c.label}${lock ? `. Always on: ${lock}` : isMuted ? '. Muted' : ''}`}
                              title={lock}
                              onCheckedChange={() => setCell(event, c.id)}
                            />
                            <AnimatePresence>
                              {ticks.includes(key) && <motion.span className={s.tick} aria-hidden="true" {...pop} transition={reduced ? transitions.instant : pop.transition}><Check size={iconSize.xs} /></motion.span>}
                            </AnimatePresence>
                          </span>
                          <span className={s.cellLabel} aria-hidden="true">{c.short}</span>
                        </span>
                      )
                    })}
                    <span role="cell" className={s.muteCell}>
                      <Button type="button" variant="ghost" size="sm" iconOnly aria-pressed={isMuted} aria-disabled={!!event.unmutable || undefined} className={event.unmutable ? s.locked : undefined} title={event.unmutable} aria-label={event.unmutable ? event.unmutable : `Mute ${event.label}`} onClick={() => toggleMute(event)}>
                        {isMuted ? <BellOff size={iconSize.md} aria-hidden="true" /> : <Bell size={iconSize.md} aria-hidden="true" />}
                      </Button>
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {selected && (
        <div className={s.preview}>
          <div className={s.previewHead}>
            <div className={s.previewText}>
              <h3 className={s.previewTitle}>Preview</h3>
              <p className={s.previewSub}>{selected.label}, {selectedMuted ? 'muted' : `sent to ${live.length} of ${channels.length} channels`}</p>
            </div>
            {shown && live.length > 1 && <SegmentedControl label="Preview channel" value={shown.id} onValueChange={(v) => setView(v as ChannelId)} options={live.map((c) => ({ value: c.id, label: c.label }))} />}
          </div>
          <AnimatePresence initial={false}>
            {shown && (
              <motion.div key="sample" className={s.clip} {...unfold}>
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.div key={`${selected.id}:${shown.id}`} {...swap}>
                    <p className={s.destination}>{shown.label}, {destination(shown.id)}</p>
                    {message(selected, shown.id)}
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
          <p className={s.silent}>{selectedMuted ? 'Muted events are not sent anywhere.' : !live.length ? 'No channel is on, so nothing is sent.' : silent.length ? `Not sent by ${listNames(silent.map((c) => c.label))}.` : 'Sent everywhere.'}</p>
        </div>
      )}

      <div className={s.dock}>
        <AnimatePresence>
          {strip && !panel && (
            <motion.div key="strip" className={s.strip} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, filter: defocus() }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} exit={{ opacity: 0, transition: transitions.exit }} transition={reduced ? transitions.instant : transitions.spring}>
              <span>{strip.text}</span>
              <Button type="button" variant="ghost" size="sm" onClick={undo}><span className={s.face}><Undo2 size={iconSize.sm} aria-hidden="true" />Undo</span></Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Drawer open={panel} onOpenChange={setPanel}>
        <DrawerContent
          title="Project overrides"
          // The drawer is opened from state, not a trigger, so focus is returned by hand.
          onCloseAutoFocus={(event) => { event.preventDefault(); overridesButton.current?.focus({ preventScroll: true }) }}
          description="Cells that differ from your defaults for one project."
          footer={<>
            <Button type="button" variant="ghost" disabled={!projectDifferences.length} onClick={() => resetProject(project)}>Reset project</Button>
            <DrawerClose asChild><Button type="button">Done</Button></DrawerClose>
          </>}
        >
          <div className={s.drawer}>
            <Select label="Project" value={project} onValueChange={setProject} options={projects.map((p) => ({ value: p.id, label: p.name, description: `${differences(p.id).length} changed, led by ${p.lead}` }))} />
            <div role="group" aria-label={`${projectName} routing`} className={s.overrides}>
              <div className={s.overrideRow} aria-hidden="true">
                <span className={s.corner}>Event</span>
                {channels.map((c) => <span key={c.id} className={s.overrideColumn}>{c.short}</span>)}
              </div>
              {events.map((event) => (
                <div key={event.id} className={s.overrideRow}>
                  <span className={s.overrideName}>{event.label}</span>
                  {channels.map((c) => {
                    const lock = lockedOf(event, c.id)
                    const value = !!lock || (data.overrides[project]?.[event.id]?.[c.id] ?? on(event.id, c.id))
                    const changed = projectDifferences.some((d) => d.event.id === event.id && d.channel.id === c.id)
                    return (
                      <span key={c.id} className={s.overrideCell} data-changed={changed || undefined}>
                        <Checkbox checked={value} className={lock ? s.locked : undefined} aria-disabled={!!lock || undefined} aria-label={`${event.label} by ${c.label} in ${projectName}${changed ? ', differs from your default' : ''}`} onCheckedChange={() => { if (!lock) setOverride(project, event, c.id, !value) }} />
                      </span>
                    )
                  })}
                </div>
              ))}
            </div>
            <div>
              <h4 className={s.differencesTitle}>Differs from your defaults <span>{projectDifferences.length}</span></h4>
              <ul className={s.differences}>
                <AnimatePresence initial={false}>
                  {projectDifferences.map(({ event, channel }) => (
                    <motion.li key={cellKey(event.id, channel.id)} className={s.clip} {...unfold}>
                      <div className={s.difference}>
                        <span>
                          <span className={s.differenceName}>{event.label}, {channel.label}</span>
                          <span className={s.differenceNote}>{on(event.id, channel.id) ? 'Off here, on by default' : 'On here, off by default'}</span>
                        </span>
                        <Button type="button" variant="ghost" size="sm" aria-label={`Reset ${event.label} by ${channel.label} to your default`} onClick={() => setOverride(project, event, channel.id, undefined)}>Reset</Button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {!projectDifferences.length && <p className={s.differenceNote}>{projectName} follows your defaults.</p>}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
      <p className={s.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}
