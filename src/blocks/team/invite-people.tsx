'use client'
import { AnimatePresence, LayoutGroup, animate, motion } from 'motion/react'
import { ClipboardList, RotateCcw, Send, X } from 'lucide-react'
import { Fragment, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { Input } from '../../components/inputs/input/input'
import { Select } from '../../components/inputs/select/select'
import { InlineCounter } from '../../components/kit/kit'
import { collapse, fade, popover, shake, transitions } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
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
  /** People already in the workspace. */
  team?: Person[]
  /** Invites that have not been accepted. */
  pending?: Pending[]
  /** People offered as suggestions. */
  directory?: Person[]
  /** Plan limits, smallest first. Moving up picks the next one. */
  plans?: InvitePlan[]
  /** Heading of the card. */
  title?: string
  /** Entries parsed into the first batch before render. Useful for demos and returning to a saved draft. */
  initialBatch?: string
  /** One quiet line under the seat meter. Pass null to hide it. */
  guidance?: ReactNode
}

const roleOptions = inviteRoles.map((r) => ({ value: r, label: r }))

function batchFromText(raw: string, directory: Person[], team: Person[], pending: Pending[], existing: Iterable<string>, startId: number) {
  const chips: Chip[] = []
  const seen = new Set(existing)
  let id = startId
  for (const entry of splitList(raw)) {
    const token = parseToken(entry, directory)
    if (token.kind === 'error') {
      chips.push({ id: id++, text: token.text, role: 'Member', reason: token.reason })
      continue
    }
    const email = token.person.email
    const reason = team.some((t) => t.email === email) ? 'Already in the workspace' : pending.some((x) => x.person.email === email) ? 'Already invited' : seen.has(email) ? 'Listed twice' : ''
    seen.add(email)
    chips.push(reason ? { id: id++, text: entry, role: 'Member', reason } : { id: id++, text: entry, person: token.person, role: 'Member' })
  }
  return { chips, nextId: id }
}

/** Lets an address or event name wrap between its parts instead of mid-word. */
const breakable = (text: string) => text.split(/(?=[@._])|(?<=\/)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)

