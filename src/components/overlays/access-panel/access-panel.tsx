'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, ChevronDown, FileText, Globe, Link2, Lock, X } from 'lucide-react'
import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { popover, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { useCopyFeedback } from '../../../utilities/arc/use-copy-feedback'
import { cx } from '../../../utilities/cx'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { Avatar } from '../../data-display/avatar/avatar'
import { AvatarGroup } from '../../data-display/avatar-group/avatar-group'
import s from './access-panel.module.css'

export type ShareRole = 'editor' | 'commenter' | 'viewer'
export type ShareMemberRole = ShareRole | 'owner'
export type ShareGeneralAccess = 'restricted' | 'link'
export type ShareAccessMember = { id: string; email: string; name?: string; src?: string; role: ShareMemberRole; pending?: boolean }
export type ShareAccessContact = { email: string; name?: string; src?: string }

const roleLabel: Record<ShareMemberRole, string> = { owner: 'Owner', editor: 'Can edit', commenter: 'Can comment', viewer: 'Can view' }
const roleOrder: ShareRole[] = ['editor', 'commenter', 'viewer']
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

const person = (name: string) => ({ email: `${name.toLowerCase().replace(' ', '.')}@northwind.example`, name })
const sampleMembers: ShareAccessMember[] = [
  { id: 'priya', ...person('Priya Raman'), role: 'owner' },
  { id: 'marcus', ...person('Marcus Webb'), role: 'editor' },
  { id: 'elena', ...person('Elena Sato'), role: 'commenter' },
  { id: 'jonas', ...person('Jonas Berg'), role: 'viewer' },
]
const sampleDirectory: ShareAccessContact[] = ['Amara Okafor', 'Diego Alvarez', 'Hana Kim', 'Liam Byrne', 'Noor Haddad', 'Sofia Rossi'].map(person)

type Chip = ShareAccessContact & { id: string; valid: boolean }

export interface AccessPanelProps {
  /** Name of the thing being shared, used in the header and the accessible name. */
  title?: string
  /** People with access. Pass with onMembersChange to control the list. */
  members?: readonly ShareAccessMember[]
  /** Starting guests when uncontrolled. */
  defaultMembers?: readonly ShareAccessMember[]
  /** Called with the new list after an invite, a role change, a removal or an undo. */
  onMembersChange?: (members: ShareAccessMember[]) => void
  /** Who can open the notes without an invite. Pass with onAccessChange to control it. */
  access?: ShareGeneralAccess
  /** Starting link access when uncontrolled. */
  defaultAccess?: ShareGeneralAccess
  /** Called when link access changes. */
  onAccessChange?: (access: ShareGeneralAccess) => void
  /** What anyone holding the link may do. */
  linkRole?: ShareRole
  /** Starting link role when uncontrolled. */
  defaultLinkRole?: ShareRole
  /** Called when the link role changes. */
  onLinkRoleChange?: (role: ShareRole) => void
  /** People to suggest while typing. */
  directory?: readonly ShareAccessContact[]
  /** The link put on the clipboard by the Copy link button. */
  link?: string
  /** Id of the person using the app, marked (you). */
  selfId?: string
  /** Role preselected for new invites. */
  defaultInviteRole?: ShareRole
  /** Called with the valid chips and the role when the invite button is pressed. Return a promise to show Sending. */
  onInvite?: (people: ShareAccessContact[], role: ShareRole) => void | Promise<void>
  /** Called after the link is on the clipboard. */
  onCopyLink?: (link: string) => void
  /** Called when Done is pressed, for example to close the drawer. */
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

/** A label whose width follows its text and whose text slides in vertically. */
function MorphLabel({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const sizer = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    setWidth(sizer.current?.offsetWidth)
  }, [text])
  return (
    <motion.span className={s.morph} initial={false} animate={width === undefined ? undefined : { width }} transition={reduced ? transitions.instant : transitions.morph}>
      <span ref={sizer} className={s.sizer} aria-hidden="true">{text}</span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} className={s.morphText} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={reduced ? transitions.instant : transitions.enter}>{text}</motion.span>
      </AnimatePresence>
    </motion.span>
  )
}

