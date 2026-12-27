'use client'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, ChevronDown, KeyRound, Minus, Check, Package, Receipt, Snowflake, MoreHorizontal, type LucideIcon } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import s from './roles-permissions.module.css'

/** Granted permission keys per role id, as `group:permission`. */
export type Matrix = Record<string, string[]>

interface Role { id: string; name: string; people: number; locked?: boolean }
interface Perm { id: string; name: string }
interface Group { id: string; name: string; icon: LucideIcon; perms: Perm[] }

const GROUPS: Group[] = [
  { id: 'recipes', name: 'Recipes', icon: BookOpen, perms: [{ id: 'view', name: 'Read any recipe' }, { id: 'draft', name: 'Draft a seasonal flavour' }, { id: 'publish', name: 'Put a flavour on the menu' }, { id: 'retire', name: 'Retire a flavour' }] },
  { id: 'production', name: 'Production', icon: Snowflake, perms: [{ id: 'start', name: 'Start a batch' }, { id: 'targets', name: 'Change freezer temperatures' }, { id: 'discard', name: 'Throw away a batch' }] },
  { id: 'stock', name: 'Stock', icon: Package, perms: [{ id: 'levels', name: 'See stock levels' }, { id: 'receive', name: 'Book in ingredient deliveries' }, { id: 'writeoff', name: 'Write off melted stock' }] },
  { id: 'sales', name: 'Sales', icon: Receipt, perms: [{ id: 'preorders', name: 'Take pre-orders' }, { id: 'refund', name: 'Refund an order' }, { id: 'prices', name: 'Set pint prices' }] },
]
const keyOf = (g: Group, p: Perm) => `${g.id}:${p.id}`
const ALL = GROUPS.flatMap((g) => g.perms.map((p) => keyOf(g, p)))
const ROLES: Role[] = [
  { id: 'head', name: 'Head churner', people: 4, locked: true },
  { id: 'lead', name: 'Flavour lead', people: 5 },
  { id: 'counter', name: 'Counter staff', people: 11 },
  { id: 'driver', name: 'Van driver', people: 6 },
  { id: 'auditor', name: 'Stock auditor', people: 7 },
]
const GRANTED: Matrix = {
  head: ALL,
  lead: ['recipes:view', 'recipes:draft', 'recipes:publish', 'recipes:retire', 'production:start', 'production:targets', 'stock:levels'],
  counter: ['recipes:view', 'stock:levels', 'sales:preorders'],
  driver: ['recipes:view', 'stock:levels', 'stock:receive'],
  auditor: ['recipes:view', 'stock:levels', 'stock:writeoff'],
}
const PEOPLE = ['Odalys Fenwick', 'Tobias Marrin', 'Linnea Okafor', 'Perrin Aldous', 'Wrenna Sato', 'Caspian Doyle']
const MAX_ROLES = 8
const SAVE_MS = Math.round(duration.considered * 1000 * 3)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export interface RolesPermissionsProps {
  /** Heading shown in the header band. */
  title?: string
  /** Business name shown in the summary line. */
  workspace?: string
  /** Called with the saved grants after Save changes. The sample simulates the request. */
  onSave?: (matrix: Matrix) => void
}

