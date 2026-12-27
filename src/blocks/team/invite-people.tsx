'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, LayoutGroup, animate, motion } from 'motion/react'
import { ClipboardList, Pencil, RotateCcw, Send, X } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { enter, fade, pop, shake, transitions } from '../../design-system/motion/presets'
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
  /** People already on the workshop crew. */
  team?: Person[]
  /** Invites that have not been accepted. */
  pending?: Pending[]
  /** People offered as suggestions. */
  directory?: Person[]
  /** Plan limits, smallest first. Moving up picks the next one. */
  plans?: InvitePlan[]
  /** Heading of the panel. */
  title?: string
}

/** Adds people to a crew by name or email, with a role for each. A two column ledger: the form and the queue on the left, seats, the crew and waiting invites on the right. Sending, resending and revoking are simulated. */
export function InvitePeople({ team = sampleTeam, pending: initialPending = samplePending, directory = sampleDirectory, plans = invitePlans, title = 'Add to the crew' }: InvitePeopleProps) {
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
  const blockedReason = (p: Person) => (team.some((t) => t.email === p.email) ? 'On the crew' : pendingList.some((x) => x.person.email === p.email) ? 'Invited' : chips.some((c) => c.person?.email === p.email) ? 'Queued' : '')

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
      const reason = team.some((t) => t.email === email) ? 'Already on the crew' : pendingList.some((x) => x.person.email === email) ? 'Already invited' : seen.has(email) ? 'Listed twice' : ''
      seen.add(email)
      added.push(reason ? { id: nextId.current++, text: entry, role: 'Member', reason } : { id: nextId.current++, text: entry, person: token.person, role: 'Member' })
    }
    setChips((c) => [...c, ...added])
    say(`${added.filter((c) => c.person).length} queued, ${added.filter((c) => !c.person).length} need a fix`)
    return true
  }
  const addPerson = (p: Person) => {
    setChips((c) => [...c, { id: nextId.current++, text: p.name, person: p, role: 'Member' }])
    setText('')
    setActive(0)
    say(`${p.name} queued`)
  }
  const removeChip = (chip: Chip) => {
    setChips((c) => c.filter((x) => x.id !== chip.id))
    say(`${chip.person?.name ?? chip.text} taken off the queue`)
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
        if (over && noticeScope.current) void animate(noticeScope.current, shake.animate, shake.transition)
      }
      say(bad.length ? 'Fix the marked entries first' : over ? `${over} seats over the limit` : 'Queue at least one person')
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
    say('Back to the starting state')
  }
  const resend = (p: Pending) => {
    setPendingList((list) => list.map((x) => (x === p ? { ...x, sent: 'Sent just now' } : x)))
    say(`Invite to ${p.person.name} sent again`)
  }
  const revoke = (p: Pending) => {
    setPendingList((list) => list.filter((x) => x !== p))
    say(`Invite to ${p.person.name} withdrawn`)
  }

  const total = plan.seats
  const room = Math.max(0, total - used)
  const blockedSend = !valid.length || bad.length > 0 || over > 0
  const summaryId = `${uid}-summary`
  const spring = reduced ? transitions.instant : transitions.layout

  return (
    <LayoutGroup id={uid}>
      <section className={s.card} data-house="" aria-labelledby={`${uid}-title`}>
        <header className={s.head}>
          <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
          <div className={s.headActions}>
            <Button type="button" variant="ghost" size="sm" iconOnly className={s.reset} aria-label="Reset" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
            <Button
              className={s.send}
              data-blocked={blockedSend ? '' : undefined}
              aria-disabled={blockedSend || undefined}
              aria-describedby={summaryId}
              loading={sending}
              onClick={send}
            >
              <Send size={iconSize.sm} aria-hidden="true" />
              {sending ? 'Sending' : valid.length > 1 ? `Send ${valid.length} invites` : 'Send invite'}
            </Button>
          </div>
        </header>

        <div className={s.cols}>
          <div className={s.form}>
            <p className={s.sub}>Type a name or an address. Paste a whole list and each entry joins the batch below.</p>
            <div className={s.field} data-open={listOpen ? '' : undefined} onClick={() => input.current?.focus()}>
              <input
                ref={input}
                className={s.input}
                role="combobox"
                aria-label="Name or address"
                aria-expanded={listOpen}
                aria-controls={`${uid}-list`}
                aria-autocomplete="list"
                aria-activedescendant={listOpen && activeIndex >= 0 ? `${uid}-opt-${activeIndex}` : undefined}
                placeholder="Name or address"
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
              <span>Enter, comma or semicolon ends an entry</span>
              <Button type="button" variant="ghost" size="sm" className={s.sample} onClick={() => { commit(sampleList); input.current?.focus() }}><ClipboardList size={iconSize.sm} aria-hidden="true" />Try an example batch</Button>
            </div>

            <section className={s.panel} aria-labelledby={`${uid}-queue`}>
              <h4 id={`${uid}-queue`} className={s.panelHead}>This batch <span className={s.count}>{chips.length}</span></h4>
              <ul className={s.queue} aria-label="Queue">
                <AnimatePresence initial={false} mode="popLayout">
                  {chips.map((chip) => (
                    <motion.li
                      key={`${chip.id}-${chip.person ? 'ok' : shakeKey}`}
                      className={s.qrow}
                      data-error={chip.person ? undefined : ''}
                      data-armed={armed === chip.id ? '' : undefined}
                      layout="position"
                      {...(reduced ? fade : enter)}
                      animate={!chip.person && shakeKey && !reduced ? { opacity: 1, y: 0, x: shake.animate.x } : enter.animate}
                      transition={spring}
                    >
                      {chip.person ? (
                        <>
                          <motion.img layoutId={`av-${chip.person.email}`} transition={spring} className={s.qAvatar} src={v2Avatar(chip.person.name)} alt="" />
                          <span className={s.qText}>
                            <span className={s.qName}>{chip.person.name}</span>
                            <span className={s.qMeta}>{chip.person.email}</span>
                          </span>
                          <RoleChoice value={chip.role} name={`${uid}-role-${chip.id}`} label={`Role for ${chip.person.name}`} onChange={(role) => setChips((c) => c.map((x) => (x.id === chip.id ? { ...x, role } : x)))} />
                        </>
                      ) : (
                        <>
                          <span className={s.qText}>
                            <span className={s.qName}>{chip.text}</span>
                            <span className={s.qReason}>{chip.reason}</span>
                          </span>
                          <Button type="button" variant="ghost" size="xs" className={s.edit} aria-label={`${chip.text}. ${chip.reason}. Edit`} onClick={() => { setText(chip.text); setChips((c) => c.filter((x) => x.id !== chip.id)); input.current?.focus() }}><Pencil size={iconSize.sm} aria-hidden="true" />Edit</Button>
                        </>
                      )}
                      <Button type="button" variant="ghost" size="xs" iconOnly className={s.qRemove} aria-label={`Remove ${chip.person?.name ?? chip.text}`} onClick={() => removeChip(chip)}><X size={iconSize.sm} aria-hidden="true" /></Button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {chips.length === 0 && <p className={s.empty}>The batch is empty. Choose a suggestion or type a name above.</p>}
            </section>
          </div>

          <div className={s.side}>
            <section className={s.panel} aria-labelledby={`${uid}-seats`}>
              <h4 id={`${uid}-seats`} className={s.panelHead}>Seat ledger <span className={s.count}>{plan.name}, {plan.seats} seats</span></h4>
              <div className={s.seatBody} id={summaryId}>
                <dl className={s.ledger} aria-label="Seat ledger">
                  <div className={s.ledgerRow}><dt>Seated</dt><dd><InlineCounter value={members} /></dd></div>
                  <div className={s.ledgerRow}><dt>Invites out</dt><dd><InlineCounter value={pendingList.length} /></dd></div>
                  <div className={s.ledgerRow}><dt>In this batch</dt><dd><InlineCounter value={valid.length} /></dd></div>
                  <div className={s.ledgerRow} data-total data-over={over ? '' : undefined}>
                    <dt>{over ? 'Over by' : 'Seats free'}</dt>
                    <dd><InlineCounter value={over || room} /></dd>
                  </div>
                </dl>
                <p className={s.seatText}>{used} of {plan.seats} seats claimed once the batch goes out.</p>
                <AnimatePresence initial={false}>
                  {over > 0 && (
                    <motion.p ref={noticeScope} className={s.over} role="alert" {...(reduced ? fade : pop)}>
                      <span>Batch is {over} over the {plan.name} limit.</span>
                      {planIndex < plans.length - 1 && <Button type="button" variant="soft" size="sm" className={s.upgrade} onClick={() => { setPlanIndex(planIndex + 1); say(`Switched to ${plans[planIndex + 1].name}`) }}>Switch to {plans[planIndex + 1].name}</Button>}
                    </motion.p>
                  )}
                </AnimatePresence>
                <AnimatePresence initial={false}>
                  {bad.length > 0 && (
                    <motion.p className={s.errors} role="status" {...(reduced ? fade : pop)}>
                      {bad.length} {bad.length === 1 ? 'entry needs' : 'entries need'} a fix before sending.
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            </section>

            <section className={s.panel} aria-labelledby={`${uid}-crew`}>
              <h4 id={`${uid}-crew`} className={s.panelHead}>On the crew <span className={s.count}>{members}</span></h4>
              <ul className={s.crew} aria-label="Current crew">
                {team.map((p) => (
                  <li key={p.email} className={s.crewRow}>
                    <img className={s.crewAvatar} src={v2Avatar(p.name)} alt="" />
                    <span className={s.crewName}>{p.name}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className={s.panel} aria-labelledby={`${uid}-wait`}>
              <h4 id={`${uid}-wait`} className={s.panelHead}>Invites out <span className={s.count}>{pendingList.length}</span></h4>
              <ul className={s.rows} aria-label="Invites waiting">
                <AnimatePresence initial={false} mode="popLayout">
                  {pendingList.map((p) => (
                    <motion.li key={p.person.email} className={s.row} layout="position" {...(reduced ? fade : pop)} transition={spring}>
                      <motion.img layoutId={`av-${p.person.email}`} transition={spring} className={s.rowAvatar} src={v2Avatar(p.person.name)} alt="" />
                      <div className={s.rowText}>
                        <span className={s.rowName}>{p.person.name}</span>
                        <span className={s.rowMeta}>{p.role}, {p.person.email}</span>
                        <span className={s.sent} key={p.sent}>{p.sent}</span>
                        <span className={s.rowActions}>
                          <Button type="button" variant="ghost" size="xs" className={s.resend} onClick={() => resend(p)} aria-label={`Nudge ${p.person.name}`}>Nudge</Button>
                          <Button type="button" variant="ghost" size="xs" className={s.revoke} onClick={() => revoke(p)} aria-label={`Cancel invite for ${p.person.name}`}>Cancel invite</Button>
                        </span>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {pendingList.length === 0 && <p className={s.empty}>Nothing is outstanding.</p>}
            </section>
          </div>
        </div>
        <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
      </section>
    </LayoutGroup>
  )
}

/** Role picker for one person: three radio buttons shown inline, so the choice is always visible. */
function RoleChoice({ value, onChange, label, name }: { value: InviteRole; onChange: (role: InviteRole) => void; label: string; name: string }) {
  return (
    <fieldset className={s.roles}>
      <legend className={s.srOnly}>{label}</legend>
      {inviteRoles.map((r) => (
        <label key={r} className={s.roleOption}>
          <input type="radio" name={name} value={r} checked={r === value} onChange={() => onChange(r)} />
          <span>{r}</span>
        </label>
      ))}
    </fieldset>
  )
}

export default InvitePeople
