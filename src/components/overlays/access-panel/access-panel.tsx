'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, ChevronDown, ExternalLink, FileText, Globe, Link2, Lock, X } from 'lucide-react'
import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { useCopyFeedback } from '../../../utilities/arc/use-copy-feedback'
import { cx } from '../../../utilities/cx'
import s from './access-panel.module.css'

export type ShareRole = 'editor' | 'commenter' | 'viewer'
export type ShareMemberRole = ShareRole | 'owner'
export type ShareGeneralAccess = 'restricted' | 'link'
export type ShareAccessMember = { id: string; email: string; name?: string; src?: string; role: ShareMemberRole; pending?: boolean }
export type ShareAccessContact = { email: string; name?: string; src?: string }

const roleLabel: Record<ShareMemberRole, string> = { owner: 'Owner', editor: 'Can edit', commenter: 'Can comment', viewer: 'Can view' }
const roleOrder: ShareRole[] = ['editor', 'commenter', 'viewer']
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

const sampleMembers: ShareAccessMember[] = [
  { id: 'jasmine', email: 'jasmine.brooks@fieldwork.example', name: 'Jasmine Brooks', role: 'owner' },
  { id: 'nathan', email: 'nathan.cole@fieldwork.example', name: 'Nathan Cole', role: 'editor' },
  { id: 'chloe', email: 'chloe.nguyen@fieldwork.example', name: 'Chloe Nguyen', role: 'commenter' },
  { id: 'daniel', email: 'daniel.kim@fieldwork.example', name: 'Daniel Kim', role: 'viewer' },
]
const sampleDirectory: ShareAccessContact[] = [
  { email: 'hannah.walsh@fieldwork.example', name: 'Hannah Walsh' },
  { email: 'ryan.sullivan@fieldwork.example', name: 'Ryan Sullivan' },
  { email: 'ava.mitchell@fieldwork.example', name: 'Ava Mitchell' },
  { email: 'emma.collins@fieldwork.example', name: 'Emma Collins' },
  { email: 'marcus.johnson@fieldwork.example', name: 'Marcus Johnson' },
  { email: 'olivia.bennett@fieldwork.example', name: 'Olivia Bennett' },
]

type Chip = ShareAccessContact & { id: string; valid: boolean }

export interface AccessPanelProps {
  /** Name of what is being shared, used in the heading and the accessible name. */
  title?: string
  /** People with access. Pass with onMembersChange to control the list. */
  members?: readonly ShareAccessMember[]
  /** Initial members when uncontrolled. */
  defaultMembers?: readonly ShareAccessMember[]
  /** Called with the new list after an invite, a role change, a removal or an undo. */
  onMembersChange?: (members: ShareAccessMember[]) => void
  /** Who can open it without an invite. Pass with onAccessChange to control it. */
  access?: ShareGeneralAccess
  /** Initial general access when uncontrolled. */
  defaultAccess?: ShareGeneralAccess
  /** Called when general access changes. */
  onAccessChange?: (access: ShareGeneralAccess) => void
  /** What anyone with the link can do. */
  linkRole?: ShareRole
  /** Initial link role when uncontrolled. */
  defaultLinkRole?: ShareRole
  /** Called when the link role changes. */
  onLinkRoleChange?: (role: ShareRole) => void
  /** People to suggest while typing. */
  directory?: readonly ShareAccessContact[]
  /** The link that Copy link puts on the clipboard. */
  link?: string
  /** Id of the member using the app, marked (you). */
  selfId?: string
  /** Role preselected for new invites. */
  defaultInviteRole?: ShareRole
  /** Called with the valid chips and role when Invite is pressed. Return a promise to show Sending. */
  onInvite?: (people: ShareAccessContact[], role: ShareRole) => void | Promise<void>
  /** Called after the link is on the clipboard. */
  onCopyLink?: (link: string) => void
  /** Called when Done is pressed, for example to close a popover. */
  onDone?: () => void
  /** Class on the panel. */
  className?: string
  /** Inline styles on the panel. */
  style?: CSSProperties
}

function useControlled<T>(value: T | undefined, initial: T, onChange?: (next: T) => void) {
  const [inner, setInner] = useState(initial)
  const current = value === undefined ? inner : value
  const set = useCallback((next: T) => {
    if (value === undefined) setInner(next)
    onChange?.(next)
  }, [value, onChange])
  return [current, set] as const
}

