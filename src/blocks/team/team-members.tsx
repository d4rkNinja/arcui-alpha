'use client'
import { iconSize } from '../../design-system/tokens/tokens'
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

type Role = 'Section leader' | 'Singer' | 'Reserve'
interface Member { email: string; name: string; role: Role | 'Director'; active: string; online?: boolean; you?: boolean }
interface Invite { email: string; role: Role; sent: string }

const roles: Role[] = ['Section leader', 'Singer', 'Reserve']
const people: Member[] = [
  { email: 'marguerite@lanternhill.example', name: 'Marguerite Oyelaran', role: 'Director', active: 'In rehearsal now', online: true, you: true },
  { email: 'tomas@lanternhill.example', name: 'Tomas Ivarsen', role: 'Section leader', active: 'In rehearsal now', online: true },
  { email: 'keziah@lanternhill.example', name: 'Keziah Lindqvist', role: 'Section leader', active: 'Tuesday' },
  { email: 'anselm@lanternhill.example', name: 'Anselm Duarte', role: 'Singer', active: 'Tuesday' },
  { email: 'zora@lanternhill.example', name: 'Zora Beaumont', role: 'Singer', active: 'Last week' },
  { email: 'ilario@lanternhill.example', name: 'Ilario Nakamura', role: 'Reserve', active: '3 October' },
]
const pendingSeed: Invite[] = [
  { email: 'casimir.holt@lanternhill.example', role: 'Singer', sent: '19 Sept' },
  { email: 'odette.farrow@marlowe-hall.example', role: 'Reserve', sent: '20 Sept' },
]
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A small role picker built on Radix select, with full keyboard support. */
function RoleSelect({ value, onChange, label, plain }: { value: Role; onChange: (role: Role) => void; label: string; plain?: boolean }) {
  return (
    <Select.Root value={value} onValueChange={(v) => onChange(v as Role)}>
      <Select.Trigger className={s.role} data-plain={plain || undefined} aria-label={label}>
        <Select.Value />
        <Select.Icon><ChevronDown size={iconSize.sm} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className={s.menu} data-house position="popper" sideOffset={4} align="end">
          <Select.Viewport>
            {roles.map((r) => (
              <Select.Item key={r} value={r} className={s.opt}>
                <Select.ItemText>{r}</Select.ItemText>
                <Select.ItemIndicator><Check size={iconSize.sm} aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

/** A tour roster for a choir: typed or pasted addresses become chips, then pending invites that hold a place on the coach. Singers, roles and invites are sample data. */
export function TeamMembers({ seats = 12 }: {
  /** Total places on the tour coach. */
  seats?: number
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [members, setMembers] = useState<Member[]>(people)
  const [pending, setPending] = useState<Invite[]>(pendingSeed)
  const [chips, setChips] = useState<string[]>([])
  const [text, setText] = useState('')
  const [role, setRole] = useState<Role>('Singer')
  const [query, setQuery] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [resent, setResent] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const used = members.length + pending.length + chips.length
  const free = seats - used
  const share = (n: number) => Math.min(1, Math.max(0, n / Math.max(1, seats)))
  const q = query.trim().toLowerCase()
  const shown = members.filter((m) => !q || m.name.toLowerCase().includes(q) || m.email.includes(q))
  const fadeMotion = reduced ? fade : enter
  const quick = reduced ? transitions.instant : transitions.layout
  const fill = reduced ? transitions.instant : transitions.spring

  const take = (raw: string) => {
    const parts = raw.split(/[\s,;]+/).map((p) => p.trim().toLowerCase()).filter(Boolean)
    const next: string[] = []
    let message = ''
    for (const p of parts) {
      if (!emailPattern.test(p)) { message = `${p} is not a valid email address.`; continue }
      if (chips.includes(p) || next.includes(p) || members.some((m) => m.email === p) || pending.some((x) => x.email === p)) { message = `${p} is already on the roster.`; continue }
      if (seats - (members.length + pending.length + chips.length + next.length) <= 0) { message = 'The coach is full. Remove someone or book a larger coach.'; break }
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
    setStatus(`${all.length === 1 ? 'Invite' : `${all.length} invites`} sent. This is a simulation, no email left the page.`)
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
    setStatus(`${m.name} taken off the roster.`)
  }
  const resend = (email: string) => {
    setResent(email)
    setStatus(`Invite to ${email} sent again. Simulated.`)
    later(() => setResent(null), 1600)
  }

  return (
    <section className={s.root} aria-labelledby={`${uid}-t`} data-house>
      <header className={s.head}>
        <h3 id={`${uid}-t`} className={s.title}>Lantern Hill tour roster</h3>
        <div className={s.seats}>
          <span className={s.seatsText}><strong><InlineCounter value={used} /></strong> of {seats} places</span>
          <div className={s.track} data-full={free <= 0 || undefined} role="meter" aria-label="Coach places taken" aria-valuemin={0} aria-valuemax={seats} aria-valuenow={used}>
            <motion.div className={`${s.trackLayer} ${s.trackDraft}`} initial={false} animate={{ scaleX: share(used) }} transition={fill} />
            <motion.div className={`${s.trackLayer} ${s.trackPending}`} initial={false} animate={{ scaleX: share(members.length + pending.length) }} transition={fill} />
            <motion.div className={`${s.trackLayer} ${s.trackMembers}`} initial={false} animate={{ scaleX: share(members.length) }} transition={fill} />
          </div>
        </div>
      </header>

      <div className={s.body}>
        <div className={s.roster}>
          <div className={s.band}>
            <h4 className={s.sub}>Singers <span className={s.subCount}><InlineCounter value={members.length} /></span></h4>
            <div className={s.search}>
              <Search size={iconSize.md} aria-hidden="true" />
              <input className={s.searchInput} type="search" aria-label="Search singers" placeholder="Find by name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          <div className={s.cols} aria-hidden="true"><span>Name</span><span className={s.activeHead}>Last rehearsal</span><span>Role</span><span /></div>
          <ul className={s.list} aria-label="Singers">
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((m) => (
                <motion.li key={m.email} layout="position" className={s.row} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={quick} onKeyDown={(e) => { if (e.key === 'Escape' && removing === m.email) { e.stopPropagation(); setRemoving(null) } }}>
                  <div className={s.who}>
                    <span className={s.avatarWrap}><img className={s.avatar} src={v2Avatar(m.name)} alt="" width={38} height={38} />{m.online && <i className={s.online} aria-label="In rehearsal" role="img" />}</span>
                    <span className={s.whoText}><span className={s.name}>{m.name}{m.you && <span className={s.you}>You</span>}</span><span className={s.mail}>{m.email}</span></span>
                  </div>
                  {removing === m.email ? (
                    <div className={s.confirm}>
                      <span className={s.mail}>Take {m.name} off the roster?</span>
                      <span className={s.confirmBtns}>
                        <Button size="sm" variant="danger" autoFocus onClick={() => confirmRemove(m)}>Remove</Button>
                        <Button size="sm" variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button>
                      </span>
                    </div>
                  ) : (
                    <>
                      <span className={s.active}>{m.active}</span>
                      {m.role === 'Director' ? <span className={s.owner}><Crown size={iconSize.sm} aria-hidden="true" />Director</span> : <RoleSelect plain value={m.role} label={`Role for ${m.name}`} onChange={(r) => { setMembers((list) => list.map((x) => (x.email === m.email ? { ...x, role: r } : x))); setStatus(`${m.name} is now ${r}.`) }} />}
                      {m.role === 'Director' ? <span /> : <Button type="button" variant="ghost" size="sm" iconOnly className={s.iconBtn} aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m.email)}><UserX size={iconSize.md} aria-hidden="true" /></Button>}
                    </>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!shown.length && <p className={s.empty}>No singer matches "{query}".</p>}
        </div>

        <div className={s.side}>
          <div className={s.band}><p className={s.label} id={`${uid}-i`}>Invite singers</p></div>
          <div className={s.sec}>
            <div className={s.invite}>
              <LayoutGroup id={uid}>
                <div className={s.field} onClick={() => input.current?.focus()}>
                  <AnimatePresence initial={false}>
                    {chips.map((c) => (
                      <motion.span key={c} layoutId={reduced ? undefined : `chip-${c}`} className={s.chip} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={quick}>
                        <span>{c}</span>
                        <Button type="button" variant="ghost" size="xs" iconOnly className={s.chipX} aria-label={`Remove ${c}`} onClick={() => setChips((list) => list.filter((x) => x !== c))}><X size={iconSize.xs} aria-hidden="true" /></Button>
                      </motion.span>
                    ))}
                  </AnimatePresence>
                  <input ref={input} className={s.bare} aria-labelledby={`${uid}-i`} aria-invalid={!!error || undefined} aria-describedby={`${uid}-h`} placeholder={chips.length ? '' : 'singer@example.com'} value={text} onChange={(e) => { setText(e.target.value); if (error) setError('') }} onKeyDown={key} onPaste={paste} onBlur={() => { if (emailPattern.test(text.trim())) commit() }} autoComplete="off" />
                </div>
                <RoleSelect value={role} onChange={setRole} label="Role for new invites" />
                <Button disabled={!chips.length && !emailPattern.test(text.trim())} onClick={submit}>Send invite</Button>
              </LayoutGroup>
            </div>
            <p className={s.hint} id={`${uid}-h`}>Separate addresses with commas. An invite lapses after 7 days.</p>
            <p className={s.err} role="alert">{error}</p>
          </div>

          <div className={s.band}><h4 className={s.sub}>Awaiting a reply <span className={s.subCount}><InlineCounter value={pending.length} /></span></h4></div>
          {pending.length === 0 && <p className={s.none}>Every invite has been answered.</p>}
          <AnimatePresence initial={false}>
            {pending.length > 0 && (
              <motion.div key="pending" {...fadeMotion}>
                <ul className={s.pendingList} aria-label="Invites awaiting a reply">
                  <AnimatePresence initial={false} mode="popLayout">
                    {pending.map((p) => (
                      <motion.li key={p.email} layout="position" className={s.pending} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={quick}>
                        <span className={s.whoText}>
                          <motion.span layoutId={reduced ? undefined : `chip-${p.email}`} className={s.pendingMail} transition={quick}>{p.email}</motion.span>
                          <span className={s.mail}>{p.role} · Invited {p.sent}</span>
                        </span>
                        <span className={s.pendingBtns}>
                          <Button size="sm" variant="ghost" onClick={() => resend(p.email)}>{resent === p.email ? 'Resent' : 'Resend'}</Button>
                          <Button size="sm" variant="ghost" aria-label={`Revoke invite for ${p.email}`} onClick={() => { setPending((l) => l.filter((x) => x.email !== p.email)); setStatus(`Invite to ${p.email} withdrawn.`) }}>Revoke</Button>
                        </span>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <footer className={s.foot}>Sample roster for a fictional choir</footer>
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