/** A role index beside the selected role's permissions, with collapsible groups, group switches, role duplication and save actions in the header. Roles and grants are sample data. */
export function RolesPermissions({ title = 'Who can do what', workspace = 'Tallowfield Creamery', onSave }: RolesPermissionsProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const [roles, setRoles] = useState<Role[]>(ROLES)
  const [savedRoles, setSavedRoles] = useState<Role[]>(ROLES)
  const [draft, setDraft] = useState<Matrix>(GRANTED)
  const [saved, setSaved] = useState<Matrix>(GRANTED)
  const [open, setOpen] = useState<Record<string, boolean>>({ recipes: true, production: true, stock: true, sales: true })
  const [roleId, setRoleId] = useState(ROLES[1].id)
  const [activeRow, setActiveRow] = useState(`g-${GROUPS[0].id}`)
  const [ripple, setRipple] = useState<{ role: string; group: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const rows = useRef(new Map<string, HTMLButtonElement>())
  const roleBtns = useRef<Array<HTMLButtonElement | null>>([])
  const copies = useRef(0)

  const role = roles.find((r) => r.id === roleId) ?? roles[0]
  const has = (rid: string, key: string) => draft[rid]?.includes(key) ?? false
  const wasSaved = (rid: string, key: string) => saved[rid]?.includes(key) ?? false
  const groupState = (rid: string, g: Group): boolean | 'mixed' => {
    const n = g.perms.filter((p) => has(rid, keyOf(g, p))).length
    return n === g.perms.length ? true : n === 0 ? false : 'mixed'
  }
  const roleChanges = (rid: string) => ALL.filter((k) => has(rid, k) !== wasSaved(rid, k)).length
  const changes = roles.reduce((n, r) => n + roleChanges(r.id), 0)
  const members = roles.reduce((n, r) => n + r.people, 0)
  const reach = (key: string) => roles.filter((r) => has(r.id, key)).length

  const setKeys = (rid: string, keys: string[], on: boolean) =>
    setDraft((d) => ({ ...d, [rid]: on ? [...new Set([...(d[rid] ?? []), ...keys])] : (d[rid] ?? []).filter((k) => !keys.includes(k)) }))

  const togglePerm = (r: Role, g: Group, p: Perm) => {
    if (r.locked) return
    const on = !has(r.id, keyOf(g, p))
    setRipple(null)
    setKeys(r.id, [keyOf(g, p)], on)
    setNote(`${r.name} ${on ? 'can now' : 'can no longer'} ${p.name.toLowerCase()}.`)
  }
  const toggleGroup = (r: Role, g: Group) => {
    if (r.locked) return
    const on = groupState(r.id, g) !== true
    setRipple({ role: r.id, group: g.id })
    setKeys(r.id, g.perms.map((p) => keyOf(g, p)), on)
    setNote(`${on ? 'Turned on' : 'Turned off'} every ${g.name.toLowerCase()} permission for ${r.name}.`)
  }

  // Keyboard map: the visible group and permission rows of the selected role, one switch per row.
  const navRows = GROUPS.flatMap((g) => [`g-${g.id}`, ...(open[g.id] ? g.perms.map((p) => `p-${keyOf(g, p)}`) : [])])
  const currentRow = navRows.includes(activeRow) ? activeRow : navRows[0]
  const onRowKey = (e: KeyboardEvent, index: number) => {
    const last = navRows.length - 1
    const next = e.key === 'ArrowDown' ? Math.min(last, index + 1) : e.key === 'ArrowUp' ? Math.max(0, index - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (next === null) return
    e.preventDefault()
    setActiveRow(navRows[next])
    rows.current.get(navRows[next])?.focus()
  }
  const onRoleKey = (e: KeyboardEvent, index: number) => {
    const last = roles.length - 1
    const next = e.key === 'ArrowDown' ? Math.min(last, index + 1) : e.key === 'ArrowUp' ? Math.max(0, index - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (next === null) return
    e.preventDefault()
    setRoleId(roles[next].id)
    roleBtns.current[next]?.focus()
  }

  const duplicate = (r: Role) => {
    if (roles.length >= MAX_ROLES) return
    const base = `${r.name} copy`
    let name = base
    let n = 2
    while (roles.some((x) => x.name === name)) name = `${base} ${n++}`
    const id = `${uid}-copy-${copies.current++}`
    setRoles((list) => [...list, { id, name, people: 0 }])
    setDraft((d) => ({ ...d, [id]: [...(d[r.id] ?? [])] }))
    setRoleId(id)
    setNote(`${name} added with the same permissions as ${r.name}.`)
  }
  const removeRole = (r: Role) => {
    setRoles((list) => list.filter((x) => x.id !== r.id))
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== r.id)))
    if (roleId === r.id) setRoleId(roles[0].id === r.id ? roles[1].id : roles[0].id)
    setNote(`${r.name} removed.`)
  }
  const resetRole = (r: Role) => setDraft((d) => ({ ...d, [r.id]: [...(saved[r.id] ?? [])] }))
  const discard = () => {
    setRoles(savedRoles)
    setDraft(saved)
    if (!savedRoles.some((r) => r.id === roleId)) setRoleId(savedRoles[0].id)
    setNote('Changes discarded.')
  }
  const save = () => {
    setSaving(true)
    later(() => {
      setSaved(draft)
      setSavedRoles(roles)
      setSaving(false)
      setNote('Changes saved.')
      onSave?.(draft)
    }, SAVE_MS)
  }

  const thumbMove = (delay: number) => (reduced ? transitions.instant : { ...transitions.press, delay })
  const fade = reduced ? transitions.instant : transitions.enter
  const rowGroupMotion = reduced ? { ...collapse, transition: transitions.instant } : collapse
  const crew = Array.from({ length: Math.min(4, role.people) }, (_, i) => PEOPLE[(i + roles.indexOf(role)) % PEOPLE.length])

  const renderSwitch = ({ rowKey, index, state, label, locked, delay, kind, onToggle }: { rowKey: string; index: number; state: boolean | 'mixed'; label: string; locked?: boolean; delay: number; kind: 'switch' | 'checkbox'; onToggle: () => void }) => (
    <button
      ref={(node) => { if (node) rows.current.set(rowKey, node); else rows.current.delete(rowKey) }}
      type="button"
      role={kind}
      className={s.switch}
      aria-checked={state}
      aria-disabled={locked || undefined}
      aria-label={label}
      tabIndex={rowKey === currentRow ? 0 : -1}
      onFocus={() => setActiveRow(rowKey)}
      onClick={onToggle}
      onKeyDown={(e) => onRowKey(e, index)}
    >
      <span className={s.track}>
        <motion.span layout={!reduced} className={s.thumb} transition={thumbMove(delay)}>
          {state === true && <Check size={iconSize.xs} strokeWidth={3} aria-hidden="true" />}
          {state === 'mixed' && <Minus size={iconSize.xs} strokeWidth={3} aria-hidden="true" />}
        </motion.span>
      </span>
    </button>
  )

  return (
    <div className={s.frame} data-house>
      <section className={s.root} aria-label={title}>
        <header className={s.head}>
          <div className={s.headText}>
            <h3 className={s.title}>{title}</h3>
            <p className={s.sub}>{workspace} · <strong>{members}</strong> people in <strong>{roles.length}</strong> roles</p>
          </div>
          <AnimatePresence initial={false}>
            {changes > 0 && (
              <motion.div key="review" className={s.actions} role="group" aria-label="Review changes" initial={reduced ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.spring}>
                <span className={s.reviewText}><Swap id={changes}>{plural(changes, 'unsaved change', 'unsaved changes')}</Swap></span>
                <Button type="button" variant="secondary" size="sm" className={s.btn} onClick={discard} disabled={saving}>Discard</Button>
                <Button type="button" size="sm" onClick={save} disabled={saving}>
                  {saving && <span className={s.spinner} aria-hidden="true" />}
                  {saving ? 'Saving' : 'Save changes'}
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <div className={s.layout}>
          <div className={s.index}>
            <ul className={s.roleList} aria-label="Role list">
              {roles.map((r, i) => {
                const isNew = !savedRoles.some((x) => x.id === r.id)
                const n = roleChanges(r.id)
                const active = r.id === role.id
                return (
                  <li key={r.id} className={s.roleItem} data-active={active || undefined}>
                    <button ref={(node) => { roleBtns.current[i] = node }} type="button" className={s.roleBtn} aria-current={active ? 'true' : undefined} tabIndex={active ? 0 : -1} onClick={() => setRoleId(r.id)} onKeyDown={(e) => onRoleKey(e, i)}>
                      <span className={s.roleName}>{r.locked && <KeyRound size={iconSize.sm} aria-hidden="true" />}{r.name}</span>
                      <span className={s.people}>{r.people === 0 ? 'No people yet' : plural(r.people, 'person', 'people')}{n > 0 && <span className={s.changed}> · {n} changed</span>}</span>
                    </button>
                    <Dropdown.Root>
                      <Dropdown.Trigger asChild>
                        <Button type="button" variant="ghost" size="sm" iconOnly className={s.optBtn} aria-label={`${r.name} role options`}>
                          <MoreHorizontal size={iconSize.md} aria-hidden="true" />
                        </Button>
                      </Dropdown.Trigger>
                      <Dropdown.Portal>
                        <Dropdown.Content data-house className={s.menu} align="end" sideOffset={4}>
                          <Dropdown.Item className={s.menuItem} disabled={roles.length >= MAX_ROLES} onSelect={() => duplicate(r)}>Duplicate role</Dropdown.Item>
                          <Dropdown.Item className={s.menuItem} disabled={r.locked || roleChanges(r.id) === 0} onSelect={() => resetRole(r)}>Reset changes</Dropdown.Item>
                          {isNew && <Dropdown.Item className={s.menuItem} onSelect={() => removeRole(r)}>Remove role</Dropdown.Item>}
                        </Dropdown.Content>
                      </Dropdown.Portal>
                    </Dropdown.Root>
                  </li>
                )
              })}
            </ul>
          </div>

          <motion.div key={role.id} className={s.detail} role="region" aria-label={`${role.name} permissions`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <div className={s.detailHead}>
              <div>
                <h4 className={s.detailName}>{role.name}</h4>
                <p className={s.detailNote}>{role.locked ? 'Always has every permission and cannot be changed.' : `${plural(draft[role.id]?.length ?? 0, 'permission', 'permissions')} turned on`}</p>
              </div>
              <div className={s.crew} aria-hidden="true">{crew.map((name) => <img key={name} className={s.avatar} src={v2Avatar(name)} alt="" />)}</div>
            </div>

            {GROUPS.map((g) => {
              const Icon = g.icon
              const gKey = `g-${g.id}`
              const gi = navRows.indexOf(gKey)
              const gState = groupState(role.id, g)
              const onCount = g.perms.filter((p) => has(role.id, keyOf(g, p))).length
              const gChanged = g.perms.some((p) => has(role.id, keyOf(g, p)) !== wasSaved(role.id, keyOf(g, p)))
              return (
                <div key={g.id} className={s.group}>
                  <div className={s.groupHead}>
                    <button type="button" className={s.toggle} aria-expanded={open[g.id]} aria-label={`${open[g.id] ? 'Collapse' : 'Expand'} ${g.name}`} onClick={() => setOpen((o) => ({ ...o, [g.id]: !o[g.id] }))}>
                      <ChevronDown size={iconSize.sm} aria-hidden="true" />
                    </button>
                    <Icon size={iconSize.md} className={s.groupIcon} aria-hidden="true" />
                    <span className={s.groupName}>{g.name}</span>
                    <span className={s.count}>{onCount} of {g.perms.length} on</span>
                    <span className={s.allLabel} aria-hidden="true">All</span>
                    <span className={s.control}>
                      {renderSwitch({ rowKey: gKey, index: gi, state: gState, label: `All ${g.name.toLowerCase()} permissions for ${role.name}`, locked: role.locked, delay: 0, kind: 'checkbox', onToggle: () => toggleGroup(role, g) })}
                      <AnimatePresence initial={false}>{gChanged && <motion.span key="dot" className={s.dot} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.press} aria-hidden="true" />}</AnimatePresence>
                    </span>
                  </div>
                  <AnimatePresence initial={false}>
                    {open[g.id] && (
                      <motion.ul key="perms" className={s.perms} {...rowGroupMotion}>
                        {g.perms.map((p, pi) => {
                          const k = keyOf(g, p)
                          const rowKey = `p-${k}`
                          const changed = has(role.id, k) !== wasSaved(role.id, k)
                          return (
                            <li key={p.id} className={s.perm}>
                              <span className={s.permName}>{p.name}</span>
                              <span className={s.reach}>{reach(k)} of {roles.length} roles</span>
                              <span className={s.control}>
                                {renderSwitch({ rowKey, index: navRows.indexOf(rowKey), state: has(role.id, k), label: `${p.name} for ${role.name}`, locked: role.locked, delay: ripple && ripple.role === role.id && ripple.group === g.id ? pi * stagger.item : 0, kind: 'switch', onToggle: () => togglePerm(role, g, p) })}
                                <AnimatePresence initial={false}>{changed && <motion.span key="dot" className={s.dot} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.press} aria-hidden="true" />}</AnimatePresence>
                              </span>
                            </li>
                          )
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </motion.div>
        </div>

        <div className={s.foot}>
          <span><KeyRound size={iconSize.sm} aria-hidden="true" />The head churner always has every permission</span>
          <span><span className={s.footDot} aria-hidden="true" />Not saved yet</span>
        </div>
        <span className={s.sr} role="status" aria-live="polite">{note}</span>
      </section>
    </div>
  )
}
