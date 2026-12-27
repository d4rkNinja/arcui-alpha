'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play, RefreshCw, UserMinus, UserPlus } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import s from './live-presence.module.css'

/** Whether someone is on a line, resting or logging a flight right now. */
export type PresenceStatus = 'active' | 'idle' | 'typing'
/** One person in the stack. `id` keys the chip so the same person keeps their place. `src` swaps the initials for a picture. */
export type PresencePerson = { id: string; name: string; src?: string; status?: PresenceStatus; detail?: string }

const SIZES = { sm: 28, md: 36, lg: 44 } as const
const GAP = 4
const statusText: Record<PresenceStatus, string> = { active: 'On a line', idle: 'Resting', typing: 'Logging a flight' }

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length > 1) return (words[0][0] + words[words.length - 1][0]).toUpperCase()
  return (words[0] ?? '?').slice(0, 2).toUpperCase()
}

/** A person as a square chip with initials. The status is a bar along the chip's lower edge: solid when on a line, three pulsing segments when logging, dashed when resting. */
function Chip({ person, className }: { person: PresencePerson; className?: string }) {
  const status = person.status ?? 'active'
  return (
    <span className={cx(s.chip, className)} data-status={status}>
      {person.src ? <img className={s.photo} src={person.src} alt="" /> : <span className={s.initials}>{initialsOf(person.name)}</span>}
      <span className={s.mark} data-status={status} aria-hidden="true">
        {status === 'typing' && (
          <>
            <i />
            <i />
            <i />
          </>
        )}
      </span>
    </span>
  )
}

