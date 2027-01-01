'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Crown, UserX, X } from 'lucide-react'
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { InputGroup, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { Select } from '../../components/inputs/select/select'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { collapse, enter, pop, transitions } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import s from './team-members.module.css'

type Role = 'Admin' | 'Member' | 'Viewer'
interface Member { email: string; name: string; role: Role | 'Owner'; active: string; online?: boolean; you?: boolean }
interface Invite { email: string; role: Role; sent: string }

const roles: Role[] = ['Admin', 'Member', 'Viewer']
const people: Member[] = [
  { email: 'mina@northline.example', name: 'Mina Rahal', role: 'Owner', active: 'Active now', online: true, you: true },
  { email: 'theo@northline.example', name: 'Theo Watts', role: 'Admin', active: 'Active now', online: true },
  { email: 'june@northline.example', name: 'June Park', role: 'Member', active: '2 hours ago' },
  { email: 'ravi@northline.example', name: 'Ravi Menon', role: 'Member', active: 'Yesterday' },
  { email: 'priya@northline.example', name: 'Priya Shah', role: 'Viewer', active: '14 May' },
]
const pendingSeed: Invite[] = [
  { email: 'lena.ortiz@northline.example', role: 'Member', sent: '12 May' },
  { email: 'sam@harborline.example', role: 'Viewer', sent: '9 May' },
]
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const roleOptions = roles.map((r) => ({ value: r, label: r }))

/** A workspace members page: typed or pasted addresses become chips that move into pending invites as the seat count rolls, above a searchable member list with roles. Sample data; invites are simulated. */
export function TeamMembers({ seats = 12 }: {
  /** Seats on the plan. */
  seats?: number
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const sendTimer = useTimeout()
  const [members, setMembers] = useState<Member[]>(people)
  const [pending, setPending] = useState<Invite[]>(pendingSeed)
  const [chips, setChips] = useState<string[]>([])
  const [text, setText] = useState('')
  const [role, setRole] = useState<Role>('Member')
  const [query, setQuery] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [resent, setResent] = useState<string | null>(null)
  const [sending, setSending] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const inviteField = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)

  const used = members.length + pending.length
  const share = (n: number) => Math.min(1, n / Math.max(1, seats))
  const q = query.trim().toLowerCase()
  const shown = members.filter((m) => !q || m.name.toLowerCase().includes(q) || m.email.includes(q))
  const spring = reduced ? transitions.instant : transitions.layout
  const full = used + chips.length >= seats

  const take = (raw: string) => {
    const next: string[] = []
    let message = ''
    for (const p of raw.split(/[\s,;]+/).map((part) => part.trim().toLowerCase()).filter(Boolean)) {
      if (!emailPattern.test(p)) { message = `${p} is not a valid email address.`; continue }
      if (chips.includes(p) || next.includes(p) || members.some((m) => m.email === p) || pending.some((x) => x.email === p)) { message = `${p} is already a member or invited.`; continue }
      if (used + chips.length + next.length >= seats) { message = `All ${seats} seats are taken. Remove someone or add seats.`; break }
      next.push(p)
    }
    setError(message)
    return next
  }
  const commit = (raw = text) => {
    const next = take(raw)
    if (next.length) { setChips((c) => [...c, ...next]); setText('') }
  }
  const submit = () => {
    const extra = text.trim() ? take(text) : []
    const all = [...chips, ...extra]
    if (!all.length || sending === 'loading') return
    setSending('loading')
    setError('')
    sendTimer(() => {
      setPending((current) => [...all.map((email) => ({ email, role, sent: 'today' })), ...current])
      setChips([])
      setText('')
      setSending('success')
      setStatus(`${all.length === 1 ? 'Invite' : `${all.length} invites`} sent (simulated).`)
      sendTimer(() => setSending('idle'), 1400)
    }, 700)
  }
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (text.trim()) commit()
      else submit()
    } else if ((e.key === ',' || e.key === ';' || e.key === ' ') && text.trim()) {
      e.preventDefault()
      commit()
    } else if (e.key === 'Backspace' && !text && chips.length) setChips((c) => c.slice(0, -1))
  }
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const data = e.clipboardData.getData('text')
    if (/[\s,;]/.test(data.trim())) { e.preventDefault(); commit(data) }
  }
  const cancelRemove = (email: string) => {
    setRemoving(null)
    window.requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-remove="${email}"]`)?.focus())
  }
  const trail = reduced ? { initial: false as const, exit: { opacity: 0, transition: transitions.instant } } : enter
  const remove = (m: Member, row: Element | null | undefined) => {
    // Keep the keyboard in the list: move to the neighbouring row's remove button.
    const neighbour = row?.nextElementSibling ?? row?.previousElementSibling
    neighbour?.querySelector<HTMLElement>('[data-remove]')?.focus({ preventScroll: true })
    setMembers((current) => current.filter((x) => x.email !== m.email))
    setRemoving(null)
    setStatus(`${m.name} was removed.`)
  }
  const resend = (email: string) => {
    setResent(email)
    setStatus(`Invite to ${email} sent again (simulated).`)
    later(() => setResent(null), duration.considered * 6000)
  }

  return (
    <section className={s.root} aria-labelledby={`${uid}-t`} data-house="">
      <LayoutGroup id={uid}>
        <header className={s.head}>
          <div>
            <h3 id={`${uid}-t`} className={s.title}>Team members</h3>
            <p>Northline Studio, sample workspace.</p>
          </div>
          <div className={s.seats}>
            <span className={s.seatsText}><strong><AnimatedCounter value={used} /></strong> of {seats} seats</span>
            <div className={s.track} data-full={used >= seats || undefined} role="meter" aria-label="Seats used" aria-valuemin={0} aria-valuemax={seats} aria-valuenow={used}>
              <motion.span className={s.fill} data-kind="pending" initial={false} animate={{ scaleX: share(used) }} transition={spring} />
              <motion.span className={s.fill} initial={false} animate={{ scaleX: share(members.length) }} transition={spring} />
            </div>
          </div>
        </header>

        <div className={s.invite}>
          <p className={s.label} id={`${uid}-i`}>Invite people</p>
          <div className={s.inviteRow}>
            <InputGroup ref={inviteField} className={s.field}>
              <AnimatePresence initial={false}>
                {chips.map((c) => (
                  <motion.span key={c} className={s.chip} {...pop}>
                    {/* reuse-ok: an element flying between two places through a shared layout, not a selection marker */}
                    <motion.span className={s.chipText} layoutId={reduced ? undefined : c} layoutDependency={chips.length} transition={spring}>{c}</motion.span>
                    <Button type="button" variant="ghost" size="xs" iconOnly aria-label={`Remove ${c}`} onClick={() => setChips((current) => current.filter((x) => x !== c))}><X size={iconSize.xs} aria-hidden="true" /></Button>
                  </motion.span>
                ))}
              </AnimatePresence>
              <InputGroupInput className={s.bare} aria-labelledby={`${uid}-i`} aria-invalid={!!error || undefined} aria-describedby={`${uid}-h`} placeholder={chips.length ? '' : 'name@example.com'} value={text} readOnly={sending === 'loading'} onChange={(e) => { setText(e.target.value); setError(''); if (sending === 'success') setSending('idle') }} onKeyDown={key} onPaste={paste} onBlur={() => { if (emailPattern.test(text.trim())) commit() }} autoComplete="off" />
            </InputGroup>
            <div className={s.send}>
              <Select value={role} onValueChange={(r) => setRole(r as Role)} label="Role for new invites" variant="inline" options={roleOptions} />
              <Button status={sending} successLabel="Sent" disabled={sending === 'idle' && !chips.length && !emailPattern.test(text.trim())} onClick={submit}><TextMorph>{chips.length > 1 ? `Send ${chips.length} invites` : 'Send invite'}</TextMorph></Button>
            </div>
          </div>
          <p className={error ? s.error : s.hint} id={`${uid}-h`} aria-live="polite">{error || (full ? 'No seats left on this plan.' : 'Separate addresses with commas. Invites expire in 7 days.')}</p>
        </div>

        <AnimatePresence initial={false}>
          {pending.length > 0 && (
            <motion.div key="pending" className={s.clip} {...collapse}>
              <div className={s.group}>
                <h4>Pending invites <span>{pending.length}</span></h4>
                <ul aria-label="Pending invites">
                  <AnimatePresence initial={false}>
                    {pending.map((p) => (
                      <motion.li key={p.email} className={s.clip} {...collapse}>
                        <div className={s.pending}>
                          <Avatar name={p.email} size="md" />
                          <span className={s.who}>
                            {/* reuse-ok: an element flying between two places through a shared layout, not a selection marker */}
                            <motion.span className={s.name} layoutId={reduced ? undefined : p.email} layoutDependency={pending.length} transition={spring}>{p.email}</motion.span>
                            <span className={s.meta}>{p.role}, invited {p.sent}</span>
                          </span>
                          <span className={s.pendingActions}>
                            <Button size="sm" variant="ghost" aria-label={`Resend invite to ${p.email}`} onClick={() => resend(p.email)}><TextMorph>{resent === p.email ? 'Sent' : 'Resend'}</TextMorph></Button>
                            <Button size="sm" variant="ghost" aria-label={`Revoke invite for ${p.email}`} onClick={() => { setPending((current) => current.filter((x) => x.email !== p.email)); setStatus(`Invite to ${p.email} revoked.`); inviteField.current?.querySelector('input')?.focus({ preventScroll: true }) }}>Revoke</Button>
                          </span>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className={s.group}>
          <div className={s.groupHead}>
            <h4>Members <span>{members.length}</span></h4>
            <div className={s.search}><SearchField label="Search members" placeholder="Name or email" value={query} onValueChange={setQuery} /></div>
          </div>
          <ul ref={list} aria-label="Members">
            <AnimatePresence initial={false}>
              {shown.map((m) => (
                <motion.li key={m.email} className={s.clip} {...collapse} onKeyDown={(e) => { if (e.key === 'Escape' && removing === m.email) { e.stopPropagation(); cancelRemove(m.email) } }}>
                  <div className={s.row}>
                    <span className={s.identity}>
                      <Avatar name={m.name} size="md" status={m.online ? 'online' : undefined} />
                      <span className={s.who}>
                        <span className={s.name}>{m.name}{m.you && <span className={s.you}>You</span>}</span>
                        <span className={s.meta}>{m.email}</span>
                      </span>
                    </span>
                    <AnimatePresence mode="popLayout" initial={false}>
                      {removing === m.email ? (
                        <motion.span key="confirm" className={s.confirm} {...trail}>
                          <span>Remove {m.name.split(' ')[0]}?</span>
                          <Button size="sm" variant="danger" autoFocus onClick={(e) => remove(m, e.currentTarget.closest('li'))}>Remove</Button>
                          <Button size="sm" variant="ghost" onClick={() => cancelRemove(m.email)}>Cancel</Button>
                        </motion.span>
                      ) : (
                        <motion.span key="cells" className={s.cells} {...trail}>
                          <span className={s.active}>{m.active}</span>
                          <span className={s.role}>
                            {m.role === 'Owner'
                              ? <span className={s.owner}><Crown size={iconSize.sm} aria-hidden="true" />Owner</span>
                              : <Select variant="inline" value={m.role} label={`Role for ${m.name}`} options={roleOptions} onValueChange={(r) => { setMembers((current) => current.map((x) => (x.email === m.email ? { ...x, role: r as Role } : x))); setStatus(`${m.name} is now ${r}.`) }} />}
                          </span>
                          <span>
                            {m.role !== 'Owner' && <Button type="button" variant="ghost" size="sm" iconOnly data-remove={m.email} aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m.email)}><UserX size={iconSize.md} aria-hidden="true" /></Button>}
                          </span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!shown.length && (
            <div className={s.empty}>
              <p>No member matches “{query.trim()}”.</p>
              <Button size="sm" variant="secondary" onClick={() => setQuery('')}>Clear search</Button>
            </div>
          )}
        </div>
      </LayoutGroup>
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