function RoleMenu({ value, options, label, onChange, extra }: { value: string; options: { value: string; label: string }[]; label: string; onChange: (value: string) => void; extra?: ReactNode }) {
  const current = options.find((o) => o.value === value)?.label ?? ''
  return (
    <Menu.Root>
      <Menu.Trigger className={s.roleTrigger} aria-label={`${label}: ${current}`}>
        <MorphLabel text={current} />
        <ChevronDown size={iconSize.sm} aria-hidden="true" className={s.chevron} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content data-house="" className={s.menu} align="end" sideOffset={6} collisionPadding={10}>
          <Menu.RadioGroup value={value} onValueChange={onChange}>
            {options.map((o) => (
              <Menu.RadioItem key={o.value} value={o.value} className={s.menuItem}>
                <span className={s.menuCheck}><Menu.ItemIndicator><Check size={iconSize.sm} aria-hidden="true" /></Menu.ItemIndicator></span>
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

/** Two choices as a segmented control with a sliding marker and arrow key movement. */
function Segmented<T extends string>({ value, options, label, onChange }: { value: T; options: { value: T; label: string; icon: ReactNode }[]; label: string; onChange: (value: T) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const move = (e: KeyboardEvent, from: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const to = (from + step + options.length) % options.length
    onChange(options[to].value)
    refs.current[to]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={label} className={s.segmented}>
      <ElasticIndicator selector={'[aria-checked="true"]'} className={s.segmentMarker} />
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            ref={(n) => { refs.current[i] = n }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className={s.segment}
            data-on={on || undefined}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => move(e, i)}
          >
            <span className={s.segmentFace}>{o.icon}{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** A share panel: invite people as email chips with suggestions, change roles from a compact menu, remove with undo, set link access and copy the link. */
export function AccessPanel({
  title = 'Atlas roadmap', members: membersProp, defaultMembers = sampleMembers, onMembersChange, access: accessProp, defaultAccess = 'restricted', onAccessChange,
  linkRole: linkRoleProp, defaultLinkRole = 'viewer', onLinkRoleChange, directory = sampleDirectory, link = 'https://app.northwind.example/p/atlas-roadmap', selfId = 'priya',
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
  const fieldError = hasInvalid ? 'Enter a full email address, like name@company.com.' : notice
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
    setLive(valid ? `Added ${person?.name ?? email} to the invite` : `${value} is not a full email address`)
    return true
  }
  const removeChip = (id: string) => {
    const chip = chips.find((c) => c.id === id)
    setChips((list) => list.filter((c) => c.id !== id))
    if (chip) setLive(`Took ${chip.name ?? chip.email} off the invite`)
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
      setLive(`Invited ${added.length} ${added.length === 1 ? 'person' : 'people'}: ${roleLabel[inviteRole].toLowerCase()}`)
    } catch {
      setInviteError('The invite did not go out. Check the connection and press Invite again.')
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
    setLive(`${who?.name ?? who?.email}: ${roleLabel[role].toLowerCase()}`)
  }
  const remove = (member: ShareAccessMember) => {
    const index = members.findIndex((m) => m.id === member.id)
    setMembers(members.filter((m) => m.id !== member.id))
    setRemoved({ member, index })
    setLive(`${member.name ?? member.email} no longer has access`)
    later(() => setRemoved(null), 8000)
  }
  const undo = () => {
    if (!removed) return
    const next = [...members]
    next.splice(Math.min(removed.index, next.length), 0, removed.member)
    setMembers(next)
    setFresh([removed.member.id])
    setLive(`${removed.member.name ?? removed.member.email} has access again`)
    setRemoved(null)
  }
  const copy = async () => {
    const ok = await copier.copy(link)
    if (ok) { onCopyLink?.(link); setLive('Link copied') } else setLive('The link could not be copied')
  }
  const changeAccess = (v: ShareGeneralAccess) => {
    setAccess(v)
    setLive(v === 'link' ? 'Anyone with the link can open it' : 'Only invited people can open it')
  }
  const height = reduced ? { initial: false as const, exit: { opacity: 0 } } : { initial: { height: 0, opacity: 0 }, exit: { height: 0, opacity: 0 } }
  const heightAnimate = { height: 'auto', opacity: 1 }
  const heightTransition = reduced ? transitions.instant : transitions.collapse
  const listId = `${uid}-list`
  const errorId = `${uid}-error`
  const roleOptions = roleOrder.map((r) => ({ value: r, label: roleLabel[r] }))

  const hasChips = validChips.length > 0

  return (
    <aside data-house="" className={cx(s.panel, className)} style={style} aria-label={`Share “${title}”`}>
      <h2 className={s.title}>Share “{title}”</h2>

      <div>
        <div className={s.fieldWrap}>
          <div className={cx(s.field, (hasInvalid || notice) && s.fieldInvalid)} onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
            <AnimatePresence initial={false}>
              {chips.map((c) => {
                const invalid = !c.valid
                const isMarked = marked && c.id === chips[chips.length - 1].id
                return (
                  <motion.span key={c.id} layout={!reduced} className={cx(s.chip, invalid && s.chipInvalid, isMarked && s.chipMarked)} initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} transition={reduced ? transitions.instant : transitions.press}>
                    {invalid ? <AlertCircle size={iconSize.sm} aria-hidden="true" /> : <Avatar name={c.name ?? c.email} src={c.src} size="sm" className={s.chipAvatar} aria-hidden="true" />}
                    <span className={s.chipLabel}>{c.name ?? c.email}</span>
                    <button type="button" className={s.chipRemove} aria-label={`Remove ${c.name ?? c.email}`} onClick={(e) => { e.stopPropagation(); removeChip(c.id) }}><X size={iconSize.sm} aria-hidden="true" /></button>
                  </motion.span>
                )
              })}
            </AnimatePresence>
            <input
              className={s.input} type="text" autoComplete="off" spellCheck={false} aria-label="Email to invite" placeholder={chips.length ? '' : 'Invite by name or email'}
              aria-invalid={!!fieldError} aria-describedby={fieldError ? errorId : undefined} aria-autocomplete="list" aria-controls={open ? listId : undefined} aria-activedescendant={open ? `${uid}-opt-${active}` : undefined}
              value={text} onChange={(e) => { setText(e.target.value); setActive(0); setMarked(false); setNotice('') }} onKeyDown={onKeyDown} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            />
          </div>
          <AnimatePresence>
            {open && (
              <motion.ul id={listId} role="listbox" aria-label="Suggestions" className={s.suggestions} style={{ transformOrigin: 'top' }} {...(reduced ? { initial: false, exit: { opacity: 0 } } : popover('bottom'))} transition={{ ...popover('bottom').transition, opacity: transitions.instant, filter: transitions.instant }}>
                <GlideHighlight selector={'[role="option"][aria-selected="true"]'} className={s.highlight} />
                {suggestions.map((p, i) => (
                  <li key={p.email} id={`${uid}-opt-${i}`} role="option" aria-selected={i === active} className={s.option} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => addChip(p.email, p)}>
                    <Avatar name={p.name ?? p.email} src={p.src} size="sm" aria-hidden="true" />
                    <span className={s.rowText}><span className={s.name}>{p.name ?? p.email}</span>{p.name && <span className={s.email}>{p.email}</span>}</span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence initial={false}>
          {(fieldError || inviteError) && (
            <motion.div key="error" className={s.clip} {...height} animate={heightAnimate} transition={heightTransition}>
              <p id={errorId} role="alert" className={s.error}><AlertCircle size={iconSize.md} aria-hidden="true" />{fieldError || inviteError}</p>
            </motion.div>
          )}
          {hasChips && (
            <motion.div key="invite" className={s.clip} {...height} animate={heightAnimate} transition={heightTransition}>
              <div className={s.inviteRow}>
                <RoleMenu value={inviteRole} label="Role for invited people" options={roleOptions} onChange={(v) => setInviteRole(v as ShareRole)} />
                <Button size="sm" loading={sending} onClick={() => void send()}>{validChips.length === 1 ? 'Send invite' : `Send ${validChips.length} invites`}</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <section aria-labelledby={`${uid}-people`}>
        <h3 id={`${uid}-people`} className={s.blockTitle}>People with access <span className={s.count}><AnimatedCounter value={members.length} /></span></h3>
        <ul className={s.list} aria-label="People with access">
          <AnimatePresence initial={false}>
            {members.map((m) => {
              const isOwner = m.role === 'owner'
              const display = m.name ?? m.email
              return (
                <motion.li key={m.id} className={s.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={heightAnimate} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={heightTransition}>
                  <div className={cx(s.row, fresh.includes(m.id) && s.fresh)}>
                    <Avatar name={display} src={m.src} aria-hidden="true" />
                    <span className={s.rowText}>
                      <span className={s.name}>{display}{m.id === selfId && <span className={s.you}> (you)</span>}</span>
                      <span className={s.email}>{m.pending ? 'Invite sent' : m.email}</span>
                    </span>
                    {isOwner ? (
                      <span className={s.ownerLabel}>Owner</span>
                    ) : (
                      <RoleMenu
                        value={m.role} label={`Role for ${display}`} options={roleOptions} onChange={(v) => changeRole(m.id, v as ShareRole)}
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
                <Button size="sm" variant="ghost" onClick={undo}>Undo</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section aria-labelledby={`${uid}-link`}>
        <h3 id={`${uid}-link`} className={s.blockTitle}>General access</h3>
        <Segmented<ShareGeneralAccess>
          label="Link access"
          value={access}
          onChange={changeAccess}
          options={[
            { value: 'restricted', label: 'Invited only', icon: <Lock size={iconSize.sm} aria-hidden="true" /> },
            { value: 'link', label: 'Anyone with link', icon: <Globe size={iconSize.sm} aria-hidden="true" /> },
          ]}
        />
        <div className={s.accessLine}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={access} className={s.description} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
              {access === 'link' ? 'No sign-in needed to open it.' : 'People sign in to open it.'}
            </motion.span>
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {access === 'link' && (
              <motion.span key="role" className={s.linkRole} initial={reduced ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 8 }} transition={reduced ? transitions.instant : transitions.spring}>
                <RoleMenu value={linkRole} label="Link role" options={roleOptions} onChange={(v) => setLinkRole(v as ShareRole)} />
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </section>

      <footer className={s.foot}>
        <Button variant="secondary" status={copier.state === 'copied' ? 'success' : copier.state === 'error' ? 'error' : 'idle'} successLabel="Link copied" errorLabel="Copy failed" onClick={() => void copy()}>
          <Link2 size={iconSize.md} aria-hidden="true" />Copy link
        </Button>
        <Button variant={hasChips ? 'secondary' : 'primary'} onClick={onDone}>Done</Button>
      </footer>
      <p className={s.visuallyHidden} role="status" aria-live="polite">{live}</p>
    </aside>
  )
}

/** A sample project header with the share panel under it. The Share button hides and shows the panel. */
export function AccessPanelDemo() {
  const reduced = useReducedMotion()
  const [open, setOpen] = useState(false)
  const share = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); share.current?.focus() }
  return (
    // Escape closes the panel after anything inside it (a role menu, a typed name) has had its turn.
    <div data-house="" className={s.demo} onKeyDown={(event) => { if (open && event.key === 'Escape' && !event.defaultPrevented) close() }}>
      <div className={s.doc}>
        <FileText size={iconSize.md} aria-hidden="true" className={s.docIcon} />
        <span className={s.docTitle}>Atlas roadmap</span>
        <span className={s.docFaces}><AvatarGroup members={sampleMembers.map((m) => ({ name: m.name ?? m.email }))} size="sm" /></span>
        <Button ref={share} size="sm" variant={open ? 'soft' : 'secondary'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>Share</Button>
      </div>
      <div className={s.slot}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="panel" style={{ transformOrigin: 'top right' }} {...(reduced ? { initial: false, exit: { opacity: 0 } } : popover('bottom'))} transition={{ ...popover('bottom').transition, opacity: transitions.instant, filter: transitions.instant }}>
              <AccessPanel onDone={close} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