/** A row of square initial chips for the tether crew. Joins and leaves animate and the row reflows, one name tag glides between chips, and a press unfolds a station list under the row instead of floating over the page. */
export function PresenceStack({
  people,
  max = 4,
  size = 'md',
  align = 'start',
  selfId,
  label = 'Tether crew',
  heading = 'Tether stations',
  open,
  defaultOpen = false,
  onOpenChange,
  onPersonSelect,
  announce = true,
  className,
  style,
}: {
  /** Everyone here now, in display order. */
  people: readonly PresencePerson[]
  /** Chips shown before the rest collapse into the +N chip. */
  max?: number
  /** Chip side: 28, 36 or 44px. */
  size?: 'sm' | 'md' | 'lg'
  /** The side the row is anchored to. */
  align?: 'start' | 'end'
  /** Id of the person using the app. Marked (you) in the name tag and the list. */
  selfId?: string
  /** Accessible name of the row button. The count of people is added to it. */
  label?: string
  /** Heading in the header band of the station list, shown with a rolling count. */
  heading?: string
  /** Whether the station list is unfolded. Pass with onOpenChange to control it. */
  open?: boolean
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean
  /** Called when the station list opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Makes each list row a button, for example to jump to that person's station. The list folds after a pick. */
  onPersonSelect?: (person: PresencePerson) => void
  /** Announces joins and leaves in a polite live region. */
  announce?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const listId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const px = SIZES[size]
  const step = px + GAP
  const [inner, setInner] = useState(defaultOpen)
  const isOpen = open ?? inner
  const [hot, setHot] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const previous = useRef<readonly PresencePerson[]>(people)

  const overflow = people.length > max
  const shown = overflow ? max : people.length
  const faces = people.slice(0, shown)
  const extra = people.length - shown
  const slots = max + 1
  const reserved = (slots - 1) * step + px
  const used = (shown - 1 + (overflow ? 1 : 0)) * step + px
  const shift = align === 'end' ? Math.max(0, reserved - used) : 0
  const at = (i: number) => shift + i * step

  useEffect(() => {
    const before = previous.current
    previous.current = people
    if (!announce) return
    const joined = people.filter((p) => !before.some((b) => b.id === p.id))
    const left = before.filter((b) => !people.some((p) => p.id === b.id))
    const text = [...joined.map((p) => `${p.name} took a station`), ...left.map((p) => `${p.name} left a station`)].join('. ')
    if (text) setMessage(text)
  }, [people, announce])

  const setOpen = (next: boolean) => {
    if (open === undefined) setInner(next)
    onOpenChange?.(next)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    setHot((h) => {
      const from = h ?? (e.key === 'ArrowRight' ? -1 : shown)
      return Math.max(0, Math.min(shown - 1, from + (e.key === 'ArrowRight' ? 1 : -1)))
    })
  }
  const onRootKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !isOpen) return
    e.preventDefault()
    setOpen(false)
    trigger.current?.focus()
  }
  const hotPerson = hot !== null ? faces[hot] : undefined
  const spring = reduced ? transitions.instant : transitions.morph

  return (
    <div data-house="" className={cx(s.wrap, className)} data-align={align} style={style} onKeyDown={onRootKey}>
      <div className={s.stack} data-size={size} style={{ width: reserved, maxWidth: '100%' }}>
        <button
          ref={trigger}
          type="button"
          className={s.trigger}
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          onClick={() => setOpen(!isOpen)}
          onPointerLeave={() => setHot(null)}
          onBlur={() => setHot(null)}
          onFocus={(e) => {
            try {
              if (e.currentTarget.matches(':focus-visible')) setHot((h) => h ?? 0)
            } catch {
              /* selector unsupported: no label until an arrow key is pressed */
            }
          }}
          onKeyDown={onKey}
        >
          <span className={s.srOnly}>{`${label}, ${people.length} ${people.length === 1 ? 'person' : 'people'} `}</span>
          <span className={s.faces} style={{ height: px }}>
            <AnimatePresence initial={false}>
              {faces.map((p, i) => (
                <motion.span
                  key={p.id}
                  className={s.face}
                  initial={reduced ? { opacity: 0, x: at(i) } : { opacity: 0, y: 8, x: at(i) }}
                  animate={{ opacity: 1, y: hot === i && !reduced ? -3 : 0, x: at(i) }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, transition: transitions.exit }}
                  transition={{ x: spring, y: transitions.press, opacity: transitions.enter }}
                  onPointerEnter={() => setHot(i)}
                >
                  <Chip person={p} className={p.id === selfId ? s.self : undefined} />
                </motion.span>
              ))}
              {overflow && (
                <motion.span
                  key="more"
                  className={cx(s.face, s.more)}
                  initial={false}
                  animate={{ opacity: 1, x: at(shown) }}
                  exit={{ opacity: 0 }}
                  transition={{ x: spring, opacity: transitions.enter }}
                >
                  <InlineCounter value={extra} prefix="+" />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </button>
        <AnimatePresence>
          {hotPerson && (
            <motion.span
              key="label"
              className={s.hover}
              aria-hidden="true"
              initial={{ opacity: 0, x: at(hot ?? 0) + px / 2 }}
              animate={{ opacity: 1, x: at(hot ?? 0) + px / 2 }}
              exit={{ opacity: 0 }}
              transition={{ x: spring, opacity: transitions.instant }}
            >
              <span className={s.hoverText}>{hotPerson.name}{hotPerson.id === selfId ? ' (you)' : ''}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="list"
            id={listId}
            role="group"
            aria-label={heading}
            className={s.roster}
            initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={reduced ? transitions.instant : transitions.collapse}
          >
            <div className={s.rosterHead}>
              <span className={s.rosterTitle}>{heading}</span>
              <span className={s.count}><InlineCounter value={people.length} /></span>
            </div>
            <ul className={s.rows}>
              <AnimatePresence initial={false}>
                {people.map((p) => {
                  const status = p.status ?? 'active'
                  const body = (
                    <>
                      <Chip person={p} className={s.rowChip} />
                      <span className={s.rowText}>
                        <span className={s.rowName}>{p.name}{p.id === selfId ? ' (you)' : ''}</span>
                        <span className={s.rowDetail}>{statusText[status]}{p.detail ? `. ${p.detail}` : ''}</span>
                      </span>
                    </>
                  )
                  return (
                    <motion.li
                      key={p.id}
                      className={s.rowWrap}
                      initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                      exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={reduced ? transitions.instant : transitions.collapse}
                    >
                      {onPersonSelect ? (
                        <button
                          type="button"
                          className={cx(s.row, s.rowButton)}
                          onClick={() => {
                            onPersonSelect(p)
                            setOpen(false)
                          }}
                        >
                          {body}
                        </button>
                      ) : (
                        <div className={s.row}>{body}</div>
                      )}
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={s.srOnly} role="status">{message}</span>
    </div>
  )
}

const names = ['Halvard Brekke', 'Yasmin Odeh', 'Teodor Lindqvist', 'Nia Okwuosa', 'Rafferty Vale', 'Bettina Corso', 'Kenji Arakawa']
const cycle: PresenceStatus[] = ['active', 'typing', 'idle']

/** The crew shown by the first version of this component: a list of names. Arrivals and departures are simulated when `simulate` is on. */
export function LivePresence({
  people,
  limit = 4,
  simulate = true,
}: {
  /** Names of the crew at the stations. Leave it out to use a simulated group. */
  people?: string[]
  /** Chips shown before the rest collapse into the +N chip. */
  limit?: number
  /** Whether a sample crew arrives and leaves on its own. */
  simulate?: boolean
}) {
  const [sim, setSim] = useState(names.slice(0, 3))
  useInterval(() => setSim((cur) => (cur.length >= names.length ? names.slice(0, 2) : names.slice(0, cur.length + 1))), simulate && !people ? 2600 : null)
  const here = people ?? sim
  const list: PresencePerson[] = here.map((name, i) => ({ id: name, name, status: i % 3 === 1 ? 'typing' : i % 3 === 2 ? 'idle' : 'active' }))
  return (
    <div data-house="" className={s.inline}>
      <PresenceStack people={list} max={limit} />
      <span className={s.muted}>
        <InlineCounter value={here.length} suffix=" at stations" />
      </span>
    </div>
  )
}

const pool: PresencePerson[] = [
  { id: 'imre', name: 'Imre Szabo', status: 'active' },
  { id: 'wanjiru', name: 'Wanjiru Kamau', status: 'active' },
  { id: 'soren', name: 'Soren Falk', status: 'typing' },
  { id: 'dagny', name: 'Dagny Holm', status: 'active' },
  { id: 'pia', name: 'Pia Verhoeven', status: 'idle' },
  { id: 'oskar', name: 'Oskar Dahl', status: 'active' },
]
const start: PresencePerson[] = [
  { id: 'you', name: 'You', status: 'active', detail: 'Calling the tether check' },
  { id: 'halvard', name: 'Halvard Brekke', status: 'typing', detail: 'Logging line tension' },
  { id: 'yasmin', name: 'Yasmin Odeh', status: 'idle' },
  { id: 'teodor', name: 'Teodor Lindqvist', status: 'idle' },
  { id: 'nia', name: 'Nia Okwuosa', status: 'active', detail: 'Watching the winch' },
  { id: 'rafferty', name: 'Rafferty Vale', status: 'active' },
]

/** The reference state: a tether board panel. The crew row and its count sit on the left. A vertical menu on the right adds, removes and updates people, and pauses the simulated changes. */
export function LivePresenceDemo({ title = 'Tether line stations' }: {
  /** Title in the header band of the panel. */
  title?: string
}) {
  const [people, setPeople] = useState<PresencePerson[]>(start)
  const [paused, setPaused] = useState(false)
  const tick = useRef(0)
  const nextJoin = useRef(0)

  const join = () => {
    const next = pool[nextJoin.current++ % pool.length]
    setPeople((list) => (list.some((p) => p.id === next.id) ? list : [...list, next]))
  }
  const leave = () => setPeople((list) => (list.length > 1 ? [...list.slice(0, -1)] : list))
  const rotate = (index?: number) =>
    setPeople((list) =>
      list.map((p, i) => {
        if (index !== undefined && i !== index) return p
        const to = cycle[(cycle.indexOf(p.status ?? 'active') + 1) % cycle.length]
        return { ...p, status: to, detail: p.detail && p.status === 'active' ? undefined : p.detail }
      }),
    )
  useInterval(() => {
    const n = tick.current++
    if (n % 4 === 0) rotate((n / 4 + 1) % people.length)
    else if (n % 4 === 1) join()
    else if (n % 4 === 2) rotate((n + 2) % people.length)
    else if (people.length > 4) leave()
  }, paused ? null : 3200)

  const others = people.length - 1
  return (
    <section data-house="" className={s.panel} aria-label={title}>
      <header className={s.panelHead}>
        <h3 className={s.panelTitle}>{title}</h3>
        {paused && <span className={s.pill}>Paused</span>}
      </header>
      <div className={s.panelBody}>
        <div className={s.main}>
          <p className={s.cardNote} role="status">
            Sample crew: you and <InlineCounter value={others} /> {others === 1 ? 'other' : 'others'} at the stations
          </p>
          <PresenceStack people={people} selfId="you" />
        </div>
        <ul className={s.menu} aria-label="Crew actions">
          <li>
            <button type="button" className={s.item} onClick={join}>
              <UserPlus size={iconSize.md} aria-hidden="true" />
              Join
            </button>
          </li>
          <li>
            <button type="button" className={s.item} onClick={leave}>
              <UserMinus size={iconSize.md} aria-hidden="true" />
              Leave
            </button>
          </li>
          <li>
            <button type="button" className={s.item} onClick={() => rotate()}>
              <RefreshCw size={iconSize.md} aria-hidden="true" />
              Status
            </button>
          </li>
          <li>
            <button type="button" className={s.item} onClick={() => setPaused((v) => !v)}>
              {paused ? <Play size={iconSize.md} aria-hidden="true" /> : <Pause size={iconSize.md} aria-hidden="true" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
          </li>
        </ul>
      </div>
    </section>
  )
}
