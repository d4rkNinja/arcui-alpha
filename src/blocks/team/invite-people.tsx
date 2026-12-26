'use client'
import { AnimatePresence, LayoutGroup, animate, motion } from 'motion/react'
import { ChevronDown, ClipboardList, RotateCcw, Send, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { fade, pop, transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import {
  inviteRoles, invitePlans, parseToken, sampleDirectory, samplePending, sampleList, sampleTeam, splitList,
  type InvitePlan, type InviteRole, type Person,
} from './invite-people-data'
import s from './invite-people.module.css'

export function parseInvites(text: string, existing: string[] = []) {
  const all = text.split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter(Boolean)
  const valid = [...new Set(all.filter((v) => /^\S+@\S+\.\S+$/.test(v)))].filter((v) => !existing.includes(v))
  return { valid, invalid: all.filter((v) => !/^\S+@\S+\.\S+$/.test(v)) }
}

type Chip = { id: number; text: string; person?: Person; role: InviteRole; reason?: string }
export type Pending = { person: Person; role: InviteRole; sent: string }

export interface InvitePeopleProps {
  /** People already on the workspace. */
  team?: Person[]
  /** Invites that have not been accepted. */
  pending?: Pending[]
  /** People offered as suggestions. */
  directory?: Person[]
  /** Plan limits, smallest first. Upgrade moves to the next one. */
  plans?: InvitePlan[]
  /** Heading of the card. */
  title?: string
}

/** Invite teammates by name or email with a role for each, pasted lists, a seat meter and a pending list. Sending, resending and revoking are simulated. */
export function InvitePeople({ team = sampleTeam, pending: initialPending = samplePending, directory = sampleDirectory, plans = invitePlans, title = 'Invite teammates' }: InvitePeopleProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const input = useRef<HTMLInputElement>(null)
  const noticeScope = useRef<HTMLParagraphElement>(null)
  const nextId = useRef(1)
  const later = useTimeout()
  const [text, setText] = useState('')
  const [chips, setChips] = useState<Chip[]>([])
  const [pendingList, setPendingList] = useState<Pending[]>(initialPending)
  const [planIndex, setPlanIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [armed, setArmed] = useState<number | null>(null)
  const [sending, setSending] = useState(false)
  const [shakeKey, setShakeKey] = useState(0)
  const [message, setMessage] = useState('')

  const plan = plans[Math.min(planIndex, plans.length - 1)]
  const valid = chips.filter((c) => c.person)
  const bad = chips.filter((c) => !c.person)
  const members = team.length
  const used = members + pendingList.length + valid.length
  const over = Math.max(0, used - plan.seats)
  const blockedReason = (p: Person) => (team.some((t) => t.email === p.email) ? 'On the team' : pendingList.some((x) => x.person.email === p.email) ? 'Invited' : chips.some((c) => c.person?.email === p.email) ? 'Added' : '')

  const query = text.trim().toLowerCase()
  const suggestions = query ? directory.filter((p) => p.name.toLowerCase().includes(query) || p.email.includes(query)).slice(0, 5) : directory.filter((p) => !blockedReason(p)).slice(0, 5)
  const enabled = suggestions.map((p, i) => (blockedReason(p) ? -1 : i)).filter((i) => i >= 0)
  const listOpen = open && suggestions.length > 0
  const activeIndex = enabled.includes(active) ? active : (enabled[0] ?? -1)

  const say = (value: string) => setMessage(value)

  const commit = (raw: string) => {
    const entries = splitList(raw)
    if (!entries.length) return false
    const added: Chip[] = []
    const seen = new Set(chips.map((c) => c.person?.email))
    for (const entry of entries) {
      const token = parseToken(entry, directory)
      if (token.kind === 'error') {
        added.push({ id: nextId.current++, text: token.text, role: 'Member', reason: token.reason })
        continue
      }
      const email = token.person.email
      const reason = team.some((t) => t.email === email) ? 'Already on the team' : pendingList.some((x) => x.person.email === email) ? 'Already invited' : seen.has(email) ? 'Added twice' : ''
      seen.add(email)
      added.push(reason ? { id: nextId.current++, text: entry, role: 'Member', reason } : { id: nextId.current++, text: entry, person: token.person, role: 'Member' })
    }
    setChips((c) => [...c, ...added])
    say(`${added.filter((c) => c.person).length} added, ${added.filter((c) => !c.person).length} need attention`)
    return true
  }
  const addPerson = (p: Person) => {
    setChips((c) => [...c, { id: nextId.current++, text: p.name, person: p, role: 'Member' }])
    setText('')
    setActive(0)
    say(`${p.name} added`)
  }
  const removeChip = (chip: Chip) => {
    setChips((c) => c.filter((x) => x.id !== chip.id))
    say(`${chip.person?.name ?? chip.text} removed`)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!listOpen) { setOpen(true); return }
      const pos = enabled.indexOf(activeIndex)
      const next = enabled[(pos + (e.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length]
      if (next !== undefined) setActive(next)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (listOpen && activeIndex >= 0 && suggestions[activeIndex]) {
        addPerson(suggestions[activeIndex])
      } else if (text.trim()) {
        commit(text)
        setText('')
      }
    } else if (e.key === ',' || e.key === ';') {
      if (text.trim()) {
        e.preventDefault()
        commit(text)
        setText('')
      }
    } else if (e.key === 'Backspace' && !text) {
      const last = chips[chips.length - 1]
      if (!last) return
      if (armed === last.id) { removeChip(last); setArmed(null) } else setArmed(last.id)
    } else if (e.key === 'Escape') {
      if (listOpen) setOpen(false)
      else setText('')
    }
  }

  const send = () => {
    if (sending) return
    if (!valid.length || bad.length || over) {
      if (!reduced) {
        setShakeKey((n) => n + 1)
        if (over && noticeScope.current) void animate(noticeScope.current, { x: [0, -6, 6, -4, 4, 0] }, { duration: duration.considered, ease: easing.standard })
      }
      say(bad.length ? 'Fix the highlighted entries first' : over ? `${over} seats over the limit` : 'Add at least one person')
      return
    }
    setSending(true)
    later(() => {
      const count = valid.length
      setPendingList((list) => [...list, ...valid.map((c) => ({ person: c.person as Person, role: c.role, sent: 'Sent just now' }))])
      setChips([])
      setSending(false)
      say(`${count} invites sent`)
    }, 900)
  }
  const reset = () => {
    setChips([])
    setText('')
    setPendingList(initialPending)
    setPlanIndex(0)
    setSending(false)
    setArmed(null)
    say('Reset')
  }
  const resend = (p: Pending) => {
    setPendingList((list) => list.map((x) => (x === p ? { ...x, sent: 'Sent just now' } : x)))
    say(`Invite to ${p.person.name} sent again`)
  }
  const revoke = (p: Pending) => {
    setPendingList((list) => list.filter((x) => x !== p))
    say(`Invite to ${p.person.name} revoked`)
  }

  const total = plan.seats
  const share = (n: number) => Math.min(1, n / total)
  const blockedSend = !valid.length || bad.length > 0 || over > 0
  const summaryId = `${uid}-summary`

  return (
    <LayoutGroup id={uid}>
      <section className={s.card} aria-labelledby={`${uid}-title`}>
        <header className={s.head}>
          <div>
            <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
            <p className={s.sub}>Invite by name or email</p>
          </div>
          <ul className={s.stack} aria-label="Current members">
            {team.map((p) => <li key={p.email}><img className={s.stackAvatar} src={v2Avatar(p.name)} alt="" title={p.name} /></li>)}
          </ul>
        </header>

        <div className={s.field} data-open={listOpen ? '' : undefined} onClick={() => input.current?.focus()}>
          <AnimatePresence initial={false}>
            {chips.map((chip) => (
              <motion.span
                key={`${chip.id}-${chip.person ? 'ok' : shakeKey}`}
                className={s.chip}
                data-error={chip.person ? undefined : ''}
                data-armed={armed === chip.id ? '' : undefined}
                {...(reduced ? fade : pop)}
                animate={!chip.person && shakeKey && !reduced ? { opacity: 1, scale: 1, x: [0, -6, 6, -4, 4, 0] } : pop.animate}
              >
                {chip.person ? (
                  <>
                    <motion.img layoutId={`av-${chip.person.email}`} transition={reduced ? { duration: 0 } : transitions.layout} className={s.chipAvatar} src={v2Avatar(chip.person.name)} alt="" />
                    <span className={s.chipName}>{chip.person.name}</span>
                    <RoleMenu value={chip.role} label={`Role for ${chip.person.name}`} onChange={(role) => setChips((c) => c.map((x) => (x.id === chip.id ? { ...x, role } : x)))} compact />
                  </>
                ) : (
                  <button type="button" className={s.chipText} aria-label={`${chip.text}. ${chip.reason}. Edit`} onClick={(e) => { e.stopPropagation(); setText(chip.text); setChips((c) => c.filter((x) => x.id !== chip.id)); input.current?.focus() }}>
                    {chip.text}
                  </button>
                )}
                <button type="button" className={s.chipRemove} aria-label={`Remove ${chip.person?.name ?? chip.text}`} onClick={(e) => { e.stopPropagation(); removeChip(chip) }}><X size={12} aria-hidden="true" /></button>
              </motion.span>
            ))}
          </AnimatePresence>
          <input
            ref={input}
            className={s.input}
            role="combobox"
            aria-label="Name or email"
            aria-expanded={listOpen}
            aria-controls={`${uid}-list`}
            aria-autocomplete="list"
            aria-activedescendant={listOpen && activeIndex >= 0 ? `${uid}-opt-${activeIndex}` : undefined}
            placeholder={chips.length ? '' : 'Name or email'}
            value={text}
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); setOpen(true); setArmed(null); setActive(0) }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text')
              if (/[,;\n]/.test(pasted)) { e.preventDefault(); commit(pasted) }
            }}
          />
          <AnimatePresence>
            {listOpen && (
              <motion.ul id={`${uid}-list`} role="listbox" aria-label="Suggestions" className={s.list} onMouseDown={(e) => e.preventDefault()} {...(reduced ? fade : pop)}>
                {suggestions.map((p, i) => {
                  const blocked = blockedReason(p)
                  return (
                    <li key={p.email} id={`${uid}-opt-${i}`} role="option" aria-selected={i === activeIndex} aria-disabled={blocked ? true : undefined} className={s.option} data-active={i === activeIndex ? '' : undefined} onMouseEnter={() => !blocked && setActive(i)} onClick={() => !blocked && addPerson(p)}>
                      <motion.img layoutId={blocked ? undefined : `av-${p.email}`} className={s.optionAvatar} src={v2Avatar(p.name)} alt="" />
                      <span className={s.optionName}>{p.name}</span>
                      <span className={s.optionEmail}>{blocked || p.email}</span>
                    </li>
                  )
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        <div className={s.hint}>
          <span>Separate with commas</span>
          <button type="button" className={s.sample} onClick={() => { commit(sampleList); input.current?.focus() }}><ClipboardList size={14} aria-hidden="true" />Sample list</button>
        </div>

        <AnimatePresence initial={false}>
          {bad.length > 0 && (
            <motion.ul className={s.errors} aria-label="Entries to fix" {...(reduced ? fade : pop)}>
              {bad.map((c) => <li key={c.id}><strong>{c.text}</strong> {c.reason}</li>)}
            </motion.ul>
          )}
        </AnimatePresence>

        <div className={s.seatRow} id={summaryId}>
          <span className={s.seatText}><strong className={s.used}><InlineCounter value={used} /></strong> of {plan.seats} seats</span>
          <span className={s.planName}>{plan.name} plan</span>
        </div>
        <div className={s.track} role="meter" aria-label="Seats" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(used, total)} aria-valuetext={over ? `${used} of ${total} seats, ${over} over the limit` : `${used} of ${total} seats`}>
          {[
            { key: 'new', n: used, tone: over ? 'danger' : 'success' },
            { key: 'pending', n: members + pendingList.length, tone: 'pending' },
            { key: 'members', n: members, tone: 'member' },
          ].map((seg) => (
            <motion.span key={seg.key} className={s.bar} data-tone={seg.tone} initial={false} animate={{ scaleX: share(seg.n) }} transition={reduced ? { duration: 0 } : transitions.spring} />
          ))}
        </div>
        <ul className={s.legend}>
          <li><i data-tone="member" />{members} members</li>
          <li><i data-tone="pending" />{pendingList.length} pending</li>
          <li><i data-tone="new" />{valid.length} new</li>
        </ul>

        <AnimatePresence initial={false}>
          {over > 0 && (
            <motion.p ref={noticeScope} className={s.over} role="alert" {...(reduced ? fade : pop)}>
              <span>{over} over the {plan.name} limit.</span>
              {planIndex < plans.length - 1 && <button type="button" className={s.upgrade} onClick={() => { setPlanIndex(planIndex + 1); say(`Upgraded to ${plans[planIndex + 1].name}`) }}>Upgrade to {plans[planIndex + 1].name}</button>}
            </motion.p>
          )}
        </AnimatePresence>

        <div className={s.actions}>
          <button type="button" className={s.reset} aria-label="Reset" onClick={reset}><RotateCcw size={16} aria-hidden="true" /></button>
          <Button
            className={s.send}
            data-blocked={blockedSend ? '' : undefined}
            aria-disabled={blockedSend || undefined}
            aria-describedby={summaryId}
            loading={sending}
            onClick={send}
          >
            <Send size={14} aria-hidden="true" />
            {sending ? 'Sending' : valid.length > 1 ? `Send ${valid.length} invites` : 'Send invites'}
          </Button>
        </div>

        <div className={s.pending}>
          <h4 className={s.pendingTitle}>Pending <span className={s.pendingCount}>{pendingList.length}</span></h4>
          <ul className={s.rows} aria-label="Pending invites">
            <AnimatePresence initial={false} mode="popLayout">
              {pendingList.map((p) => (
                <motion.li key={p.person.email} className={s.row} layout="position" {...(reduced ? fade : pop)} transition={reduced ? { duration: 0 } : transitions.layout}>
                  <motion.img layoutId={`av-${p.person.email}`} transition={reduced ? { duration: 0 } : transitions.layout} className={s.rowAvatar} src={v2Avatar(p.person.name)} alt="" />
                  <div className={s.rowText}>
                    <span className={s.rowName}>{p.person.name}</span>
                    <span className={s.rowMeta}>{p.role} · {p.person.email}</span>
                  </div>
                  <span className={s.sent} key={p.sent}>{p.sent}</span>
                  <button type="button" className={s.resend} onClick={() => resend(p)} aria-label={`Resend invite to ${p.person.name}`}>Resend</button>
                  <button type="button" className={s.revoke} onClick={() => revoke(p)} aria-label={`Revoke invite for ${p.person.name}`}><X size={16} aria-hidden="true" /></button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {pendingList.length === 0 && <p className={s.empty}>No pending invites.</p>}
        </div>
        <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
      </section>
    </LayoutGroup>
  )
}


/** Role picker for one person: a menu of radio items. */
function RoleMenu({ value, onChange, label, compact }: { value: InviteRole; onChange: (role: InviteRole) => void; label: string; compact?: boolean }) {
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return undefined
    const close = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  useEffect(() => {
    if (open) wrap.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [open])
  const items = () => [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') list[(at + 1) % list.length]?.focus()
    else if (e.key === 'ArrowUp') list[(at - 1 + list.length) % list.length]?.focus()
    else if (e.key === 'Home') list[0]?.focus()
    else if (e.key === 'End') list[list.length - 1]?.focus()
    else if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() }
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <span ref={wrap} className={s.role} data-compact={compact ? '' : undefined}>
      <button ref={trigger} type="button" className={s.roleButton} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`${label}: ${value}`} onClick={(e) => { e.stopPropagation(); setOpen(!open) }} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } }}>
        {value}<ChevronDown size={12} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div id={id} role="menu" aria-label={label} className={s.menu} onKeyDown={onMenuKey} {...pop}>
            {inviteRoles.map((r) => (
              <button key={r} type="button" role="menuitemradio" aria-checked={r === value} className={s.menuItem} onClick={(e) => { e.stopPropagation(); onChange(r); setOpen(false); trigger.current?.focus() }}>{r}</button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  )
}

export default InvitePeople
