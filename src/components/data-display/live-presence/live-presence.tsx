'use client'
import { blur, iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play, RefreshCw, UserMinus, UserPlus } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { defocus, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { InlineCounter } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import s from './live-presence.module.css'

/** Whether someone is active, idle or typing right now. */
export type PresenceStatus = 'active' | 'idle' | 'typing'
/** One person in the stack. `id` keys the chip so the same person keeps their place. `src` swaps the initials for a picture. */
export type PresencePerson = { id: string; name: string; src?: string; status?: PresenceStatus; detail?: string }

const SIZES = { sm: 28, md: 36, lg: 44 } as const
/** How far each face covers the one before it. */
const OVERLAP = 10
const TONES = 4
const statusText: Record<PresenceStatus, string> = { active: 'Active now', idle: 'Idle', typing: 'Typing' }

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length > 1) return (words[0][0] + words[words.length - 1][0]).toUpperCase()
  return (words[0] ?? '?').slice(0, 2).toUpperCase()
}

/** A round face. The badge on its corner shows the status: a solid dot when active, a pill with three pulsing dots when typing, a hollow ring when idle. */
function Chip({ person, className }: { person: PresencePerson; className?: string }) {
  const status = person.status ?? 'active'
  return (
    <span className={cx(s.chip, className)} data-status={status} data-tone={[...person.id].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES}>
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

/** Avatars of the people here now. Joins pop in as the row reflows, the count rolls past the limit, hover fans the row out with one name tag that glides between faces, and a press unfolds the full list. */
export function PresenceStack({
  people,
  max = 4,
  size = 'md',
  align = 'start',
  selfId,
  label = 'People here now',
  heading = 'Here now',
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
  /** Face diameter: 28, 36 or 44px. */
  size?: 'sm' | 'md' | 'lg'
  /** The side the row is anchored to. */
  align?: 'start' | 'end'
  /** Id of the person using the app. Marked (you) in the name tag and the list. */
  selfId?: string
  /** Accessible name of the row button. The count of people is added to it. */
  label?: string
  /** Heading of the list, shown with a rolling count. */
  heading?: string
  /** Whether the list is open. Pass with onOpenChange to control it. */
  open?: boolean
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean
  /** Called when the list opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Makes each list row a button, for example to follow that person. The list closes after a pick. */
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
  const step = px - OVERLAP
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
  // Hover or keyboard focus fans the faces apart, away from the anchored side.
  const [fanned, setFanned] = useState(false)
  const spread = fanned ? OVERLAP + 4 : 0
  const count = shown + (overflow ? 1 : 0)
  const at = (i: number) => shift + i * step + (align === 'end' ? -(count - 1 - i) * spread : i * spread)

  useEffect(() => {
    const before = previous.current
    previous.current = people
    if (!announce) return
    const joined = people.filter((p) => !before.some((b) => b.id === p.id))
    const left = before.filter((b) => !people.some((p) => p.id === b.id))
    const text = [...joined.map((p) => `${p.name} joined`), ...left.map((p) => `${p.name} left`)].join('. ')
    if (text) setMessage(text)
  }, [people, announce])

  const setOpen = (next: boolean) => {
    if (open === undefined) setInner(next)
    onOpenChange?.(next)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    setFanned(true)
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
          onPointerEnter={(e) => e.pointerType !== 'touch' && setFanned(true)}
          onPointerLeave={() => { setHot(null); setFanned(false) }}
          onBlur={() => { setHot(null); setFanned(false) }}
          onFocus={(e) => {
            try {
              if (e.currentTarget.matches(':focus-visible')) {
                setHot((h) => h ?? 0)
                setFanned(true)
              }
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
                  style={{ zIndex: count - i }}
                  initial={reduced ? { opacity: 0, x: at(i) } : { opacity: 0, scale: 0.95, x: at(i), filter: defocus(blur.soft) }}
                  animate={{ opacity: 1, scale: 1, y: hot === i && !reduced ? -3 : 0, x: at(i), filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95, filter: defocus(blur.exit), transition: transitions.exit }}
                  transition={{ x: spring, y: transitions.press, scale: reduced ? transitions.instant : transitions.gesture, opacity: transitions.enter, filter: transitions.enter }}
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
          {hotPerson && !isOpen && (
            <motion.span
              key="label"
              className={s.hover}
              aria-hidden="true"
              initial={{ opacity: 0, x: at(hot ?? 0) + px / 2 }}
              animate={{ opacity: 1, x: at(hot ?? 0) + px / 2 }}
              exit={{ opacity: 0 }}
              transition={{ x: spring, opacity: transitions.instant }}
            >
              <span className={s.hoverText} style={align === 'end' ? { translate: `${-100 * (at(hot ?? 0) - at(0) + px / 2) / (at(count - 1) - at(0) + px)}% 0` } : undefined}>{hotPerson.name}{hotPerson.id === selfId ? ' (you)' : ''}<span className={s.hoverStatus}>{statusText[hotPerson.status ?? 'active']}</span></span>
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
                        <span>{p.name}{p.id === selfId ? ' (you)' : ''}</span>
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

const names = ['Ava Mitchell', 'Daniel Kim', 'Emma Collins', 'Marcus Johnson', 'Priya Raman', 'Leo Martins', 'Hana Sato']
const cycle: PresenceStatus[] = ['active', 'typing', 'idle']
const person = (id: string, name: string, status: PresenceStatus, detail?: string): PresencePerson => ({ id, name, status, detail, src: v2Avatar(name) })

/** The presence stack driven by a list of names. Arrivals and departures are simulated when `simulate` is on. */
export function LivePresence({
  people,
  limit = 4,
  simulate = true,
}: {
  /** Names of the people here. Leave it out to use a simulated group. */
  people?: string[]
  /** Chips shown before the rest collapse into the +N chip. */
  limit?: number
  /** Whether sample people arrive and leave on their own. */
  simulate?: boolean
}) {
  const [sim, setSim] = useState(names.slice(0, 3))
  useInterval(() => setSim((cur) => (cur.length >= names.length ? names.slice(0, 2) : names.slice(0, cur.length + 1))), simulate && !people ? 2600 : null)
  const here = people ?? sim
  const list: PresencePerson[] = here.map((name, i) => person(name, name, i % 3 === 1 ? 'typing' : i % 3 === 2 ? 'idle' : 'active'))
  return (
    <div data-house="" className={s.inline}>
      <PresenceStack people={list} max={limit} />
      <span className={s.muted}>
        <InlineCounter value={here.length} suffix=" here now" />
      </span>
    </div>
  )
}

const pool: PresencePerson[] = [
  person('leo', 'Leo Martins', 'active'),
  person('hana', 'Hana Sato', 'active'),
  person('sam', 'Sam Okafor', 'typing'),
  person('nora', 'Nora Lindqvist', 'active'),
  person('dev', 'Dev Patel', 'idle'),
]
const start: PresencePerson[] = [
  person('you', 'Alex Morgan', 'active', 'Editing the timeline'),
  person('ava', 'Ava Mitchell', 'typing', 'Commenting on goals'),
  person('daniel', 'Daniel Kim', 'active'),
  person('emma', 'Emma Collins', 'idle'),
  person('marcus', 'Marcus Johnson', 'active'),
]

/** A document header with the people in it, and one row of controls that adds, removes and updates them. */
export function LivePresenceDemo({ title = 'Q3 launch plan' }: {
  /** Name of the document in the card. */
  title?: string
}) {
  const [people, setPeople] = useState<PresencePerson[]>(start)
  const [paused, setPaused] = useState(false)
  const tick = useRef(0)
  const nextJoin = useRef(0)

  const join = () => {
    const free = pool.filter((p) => !people.some((x) => x.id === p.id))
    if (!free.length) return
    const next = free[nextJoin.current++ % free.length]
    setPeople((list) => (list.some((p) => p.id === next.id) ? list : [...list, next]))
  }
  const leave = () => setPeople((list) => (list.length > 1 ? list.slice(0, -1) : list))
  const rotate = (index?: number) =>
    setPeople((list) =>
      list.map((p, i) => {
        if (index !== undefined && i !== index) return p
        const to = cycle[(cycle.indexOf(p.status ?? 'active') + 1) % cycle.length]
        return { ...p, status: to }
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
      <div className={s.card}>
        <div className={s.main}>
          <h3 className={s.panelTitle}>{title}</h3>
          <p className={s.cardNote}>
            You and <InlineCounter value={others} /> {others === 1 ? 'other' : 'others'}
          </p>
        </div>
        <PresenceStack people={people} selfId="you" size="lg" align="end" />
      </div>
      <div className={s.menu} role="group" aria-label="Simulate people">
        <Button variant="secondary" size="sm" onClick={join}><UserPlus size={iconSize.sm} aria-hidden="true" />Join</Button>
        <Button variant="secondary" size="sm" onClick={leave}><UserMinus size={iconSize.sm} aria-hidden="true" />Leave</Button>
        <Button variant="secondary" size="sm" onClick={() => rotate()}><RefreshCw size={iconSize.sm} aria-hidden="true" />Status</Button>
        <Button variant="secondary" size="sm" onClick={() => setPaused((v) => !v)}>
          {paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
          {paused ? 'Resume' : 'Pause'}
        </Button>
      </div>
      <p className={s.sample}>Sample people. Changes are simulated{paused ? ' and paused' : ''}.</p>
    </section>
  )
}
