'use client'
import * as Select from '@radix-ui/react-select'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Check, ChevronDown, Crown, Search, UserX, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { enter, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './team-members.module.css'

type Role = 'Admin' | 'Member' | 'Viewer'
interface Member { email: string; name: string; role: Role | 'Owner'; active: string; online?: boolean; you?: boolean }
interface Invite { email: string; role: Role; sent: string }

const roles: Role[] = ['Admin', 'Member', 'Viewer']
const people: Member[] = [
  { email: 'emma@fieldnote.example', name: 'Emma Collins', role: 'Owner', active: 'Active now', online: true, you: true },
  { email: 'ava@fieldnote.example', name: 'Ava Mitchell', role: 'Admin', active: 'Active now', online: true },
  { email: 'marcus@fieldnote.example', name: 'Marcus Johnson', role: 'Member', active: '2 hours ago' },
  { email: 'jasmine@fieldnote.example', name: 'Jasmine Brooks', role: 'Member', active: 'Yesterday' },
  { email: 'sofia@fieldnote.example', name: 'Sofia Ramirez', role: 'Viewer', active: 'Sep 14' },
]
const pendingSeed: Invite[] = [
  { email: 'jordan.blake@fieldnote.example', role: 'Member', sent: 'Sep 19' },
  { email: 'priya.shah@harborline.studio', role: 'Viewer', sent: 'Sep 20' },
]
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A small role picker built on Radix select, with full keyboard support. */
function RoleSelect({ value, onChange, label, plain }: { value: Role; onChange: (role: Role) => void; label: string; plain?: boolean }) {
  return (
    <Select.Root value={value} onValueChange={(v) => onChange(v as Role)}>
      <Select.Trigger className={s.role} data-plain={plain || undefined} aria-label={label}>
        <Select.Value />
        <Select.Icon><ChevronDown size={14} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className={s.menu} position="popper" sideOffset={4} align="end">
          <Select.Viewport>
            {roles.map((r) => (
              <Select.Item key={r} value={r} className={s.opt}>
                <Select.ItemText>{r}</Select.ItemText>
                <Select.ItemIndicator><Check size={14} aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

/** Typed or pasted emails become chips, then pending invites that count against seats. Members, roles and invites are sample data. */
export function TeamMembers({ seats = 10 }: {
  /** Total seats on the plan. */
  seats?: number
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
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
  const input = useRef<HTMLInputElement>(null)

  const used = members.length + pending.length + chips.length
  const free = seats - used
  const ratio = Math.min(1, used / seats)
  const q = query.trim().toLowerCase()
  const shown = members.filter((m) => !q || m.name.toLowerCase().includes(q) || m.email.includes(q))
  const fadeMotion = reduced ? fade : enter
  const quick = reduced ? { duration: 0 } : transitions.layout

  const take = (raw: string) => {
    const parts = raw.split(/[\s,;]+/).map((p) => p.trim().toLowerCase()).filter(Boolean)
    const next: string[] = []
    let message = ''
    for (const p of parts) {
      if (!emailPattern.test(p)) { message = `${p} is not a valid email.`; continue }
      if (chips.includes(p) || next.includes(p) || members.some((m) => m.email === p) || pending.some((x) => x.email === p)) { message = `${p} is already on the team.`; continue }
      if (seats - (members.length + pending.length + chips.length + next.length) <= 0) { message = 'No seats left. Remove someone or upgrade the plan.'; break }
      next.push(p)
    }
    setError(message)
    return next
  }
  const commit = (raw = text) => {
    const next = take(raw)
    if (next.length) { setChips((c) => [...c, ...next]); setText('') }
  }
  const send = (extra: string[] = []) => {
    const all = [...chips, ...extra]
    if (!all.length) return
    setPending((list) => [...all.map((email) => ({ email, role, sent: 'today' })), ...list])
    setChips([])
    setText('')
    setError('')
    setStatus(`${all.length === 1 ? 'Invite' : `${all.length} invites`} sent. Simulated, no email was delivered.`)
  }
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (text.trim()) commit()
      else send()
    } else if (e.key === ',' || e.key === ';' || e.key === ' ') {
      if (text.trim()) { e.preventDefault(); commit() }
    } else if (e.key === 'Backspace' && !text && chips.length) setChips((c) => c.slice(0, -1))
  }
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const data = e.clipboardData.getData('text')
    if (/[\s,;]/.test(data.trim())) { e.preventDefault(); commit(data) }
  }
  const submit = () => {
    const extra = text.trim() ? take(text) : []
    if (extra.length || chips.length) send(extra)
  }
  const confirmRemove = (m: Member) => {
    setMembers((list) => list.filter((x) => x.email !== m.email))
    setRemoving(null)
    setStatus(`${m.name} removed.`)
  }
  const resend = (email: string) => {
    setResent(email)
    setStatus(`Invite to ${email} resent. Simulated.`)
    later(() => setResent(null), 1600)
  }

  return (
    <section className={s.root} aria-labelledby={`${uid}-t`}>
      <header className={s.head}>
        <h3 id={`${uid}-t`} className={s.title}>Fieldnote members</h3>
        <div className={s.seats}>
          <span className={s.seatsText}><strong><InlineCounter value={used} /></strong> of {seats} seats</span>
          <div className={s.bar} role="meter" aria-label="Seats used" aria-valuemin={0} aria-valuemax={seats} aria-valuenow={used}>
            <motion.div className={s.barFill} data-full={free <= 0 || undefined} initial={false} animate={{ scaleX: ratio }} transition={reduced ? { duration: 0 } : transitions.spring} />
          </div>
        </div>
      </header>

      <div className={s.sec}>
        <p className={s.label} id={`${uid}-i`}>Invite people</p>
        <div className={s.invite}>
          <LayoutGroup id={uid}>
            <div className={s.field} onClick={() => input.current?.focus()}>
              <AnimatePresence initial={false}>
                {chips.map((c) => (
                  <motion.span key={c} layoutId={reduced ? undefined : `chip-${c}`} className={s.chip} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={quick}>
                    <span>{c}</span>
                    <button type="button" className={s.chipX} aria-label={`Remove ${c}`} onClick={() => setChips((list) => list.filter((x) => x !== c))}><X size={12} aria-hidden="true" /></button>
                  </motion.span>
                ))}
              </AnimatePresence>
              <input ref={input} className={s.bare} aria-labelledby={`${uid}-i`} aria-invalid={!!error || undefined} aria-describedby={`${uid}-h`} placeholder={chips.length ? '' : 'name@example.com'} value={text} onChange={(e) => { setText(e.target.value); if (error) setError('') }} onKeyDown={key} onPaste={paste} onBlur={() => { if (emailPattern.test(text.trim())) commit() }} autoComplete="off" />
            </div>
            <RoleSelect value={role} onChange={setRole} label="Role for new invites" />
            <Button disabled={!chips.length && !emailPattern.test(text.trim())} onClick={submit}>Send invite</Button>
          </LayoutGroup>
        </div>
        <p className={s.hint} id={`${uid}-h`}>Separate emails with commas. Invites expire in 7 days.</p>
        <p className={s.err} role="alert">{error}</p>
      </div>

      <div className={s.sec}>
        <div className={s.membersHead}>
          <h4 className={s.sub}>Members <span className={s.subCount}><InlineCounter value={members.length} /></span></h4>
          <div className={s.search}>
            <Search size={16} aria-hidden="true" />
            <input className={s.searchInput} type="search" aria-label="Search members" placeholder="Search by name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
        <ul className={s.list} aria-label="Members">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((m) => (
              <motion.li key={m.email} layout="position" className={s.row} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={quick} onKeyDown={(e) => { if (e.key === 'Escape' && removing === m.email) { e.stopPropagation(); setRemoving(null) } }}>
                <div className={s.who}>
                  <span className={s.avatarWrap}><img className={s.avatar} src={v2Avatar(m.name)} alt="" width={38} height={38} />{m.online && <i className={s.online} aria-label="Online" role="img" />}</span>
                  <span className={s.whoText}><span className={s.name}>{m.name}{m.you && <span className={s.you}>You</span>}</span><span className={s.mail}>{m.email}</span></span>
                </div>
                {removing === m.email ? (
                  <div className={s.confirm}>
                    <span className={s.mail}>Remove {m.name}?</span>
                    <span className={s.confirmBtns}>
                      <Button size="sm" variant="danger" autoFocus onClick={() => confirmRemove(m)}>Remove</Button>
                      <Button size="sm" variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button>
                    </span>
                  </div>
                ) : (
                  <>
                    <span className={s.active}>{m.active}</span>
                    {m.role === 'Owner' ? <span className={s.owner}><Crown size={14} aria-hidden="true" />Owner</span> : <RoleSelect plain value={m.role} label={`Role for ${m.name}`} onChange={(r) => { setMembers((list) => list.map((x) => (x.email === m.email ? { ...x, role: r } : x))); setStatus(`${m.name} is now ${r}.`) }} />}
                    {m.role === 'Owner' ? <span /> : <button type="button" className={s.iconBtn} aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m.email)}><UserX size={16} aria-hidden="true" /></button>}
                  </>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {!shown.length && <p className={s.empty}>No members match "{query}".</p>}

        <AnimatePresence initial={false}>
          {pending.length > 0 && (
            <motion.div key="pending" {...fadeMotion}>
              <h4 className={`${s.sub} ${s.pendingHead}`}>Pending invites <span className={s.subCount}><InlineCounter value={pending.length} /></span></h4>
              <ul className={s.list} aria-label="Pending invites">
                <AnimatePresence initial={false} mode="popLayout">
                  {pending.map((p) => (
                    <motion.li key={p.email} layout="position" className={s.pending} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={quick}>
                      <img className={s.avatar} src={v2Avatar(p.email)} alt="" width={38} height={38} />
                      <span className={s.whoText}>
                        <motion.span layoutId={reduced ? undefined : `chip-${p.email}`} className={s.pendingMail} transition={quick}>{p.email}</motion.span>
                        <span className={s.mail}>{p.role} · Invited {p.sent}</span>
                      </span>
                      <span className={s.pendingBtns}>
                        <Button size="sm" variant="ghost" onClick={() => resend(p.email)}>{resent === p.email ? 'Sent' : 'Resend'}</Button>
                        <Button size="sm" variant="ghost" aria-label={`Revoke invite for ${p.email}`} onClick={() => { setPending((l) => l.filter((x) => x.email !== p.email)); setStatus(`Invite to ${p.email} revoked.`) }}>Revoke</Button>
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <footer className={s.foot}>Demo workspace</footer>
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
