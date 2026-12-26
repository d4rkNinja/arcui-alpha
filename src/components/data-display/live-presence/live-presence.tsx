'use client'
import * as Popover from '@radix-ui/react-popover'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play, RefreshCw, UserMinus, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import s from './live-presence.module.css'

/** Whether someone is working, away or typing right now. */
export type PresenceStatus = 'active' | 'idle' | 'typing'
/** One person in the stack. `id` keys the avatar so the same person keeps their place. */
export type PresencePerson = { id: string; name: string; src?: string; status?: PresenceStatus; detail?: string }

const SIZES = { sm: 28, md: 36, lg: 44 } as const
const STEP = 0.7
const statusText: Record<PresenceStatus, string> = { active: 'Active now', idle: 'Idle', typing: 'Typing' }

/** Overlapping avatars of the people here now. Joins and leaves animate and the stack reflows; one name label glides between faces; a click lists everyone. */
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
  /** Faces shown before the rest collapse into the +N counter. */
  max?: number
  /** Avatar diameter: 28, 36 or 44px. */
  size?: 'sm' | 'md' | 'lg'
  /** The side the stack is anchored to. */
  align?: 'start' | 'end'
  /** Id of the person using the app. Marked (you) in the hover label and the list. */
  selfId?: string
  /** Accessible name of the stack button. The count of people is added to it. */
  label?: string
  /** Heading of the list, shown with a rolling count. */
  heading?: string
  /** Whether the list of everyone is open. Pass with onOpenChange to control it. */
  open?: boolean
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean
  /** Called when the list opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Makes each row in the list a button, for example to follow that person's cursor. The list closes after a pick. */
  onPersonSelect?: (person: PresencePerson) => void
  /** Announces joins and leaves in a polite live region. */
  announce?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. Set --presence-ring to the color behind the stack. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const px = SIZES[size]
  const step = px * STEP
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
    setHot((h) => {
      const from = h ?? (e.key === 'ArrowRight' ? -1 : shown)
      return Math.max(0, Math.min(shown - 1, from + (e.key === 'ArrowRight' ? 1 : -1)))
    })
  }
  const hotPerson = hot !== null ? faces[hot] : undefined
  const spring = reduced ? transitions.instant : transitions.morph
  const dotWidth = (status?: PresenceStatus) => (status === 'typing' ? '1.375rem' : '0.625rem')

  return (
    <div className={cx(s.stack, className)} data-size={size} style={{ ...style, width: reserved }}>
      <Popover.Root open={isOpen} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            className={s.trigger}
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
                    style={{ zIndex: shown - i }}
                    initial={reduced ? { opacity: 0, x: at(i) } : { opacity: 0, scale: 0.4, x: at(i) }}
                    animate={{ opacity: 1, scale: 1, x: at(i), y: hot === i && !reduced ? -2 : 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4, transition: transitions.exit }}
                    transition={{ x: spring, y: transitions.press, scale: reduced ? transitions.instant : transitions.gesture, opacity: transitions.enter }}
                    onPointerEnter={() => setHot(i)}
                  >
                    <img className={cx(s.photo, p.status === 'idle' && s.idle)} src={p.src ?? v2Avatar(p.name)} alt="" />
                    <motion.span
                      className={s.dot}
                      data-status={p.status ?? 'active'}
                      initial={false}
                      animate={{ width: dotWidth(p.status) }}
                      transition={spring}
                    >
                      {p.status === 'typing' && (
                        <span className={s.typing}>
                          <i />
                          <i />
                          <i />
                        </span>
                      )}
                    </motion.span>
                  </motion.span>
                ))}
                {overflow && (
                  <motion.span
                    key="more"
                    className={cx(s.face, s.more)}
                    style={{ zIndex: 0 }}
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
        </Popover.Trigger>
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
        <Popover.Portal>
          <Popover.Content className={s.popover} align={align === 'end' ? 'end' : 'start'} sideOffset={8} collisionPadding={8} aria-label={heading}>
            <div className={s.popoverHead}>
              <span className={s.popoverTitle}>{heading}</span>
              <span className={s.count}><InlineCounter value={people.length} /></span>
            </div>
            <ul className={s.rows}>
              <AnimatePresence initial={false}>
                {people.map((p) => {
                  const body = (
                    <>
                      <img className={cx(s.rowPhoto, p.status === 'idle' && s.idle)} src={p.src ?? v2Avatar(p.name)} alt="" />
                      <span className={s.rowText}>
                        <span className={s.rowName}>{p.name}{p.id === selfId ? ' (you)' : ''}</span>
                        <span className={s.rowDetail}>{p.detail ?? statusText[p.status ?? 'active']}</span>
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
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <span className={s.srOnly} role="status">{message}</span>
    </div>
  )
}

const names = ['Ines Okafor', 'Marc Bell', 'Theo Park', 'Lena Weiss', 'Sam Idris', 'Kai Mori', 'Ana Ruiz']
const cycle: PresenceStatus[] = ['active', 'typing', 'idle']

/** The people shown by the legacy component: a list of names. Joins and leaves are simulated when `simulate` is on. */
export function LivePresence({
  people,
  limit = 4,
  simulate = true,
}: {
  /** Names of the people here now. Leave it out to use a simulated group. */
  people?: string[]
  /** Faces shown before the rest collapse into the +N counter. */
  limit?: number
  /** Whether a sample group joins and leaves on its own. */
  simulate?: boolean
}) {
  const [sim, setSim] = useState(names.slice(0, 3))
  useInterval(() => setSim((cur) => (cur.length >= names.length ? names.slice(0, 2) : names.slice(0, cur.length + 1))), simulate && !people ? 2600 : null)
  const here = people ?? sim
  const list: PresencePerson[] = here.map((name, i) => ({ id: name, name, status: i % 3 === 1 ? 'typing' : i % 3 === 2 ? 'idle' : 'active' }))
  return (
    <div className={s.inline}>
      <PresenceStack people={list} max={limit} />
      <span className={s.muted}>
        <InlineCounter value={here.length} suffix=" online" />
      </span>
    </div>
  )
}

const pool: PresencePerson[] = [
  { id: 'kai', name: 'Kai Mori', status: 'active' },
  { id: 'ana', name: 'Ana Ruiz', status: 'active' },
  { id: 'priya', name: 'Priya Nair', status: 'typing' },
  { id: 'omar', name: 'Omar Haddad', status: 'active' },
  { id: 'elif', name: 'Elif Demir', status: 'idle' },
  { id: 'noa', name: 'Noa Berg', status: 'active' },
]
const start: PresencePerson[] = [
  { id: 'you', name: 'You', status: 'active', detail: 'Editing the roadmap' },
  { id: 'ines', name: 'Ines Okafor', status: 'typing', detail: 'Typing in Milestones' },
  { id: 'theo', name: 'Theo Park', status: 'idle' },
  { id: 'lena', name: 'Lena Weiss', status: 'idle' },
  { id: 'marc', name: 'Marc Bell', status: 'active', detail: 'Reviewing the budget' },
  { id: 'sam', name: 'Sam Idris', status: 'active' },
]

/** The reference state: a document card with a presence stack and four buttons that add, remove and update people. */
export function LivePresenceDemo({ title = 'Q3 launch plan' }: {
  /** Title of the document card. */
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
    <div className={s.demo}>
      <section className={s.card} aria-label={title}>
        <div className={s.cardText}>
          <h3 className={s.cardTitle}>{title}</h3>
          <p className={s.cardNote} role="status">
            You and <InlineCounter value={others} /> {others === 1 ? 'other' : 'others'}
          </p>
        </div>
        <PresenceStack people={people} selfId="you" align="end" />
      </section>
      <div className={s.actions}>
        <button type="button" className={s.action} onClick={join}>
          <UserPlus size={16} aria-hidden="true" />
          Join
        </button>
        <button type="button" className={s.action} onClick={leave}>
          <UserMinus size={16} aria-hidden="true" />
          Leave
        </button>
        <button type="button" className={s.action} onClick={() => rotate()}>
          <RefreshCw size={16} aria-hidden="true" />
          Status
        </button>
        <button type="button" className={s.action} onClick={() => setPaused((v) => !v)}>
          {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
          {paused ? 'Resume' : 'Pause'}
        </button>
      </div>
    </div>
  )
}