/** A label whose width follows its text and whose text crossfades vertically. */
function MorphLabel({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const sizer = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    setWidth(sizer.current?.offsetWidth)
  }, [text])
  return (
    <motion.span className={s.morph} initial={false} animate={width === undefined ? undefined : { width }} transition={reduced ? { duration: 0 } : transitions.morph}>
      <span ref={sizer} className={s.sizer} aria-hidden="true">{text}</span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} className={s.morphText} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={reduced ? { duration: 0 } : transitions.enter}>{text}</motion.span>
      </AnimatePresence>
    </motion.span>
  )
}

/** Digits or words that roll vertically when the value changes. */
function Roll({ value }: { value: string | number }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.roll}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} className={s.rollText} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={reduced ? { duration: 0 } : transitions.enter}>{value}</motion.span>
      </AnimatePresence>
    </span>
  )
}

function RoleMenu({ value, options, label, onChange, extra }: { value: string; options: { value: string; label: string }[]; label: string; onChange: (value: string) => void; extra?: ReactNode }) {
  const current = options.find((o) => o.value === value)?.label ?? ''
  return (
    <Menu.Root>
      <Menu.Trigger className={s.roleTrigger} aria-label={`${label}: ${current}`}>
        <MorphLabel text={current} />
        <ChevronDown size={14} aria-hidden="true" className={s.chevron} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className={s.menu} align="end" sideOffset={6} collisionPadding={10}>
          <Menu.RadioGroup value={value} onValueChange={onChange}>
            {options.map((o) => (
              <Menu.RadioItem key={o.value} value={o.value} className={s.menuItem}>
                <span className={s.menuCheck}><Menu.ItemIndicator><Check size={14} aria-hidden="true" /></Menu.ItemIndicator></span>
                {o.label}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          {extra}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

/** Share panel: invite people as email chips, change roles, remove with undo, switch link access and copy the link. */
export function AccessPanel({
  title = 'Q3 launch plan', members: membersProp, defaultMembers = sampleMembers, onMembersChange, access: accessProp, defaultAccess = 'restricted', onAccessChange,
  linkRole: linkRoleProp, defaultLinkRole = 'viewer', onLinkRoleChange, directory = sampleDirectory, link = 'https://example.com/d/q3-launch-plan', selfId = 'jasmine',
  defaultInviteRole = 'editor', onInvite, onCopyLink, onDone, className, style,
}: AccessPanelProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [members, setMembers] = useControlled<readonly ShareAccessMember[]>(membersProp, defaultMembers, onMembersChange as ((m: readonly ShareAccessMember[]) => void) | undefined)
  const [access, setAccess] = useControlled<ShareGeneralAccess>(accessProp, defaultAccess, onAccessChange)
  const [linkRole, setLinkRole] = useControlled<ShareRole>(linkRoleProp, defaultLinkRole, onLinkRoleChange)
  const [chips, setChips] = useState<Chip[]>([])
  const [marked, setMarked] = useState(false)
  const [text, setText] = useState('')
  const [notice, setNotice] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [inviteRole, setInviteRole] = useState<ShareRole>(defaultInviteRole)
  const [sending, setSending] = useState(false)
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const [live, setLive] = useState('')
  const [removed, setRemoved] = useState<{ member: ShareAccessMember; index: number } | null>(null)
  const [fresh, setFresh] = useState<string[]>([])
  const later = useTimeout()
  const copier = useCopyFeedback(1800)
  const counter = useRef(0)

  const query = text.trim().toLowerCase()
  const suggestions = query
    ? directory.filter((p) => {
        if (members.some((m) => m.email === p.email) || chips.some((c) => c.email === p.email)) return false
        const parts = `${p.name ?? ''} ${p.email}`.toLowerCase().split(/[\s.@]+/)
        return parts.some((part) => part.startsWith(query)) || p.email.startsWith(query)
      }).slice(0, 5)
    : []
  const open = focused && suggestions.length > 0
  const hasInvalid = chips.some((c) => !c.valid)
  const fieldError = hasInvalid ? 'Enter a full email address.' : notice
  const validChips = chips.filter((c) => c.valid)

  const addChip = (raw: string, contact?: ShareAccessContact) => {
    const value = raw.trim().replace(/[,;]+$/, '').trim()
    if (!value) return false
    const person = contact ?? directory.find((p) => p.email.toLowerCase() === value.toLowerCase() || p.name?.toLowerCase() === value.toLowerCase())
    const email = (person?.email ?? value).toLowerCase()
    const valid = emailPattern.test(email)
    if (valid && (members.some((m) => m.email === email) || chips.some((c) => c.email === email))) {
      setNotice('That person already has access.')
      setText('')
      return false
    }
    setNotice('')
    setChips((list) => [...list, { id: `${uid}-chip-${counter.current++}`, email: valid ? email : value, name: person?.name, src: person?.src, valid }])
    setText('')
    setActive(0)
    setMarked(false)
    setLive(valid ? `Added ${person?.name ?? email}` : `${value} is not a valid email address`)
    return true
  }
  const removeChip = (id: string) => {
    const chip = chips.find((c) => c.id === id)
    setChips((list) => list.filter((c) => c.id !== id))
    if (chip) setLive(`Removed ${chip.name ?? chip.email} from the invite`)
  }

  const send = async () => {
    if (!validChips.length || sending) return
    setSending(true)
    setInviteError('')
    try {
      await onInvite?.(validChips.map(({ email, name, src }) => ({ email, name, src })), inviteRole)
      const added = validChips.map<ShareAccessMember>((c) => ({ id: c.id, email: c.email, name: c.name, src: c.src, role: inviteRole, pending: true }))
      setMembers([...members, ...added])
      setFresh(added.map((a) => a.id))
      setChips((list) => list.filter((c) => !c.valid))
      setLive(`Invited ${added.length} ${added.length === 1 ? 'person' : 'people'} as ${roleLabel[inviteRole].toLowerCase()}`)
    } catch {
      setInviteError('Could not send the invite. Check your connection and try again.')
    } finally {
      setSending(false)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && open) { e.preventDefault(); setActive((i) => (i + 1) % suggestions.length) }
    else if (e.key === 'ArrowUp' && open) { e.preventDefault(); setActive((i) => (i - 1 + suggestions.length) % suggestions.length) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && suggestions[active]) addChip(suggestions[active].email, suggestions[active])
      else if (text.trim()) addChip(text)
      else void send()
    } else if (e.key === ',' || e.key === ';' || (e.key === 'Tab' && text.trim()) || (e.key === ' ' && text.includes('@') && text.trim())) {
      if (text.trim()) { e.preventDefault(); addChip(text) }
    } else if (e.key === 'Backspace' && !text && chips.length) {
      if (marked) { removeChip(chips[chips.length - 1].id); setMarked(false) } else setMarked(true)
    } else if (e.key === 'Escape' && (text || open)) {
      e.preventDefault()
      setText('')
    }
  }

  const changeRole = (id: string, role: ShareRole) => {
    setMembers(members.map((m) => (m.id === id ? { ...m, role } : m)))
    const who = members.find((m) => m.id === id)
    setLive(`${who?.name ?? who?.email} can now ${roleLabel[role].toLowerCase().replace('can ', '')}`)
  }
  const remove = (member: ShareAccessMember) => {
    const index = members.findIndex((m) => m.id === member.id)
    setMembers(members.filter((m) => m.id !== member.id))
    setRemoved({ member, index })
    setLive(`Removed access for ${member.name ?? member.email}`)
    later(() => setRemoved(null), 8000)
  }
  const undo = () => {
    if (!removed) return
    const next = [...members]
    next.splice(Math.min(removed.index, next.length), 0, removed.member)
    setMembers(next)
    setFresh([removed.member.id])
    setLive(`Restored access for ${removed.member.name ?? removed.member.email}`)
    setRemoved(null)
  }
  const copy = async () => {
    const ok = await copier.copy(link)
    if (ok) { onCopyLink?.(link); setLive('Link copied') } else setLive('Could not copy the link')
  }
  const height = reduced ? { initial: false as const, exit: { opacity: 0 } } : { initial: { height: 0, opacity: 0 }, exit: { height: 0, opacity: 0 } }
  const heightAnimate = { height: 'auto', opacity: 1 }
  const heightTransition = reduced ? { duration: 0 } : transitions.collapse
  const listId = `${uid}-list`
  const errorId = `${uid}-error`

  return (
    <section className={cx(s.panel, className)} style={style} aria-label={`Share “${title}”`}>
      <h2 className={s.title}>Share “{title}”</h2>

      <div className={s.fieldWrap}>
        <div className={cx(s.field, (hasInvalid || notice) && s.fieldInvalid)} onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
          <AnimatePresence initial={false}>
            {chips.map((c) => {
              const invalid = !c.valid
              const isMarked = marked && c.id === chips[chips.length - 1].id
              return (
                <motion.span key={c.id} layout={!reduced} className={cx(s.chip, invalid && s.chipInvalid, isMarked && s.chipMarked)} initial={reduced ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} transition={reduced ? { duration: 0 } : transitions.press}>
                  {invalid ? <AlertCircle size={14} aria-hidden="true" /> : <img className={s.chipAvatar} src={c.src ?? v2Avatar(c.name ?? c.email)} alt="" />}
                  <span className={s.chipLabel}>{c.name ?? c.email}</span>
                  <button type="button" className={s.chipRemove} aria-label={`Remove ${c.name ?? c.email}`} onClick={(e) => { e.stopPropagation(); removeChip(c.id) }}><X size={12} aria-hidden="true" /></button>
                </motion.span>
              )
            })}
          </AnimatePresence>
          <input
            className={s.input} type="text" autoComplete="off" spellCheck={false} aria-label="Email to invite" placeholder={chips.length ? '' : 'Add people by name or email'}
            aria-invalid={!!fieldError} aria-describedby={fieldError ? errorId : undefined} aria-autocomplete="list" aria-controls={open ? listId : undefined} aria-activedescendant={open ? `${uid}-opt-${active}` : undefined}
            value={text} onChange={(e) => { setText(e.target.value); setActive(0); setMarked(false); setNotice('') }} onKeyDown={onKeyDown} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          />
        </div>
        <AnimatePresence>
          {open && (
            <motion.ul id={listId} role="listbox" aria-label="Suggestions" className={s.suggestions} initial={reduced ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
              {suggestions.map((p, i) => (
                <li key={p.email} id={`${uid}-opt-${i}`} role="option" aria-selected={i === active} className={s.option} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => addChip(p.email, p)}>
                  {i === active && <motion.span layoutId={`${uid}-hl`} className={s.highlight} transition={reduced ? { duration: 0 } : transitions.layout} />}
                  <img className={s.avatarSm} src={p.src ?? v2Avatar(p.name ?? p.email)} alt="" />
                  <span className={s.optionText}><span className={s.name}>{p.name ?? p.email}</span>{p.name && <span className={s.email}>{p.email}</span>}</span>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {(fieldError || inviteError) && (
          <motion.div key="error" className={s.clip} {...height} animate={heightAnimate} transition={heightTransition}>
            <p id={errorId} role="alert" className={s.error}><AlertCircle size={14} aria-hidden="true" />{fieldError || inviteError}</p>
          </motion.div>
        )}
        {validChips.length > 0 && (
          <motion.div key="invite" className={s.clip} {...height} animate={heightAnimate} transition={heightTransition}>
            <div className={s.inviteRow}>
              <RoleMenu value={inviteRole} label="Role for invited people" options={roleOrder.map((r) => ({ value: r, label: roleLabel[r] }))} onChange={(v) => setInviteRole(v as ShareRole)} />
              <button type="button" className={s.primary} disabled={sending} onClick={() => void send()}>{sending ? 'Sending' : `Invite ${validChips.length}`}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <h3 className={s.heading}>People with access <Roll value={members.length} /></h3>
      <ul className={s.list} aria-label="People with access">
        <AnimatePresence initial={false}>
          {members.map((m) => {
            const isOwner = m.role === 'owner'
            const display = m.name ?? m.email
            return (
              <motion.li key={m.id} className={s.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={heightAnimate} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={heightTransition}>
                <div className={cx(s.row, fresh.includes(m.id) && s.fresh)}>
                  <img className={s.avatar} src={m.src ?? v2Avatar(m.name ?? m.email)} alt="" />
                  <span className={s.rowText}>
                    <span className={s.name}>{display}{m.id === selfId && <span className={s.you}> (you)</span>}</span>
                    <span className={s.email}>{m.email}{m.pending ? ' · Pending' : ''}</span>
                  </span>
                  {isOwner ? (
                    <span className={s.ownerLabel}>Owner</span>
                  ) : (
                    <RoleMenu
                      value={m.role} label={`Role for ${display}`} options={roleOrder.map((r) => ({ value: r, label: roleLabel[r] }))} onChange={(v) => changeRole(m.id, v as ShareRole)}
                      extra={<><Menu.Separator className={s.menuSeparator} /><Menu.Item className={cx(s.menuItem, s.menuDanger)} onSelect={() => remove(m)}><span className={s.menuCheck} />Remove access</Menu.Item></>}
                    />
                  )}
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      <AnimatePresence initial={false}>
        {removed && (
          <motion.div key={removed.member.id} className={s.clip} {...height} animate={heightAnimate} transition={heightTransition}>
            <div className={s.undoBar}>
              <span className={s.undoText}>Removed {removed.member.name ?? removed.member.email}</span>
              <button type="button" className={s.secondary} onClick={undo}>Undo</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <h3 className={s.heading}>General access</h3>
      <div className={s.general}>
        <span className={s.generalIcon}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={access} className={s.iconSwap} initial={reduced ? false : { opacity: 0, rotate: -45 }} animate={{ opacity: 1, rotate: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, rotate: 45 }} transition={reduced ? { duration: 0 } : transitions.press}>
              {access === 'link' ? <Globe size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}
            </motion.span>
          </AnimatePresence>
        </span>
        <div className={s.generalBody}>
          <div className={s.generalLine}>
            <RoleMenu value={access} label="General access" options={[{ value: 'restricted', label: 'Restricted' }, { value: 'link', label: 'Anyone with the link' }]} onChange={(v) => { setAccess(v as ShareGeneralAccess); setLive(v === 'link' ? 'Anyone with the link can open this' : 'Only people with access can open this') }} />
            <AnimatePresence initial={false}>
              {access === 'link' && (
                <motion.span key="role" className={s.linkRole} initial={reduced ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 12 }} transition={reduced ? { duration: 0 } : transitions.spring}>
                  <RoleMenu value={linkRole} label="Link role" options={roleOrder.map((r) => ({ value: r, label: roleLabel[r] }))} onChange={(v) => setLinkRole(v as ShareRole)} />
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <span className={s.description}><Roll value={access === 'link' ? 'Anyone on the internet with the link can open' : 'Only people with access can open'} /></span>
        </div>
      </div>

      <div className={s.footer}>
        <button type="button" className={s.copy} onClick={() => void copy()}>
          <span className={cx(s.face, copier.state === 'idle' && s.faceOn)} aria-hidden={copier.state !== 'idle'}><Link2 size={14} aria-hidden="true" />Copy link</span>
          <span className={cx(s.face, copier.state === 'copied' && s.faceOn)} aria-hidden={copier.state !== 'copied'}><Check size={14} aria-hidden="true" />Link copied</span>
          <span className={cx(s.face, copier.state === 'error' && s.faceOn)} aria-hidden={copier.state !== 'error'}><AlertCircle size={14} aria-hidden="true" />Couldn’t copy</span>
        </button>
        <button type="button" className={s.primary} onClick={onDone}>Done</button>
      </div>
      <p className={s.visuallyHidden} role="status" aria-live="polite">{live}</p>
    </section>
  )
}

/** The reference state: a document bar with a Share button above the panel. */
export function AccessPanelDemo() {
  const reduced = useReducedMotion()
  const [open, setOpen] = useState(true)
  return (
    <div className={s.demo}>
      <div className={s.bar}>
        <FileText size={16} aria-hidden="true" />
        <span className={s.barTitle}>Q3 launch plan</span>
        <button type="button" className={s.barShare} aria-expanded={open} onClick={() => setOpen((v) => !v)}><ExternalLink size={14} aria-hidden="true" />Share</button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="panel" initial={reduced ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={reduced ? { duration: 0 } : transitions.enter}>
            <AccessPanel onDone={() => setOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