/** Invite teammates by name, email or a pasted list, with a role for each, a seat meter and a pending list. Sending, resending, revoking and accepting are simulated. */
export function InvitePeople({ team = sampleTeam, pending: initialPending = samplePending, directory = sampleDirectory, plans = invitePlans, title = 'Invite teammates', initialBatch = '', guidance = 'A pending invite holds a seat until it is accepted or revoked.' }: InvitePeopleProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const notice = useRef<HTMLDivElement>(null)
  const [seeded] = useState(() => batchFromText(initialBatch, directory, team, initialPending, [], 1))
  const nextId = useRef(seeded.nextId)
  const later = useTimeout()
  const [text, setText] = useState('')
  const [chips, setChips] = useState<Chip[]>(seeded.chips)
  const [members, setMembers] = useState<Person[]>(team)
  const [pendingList, setPendingList] = useState<Pending[]>(initialPending)
  const [planIndex, setPlanIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const [message, setMessage] = useState('')

  const plan = plans[Math.min(planIndex, plans.length - 1)]
  const valid = chips.filter((c) => c.person)
  const bad = chips.length - valid.length
  const used = members.length + pendingList.length + valid.length
  const over = Math.max(0, used - plan.seats)
  const blockedReason = (p: Person) => (members.some((t) => t.email === p.email) ? 'In the workspace' : pendingList.some((x) => x.person.email === p.email) ? 'Invited' : chips.some((c) => c.person?.email === p.email) ? 'Added' : '')

  const query = text.trim().toLowerCase()
  const suggestions = (query ? directory.filter((p) => p.name.toLowerCase().includes(query) || p.email.includes(query)) : directory.filter((p) => !blockedReason(p))).slice(0, 5)
  const enabled = suggestions.map((p, i) => (blockedReason(p) ? -1 : i)).filter((i) => i >= 0)
  const listOpen = open && suggestions.length > 0
  const activeIndex = enabled.includes(active) ? active : (enabled[0] ?? -1)
  const spring = reduced ? transitions.instant : transitions.layout

  const input = () => root.current?.querySelector<HTMLInputElement>('[role="combobox"]')
  const commit = (raw: string) => {
    if (!splitList(raw).length) return
    const batch = batchFromText(raw, directory, members, pendingList, chips.flatMap((c) => (c.person ? [c.person.email] : [])), nextId.current)
    nextId.current = batch.nextId
    setChips((c) => [...c, ...batch.chips])
    setText('')
    setOpen(false)
    const added = batch.chips.filter((c) => c.person).length
    setMessage(`${added} added, ${batch.chips.length - added} need a fix`)
  }
  const addPerson = (p: Person) => {
    setChips((c) => [...c, { id: nextId.current++, text: p.name, person: p, role: 'Member' }])
    setText('')
    setActive(0)
    setMessage(`${p.name} added`)
  }
  const remove = (chip: Chip) => {
    setChips((c) => c.filter((x) => x.id !== chip.id))
    setMessage(`${chip.person?.name ?? chip.text} removed`)
    input()?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!listOpen) { setOpen(true); return }
      const next = enabled[(enabled.indexOf(activeIndex) + (e.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length]
      if (next !== undefined) setActive(next)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (listOpen && activeIndex >= 0) addPerson(suggestions[activeIndex])
      else commit(text)
    } else if ((e.key === ',' || e.key === ';') && query) {
      e.preventDefault()
      commit(text)
    } else if (e.key === 'Escape') {
      if (listOpen) setOpen(false)
      else setText('')
    }
  }

  const send = () => {
    if (status !== 'idle') return
    if (!valid.length || bad || over) {
      if (!reduced && notice.current && (bad || over)) void animate(notice.current, shake.animate, shake.transition)
      setMessage(bad ? 'Fix or remove the marked entries first' : over ? `${over} over the seat limit` : 'Add at least one person')
      return
    }
    const batch = valid.map((c) => ({ person: c.person as Person, role: c.role, sent: 'Just now' }))
    setStatus('loading')
    later(() => {
      setPendingList((list) => [...batch, ...list])
      setChips([])
      setStatus('success')
      setMessage(`${batch.length} ${batch.length === 1 ? 'invite' : 'invites'} sent`)
      later(() => setStatus('idle'), duration.considered * 4000)
      // One accepted invite, so the flight into the team can be seen.
      later(() => {
        const first = batch[0].person
        setPendingList((list) => list.filter((x) => x.person.email !== first.email))
        setMembers((list) => [...list, first])
        setMessage(`${first.name} joined (simulated)`)
      }, duration.considered * 10000)
    }, duration.considered * 3000)
  }
  const reset = () => {
    setChips(seeded.chips)
    setMembers(team)
    setText('')
    setPendingList(initialPending)
    setPlanIndex(0)
    setStatus('idle')
    setMessage('Back to the starting state')
  }

  const blocked = status === 'idle' && (!valid.length || bad > 0 || over > 0)
  const summaryId = `${uid}-summary`
  const shown = members.slice(-5)
  const portrait = (p: Person, size: 'sm' | 'md' = 'md') => (
    // reuse-ok: an element flying between two places through a shared layout, not a selection marker
    <motion.span className={s.portrait} layoutId={reduced ? undefined : p.email} transition={spring}><Avatar name={p.name} size={size} /></motion.span>
  )
  const scale = Math.max(plan.seats, used)
  const share = (n: number) => `${(n / scale) * 100}%`

  return (
    <LayoutGroup id={uid}>
      <section ref={root} className={s.card} data-house="" aria-labelledby={`${uid}-title`}>
        <header className={s.head}>
          <div className={s.headText}>
            <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
            <p>By name or email. Paste a list to add several.</p>
          </div>
          <div className={s.stack} role="img" aria-label={`${members.length} people in the workspace`}>
            {members.length > shown.length && <span className={s.more}>+{members.length - shown.length}</span>}
            {shown.map((p) => <span key={p.email}>{portrait(p, 'sm')}</span>)}
          </div>
        </header>

        <div className={s.body}>
          <div className={s.field}>
            <Input
              label="Name or email"
              role="combobox"
              aria-expanded={listOpen}
              aria-controls={`${uid}-list`}
              aria-autocomplete="list"
              aria-activedescendant={listOpen && activeIndex >= 0 ? `${uid}-opt-${activeIndex}` : undefined}
              value={text}
              autoComplete="off"
              onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0) }}
              onClick={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={onKeyDown}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text')
                if (/[,;\n]/.test(pasted)) { e.preventDefault(); commit(pasted) }
              }}
            />
            <AnimatePresence>
              {listOpen && (
                <motion.ul id={`${uid}-list`} role="listbox" aria-label="Suggestions" className={s.list} onMouseDown={(e) => e.preventDefault()} {...(reduced ? fade : popover('bottom'))}>
                  {suggestions.map((p, i) => {
                    const why = blockedReason(p)
                    return (
                      <li key={p.email} id={`${uid}-opt-${i}`} role="option" aria-selected={i === activeIndex} aria-disabled={why ? true : undefined} className={s.option} data-active={i === activeIndex ? '' : undefined} onPointerEnter={() => !why && setActive(i)} onClick={() => !why && addPerson(p)}>
                        <Avatar name={p.name} size="sm" />
                        <span className={s.text}><span className={s.name}>{p.name}</span><span className={s.meta}>{breakable(p.email)}</span></span>
                        {why && <span className={s.why}>{why}</span>}
                      </li>
                    )
                  })}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
          <div className={s.hint}>
            <span>Press Enter or comma after each one</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => { commit(sampleList); input()?.focus() }}><ClipboardList size={iconSize.sm} aria-hidden="true" />Sample list</Button>
          </div>

          <ul className={s.batch} aria-label="People to invite">
            <AnimatePresence initial={false}>
              {chips.map((chip) => (
                <motion.li key={chip.id} className={s.entry} {...collapse}>
                  <div className={s.chip} data-error={chip.person ? undefined : ''}>
                    {chip.person ? portrait(chip.person) : <span className={s.unknown} aria-hidden="true">?</span>}
                    <span className={s.text}>
                      <span className={s.name}>{chip.person?.name ?? chip.text}</span>
                      {chip.person ? <span className={s.meta}>{breakable(chip.person.email)}</span> : <span className={s.reason}>{chip.reason}</span>}
                    </span>
                    {chip.person ? (
                      <span className={s.role}>
                        <Select label={`Role for ${chip.person.name}`} variant="inline" options={roleOptions} value={chip.role} onValueChange={(role) => setChips((c) => c.map((x) => (x.id === chip.id ? { ...x, role: role as InviteRole } : x)))} />
                      </span>
                    ) : (
                      <Button type="button" variant="ghost" size="sm" className={s.role} aria-label={`Edit ${chip.text}`} onClick={() => { setText(chip.text); setChips((c) => c.filter((x) => x.id !== chip.id)); input()?.focus() }}>Edit</Button>
                    )}
                    <Button type="button" variant="ghost" size="sm" iconOnly className={s.remove} aria-label={`Remove ${chip.person?.name ?? chip.text}`} onClick={() => remove(chip)}><X size={iconSize.md} aria-hidden="true" /></Button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <div className={s.seats} id={summaryId}>
            <p className={s.seatLine}>
              <span><strong><InlineCounter value={used} /></strong> of {plan.seats} seats</span>
              <span className={s.plan}>{plan.name} plan</span>
            </p>
            <div className={s.meter} role="meter" aria-label="Seats used" aria-valuemin={0} aria-valuemax={plan.seats} aria-valuenow={Math.min(used, plan.seats)} aria-valuetext={`${used} of ${plan.seats} seats${over ? `, ${over} over the limit` : ''}`} data-over={over ? '' : undefined}>
              {([['members', members.length], ['pending', pendingList.length], ['new', valid.length]] as const).map(([kind, n]) => (
                <motion.span key={kind} className={s.segment} data-kind={kind} initial={false} animate={{ width: share(n) }} transition={spring} />
              ))}
            </div>
            <ul className={s.legend}>
              <li data-kind="members">{members.length} members</li>
              <li data-kind="pending">{pendingList.length} pending</li>
              <li data-kind="new">{valid.length} new</li>
            </ul>
            <AnimatePresence initial={false}>
              {(over > 0 || bad > 0) && (
                <motion.div key="notice" className={s.noticeWrap} {...collapse}>
                  <div ref={notice} className={s.notice}>
                    <span>{bad > 0 ? `${bad} ${bad === 1 ? 'entry needs' : 'entries need'} a fix before sending.` : `${over} over the ${plan.name} limit.`}</span>
                    {!bad && planIndex < plans.length - 1 && <Button type="button" variant="secondary" size="sm" onClick={() => { setPlanIndex(planIndex + 1); setMessage(`Switched to ${plans[planIndex + 1].name}`) }}>Switch to {plans[planIndex + 1].name}</Button>}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {guidance && <p className={s.guidance}>{guidance}</p>}
          </div>

          <div className={s.actions}>
            <Button type="button" variant="ghost" iconOnly aria-label="Reset" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
            <Button type="button" className={s.send} status={status} successLabel="Sent" data-blocked={blocked ? '' : undefined} aria-disabled={blocked || undefined} aria-describedby={summaryId} onClick={send}>
              <Send size={iconSize.md} aria-hidden="true" />
              {valid.length > 1 ? `Send ${valid.length} invites` : 'Send invite'}
            </Button>
          </div>
        </div>

        <section className={s.pending} aria-labelledby={`${uid}-wait`}>
          <h4 id={`${uid}-wait`}>Pending <span>{pendingList.length}</span></h4>
          <ul aria-label="Invites waiting">
            <AnimatePresence initial={false}>
              {pendingList.map((p) => (
                <motion.li key={p.person.email} className={s.entry} {...collapse}>
                  <div className={s.row}>
                    {portrait(p.person)}
                    <span className={s.text}><span className={s.name}>{p.person.name}</span><span className={s.meta}>{p.role}, {breakable(p.person.email)}</span></span>
                    <span className={s.sent}><Badge tone={p.sent === 'Just now' ? 'success' : 'warning'}>{p.sent === 'Just now' ? 'Sent just now' : `Sent ${p.sent}`}</Badge></span>
                    <Button type="button" variant="ghost" size="sm" className={s.resend} disabled={p.sent === 'Just now'} aria-label={`Resend invite to ${p.person.name}`} onClick={() => { setPendingList((list) => list.map((x) => (x === p ? { ...x, sent: 'Just now' } : x))); setMessage(`Invite to ${p.person.name} sent again`) }}>Resend</Button>
                    <Button type="button" variant="ghost" size="sm" iconOnly className={s.remove} aria-label={`Revoke invite for ${p.person.name}`} onClick={() => { setPendingList((list) => list.filter((x) => x !== p)); setMessage(`Invite to ${p.person.name} revoked`); root.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }) }}><X size={iconSize.md} aria-hidden="true" /></Button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {pendingList.length === 0 && <p className={s.empty}>No invites are waiting.</p>}
        </section>
        <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
      </section>
    </LayoutGroup>
  )
}

/** A draft of two people shows the roles and seat meter at once. Sending stays inside the preview. */
export function InvitePeopleDemo() {
  return (
    <div className={s.demo}>
      <InvitePeople initialBatch="Lena Ortiz, pavel.dumont@northline.example" />
      <p>Sample data. Invites are simulated and no email is sent.</p>
    </div>
  )
}

export default InvitePeople
