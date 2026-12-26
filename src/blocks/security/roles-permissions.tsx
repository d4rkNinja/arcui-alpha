'use client'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, CreditCard, Folder, KeyRound, Minus, Shield, Users, type LucideIcon } from 'lucide-react'
import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../../design-system/motion/presets'
import { duration, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Swap } from '../../components/kit/kit'
import s from './roles-permissions.module.css'

/** Granted permission keys per role id, as `group:permission`. */
export type Matrix = Record<string, string[]>

interface Role { id: string; name: string; people: number; locked?: boolean }
interface Perm { id: string; name: string }
interface Group { id: string; name: string; icon: LucideIcon; perms: Perm[] }

const GROUPS: Group[] = [
  { id: 'projects', name: 'Projects', icon: Folder, perms: [{ id: 'view', name: 'View projects' }, { id: 'create', name: 'Create projects' }, { id: 'edit', name: 'Edit project settings' }, { id: 'delete', name: 'Delete projects' }] },
  { id: 'members', name: 'Members', icon: Users, perms: [{ id: 'invite', name: 'Invite members' }, { id: 'roles', name: 'Change member roles' }, { id: 'remove', name: 'Remove members' }] },
  { id: 'billing', name: 'Billing', icon: CreditCard, perms: [{ id: 'invoices', name: 'View invoices' }, { id: 'methods', name: 'Manage payment methods' }, { id: 'plan', name: 'Change plan' }] },
  { id: 'security', name: 'Security', icon: Shield, perms: [{ id: 'sso', name: 'Configure single sign-on' }, { id: 'audit', name: 'View audit log' }, { id: 'keys', name: 'Manage API keys' }] },
]
const keyOf = (g: Group, p: Perm) => `${g.id}:${p.id}`
const ALL = GROUPS.flatMap((g) => g.perms.map((p) => keyOf(g, p)))
const ROLES: Role[] = [
  { id: 'owner', name: 'Owner', people: 1, locked: true },
  { id: 'admin', name: 'Admin', people: 3 },
  { id: 'editor', name: 'Editor', people: 8 },
  { id: 'viewer', name: 'Viewer', people: 14 },
  { id: 'billing', name: 'Billing', people: 2 },
]
const GRANTED: Matrix = {
  owner: ALL,
  admin: ['projects:view', 'projects:create', 'projects:edit', 'projects:delete', 'members:invite', 'members:roles', 'members:remove', 'billing:invoices', 'security:audit', 'security:keys'],
  editor: ['projects:view', 'projects:create', 'projects:edit', 'members:invite'],
  viewer: ['projects:view'],
  billing: ['billing:invoices', 'billing:methods', 'billing:plan'],
}
const MAX_ROLES = 8
const SAVE_MS = Math.round(duration.considered * 1000 * 3)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export interface RolesPermissionsProps {
  /** Heading shown at the top. */
  title?: string
  /** Workspace name shown in the summary line. */
  workspace?: string
  /** Called with the saved matrix after Save changes. The sample simulates the request. */
  onSave?: (matrix: Matrix) => void
}

/** A permissions matrix with role columns, collapsible groups, group toggles, role duplication and a review bar for unsaved changes. Roles and grants are sample data. */
export function RolesPermissions({ title = 'Roles and permissions', workspace = 'Kestrel Analytics', onSave }: RolesPermissionsProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const [roles, setRoles] = useState<Role[]>(ROLES)
  const [savedRoles, setSavedRoles] = useState<Role[]>(ROLES)
  const [draft, setDraft] = useState<Matrix>(GRANTED)
  const [saved, setSaved] = useState<Matrix>(GRANTED)
  const [open, setOpen] = useState<Record<string, boolean>>({ projects: true, members: true, billing: true, security: true })
  const [active, setActive] = useState({ row: `g-${GROUPS[0].id}`, col: ROLES[0].id })
  const [hotCol, setHotCol] = useState<string | null>(null)
  const [ripple, setRipple] = useState<{ role: string; group: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const [ready, setReady] = useState(false)
  const cells = useRef(new Map<string, HTMLButtonElement>())
  const copies = useRef(0)

  useEffect(() => setReady(true), [])

  const has = (roleId: string, key: string) => draft[roleId]?.includes(key) ?? false
  const wasSaved = (roleId: string, key: string) => saved[roleId]?.includes(key) ?? false
  const groupState = (roleId: string, g: Group): boolean | 'mixed' => {
    const n = g.perms.filter((p) => has(roleId, keyOf(g, p))).length
    return n === g.perms.length ? true : n === 0 ? false : 'mixed'
  }
  const roleChanges = (roleId: string) => ALL.filter((k) => has(roleId, k) !== wasSaved(roleId, k)).length
  const changes = roles.reduce((n, r) => n + roleChanges(r.id), 0)
  const members = roles.reduce((n, r) => n + r.people, 0)

  const setKeys = (roleId: string, keys: string[], on: boolean) =>
    setDraft((d) => ({ ...d, [roleId]: on ? [...new Set([...(d[roleId] ?? []), ...keys])] : (d[roleId] ?? []).filter((k) => !keys.includes(k)) }))

  const togglePerm = (role: Role, g: Group, p: Perm) => {
    if (role.locked) return
    const on = !has(role.id, keyOf(g, p))
    setRipple(null)
    setKeys(role.id, [keyOf(g, p)], on)
    setNote(`${role.name} ${on ? 'can now' : 'can no longer'} ${p.name.toLowerCase()}.`)
  }
  const toggleGroup = (role: Role, g: Group) => {
    if (role.locked) return
    const on = groupState(role.id, g) !== true
    setRipple({ role: role.id, group: g.id })
    setKeys(role.id, g.perms.map((p) => keyOf(g, p)), on)
    setNote(`${on ? 'Granted' : 'Removed'} all ${g.name.toLowerCase()} permissions for ${role.name}.`)
  }

  // Keyboard map: rows are the visible group and permission rows, columns are roles.
  const navRows = GROUPS.flatMap((g) => [{ key: `g-${g.id}` }, ...(open[g.id] ? g.perms.map((p) => ({ key: `p-${keyOf(g, p)}` })) : [])])
  const activeRow = navRows.some((r) => r.key === active.row) ? active.row : navRows[0].key
  const activeCol = roles.some((r) => r.id === active.col) ? active.col : roles[0].id
  const focusCell = (r: number, c: number) => {
    const row = navRows[r]
    const role = roles[c]
    if (!row || !role) return
    setActive({ row: row.key, col: role.id })
    cells.current.get(`${row.key}|${role.id}`)?.focus()
  }
  const onCellKey = (e: KeyboardEvent, r: number, c: number) => {
    const lastR = navRows.length - 1
    const lastC = roles.length - 1
    let nr = r
    let nc = c
    switch (e.key) {
      case 'ArrowRight': nc = Math.min(lastC, c + 1); break
      case 'ArrowLeft': nc = Math.max(0, c - 1); break
      case 'ArrowDown': nr = Math.min(lastR, r + 1); break
      case 'ArrowUp': nr = Math.max(0, r - 1); break
      case 'Home': nc = 0; if (e.ctrlKey) nr = 0; break
      case 'End': nc = lastC; if (e.ctrlKey) nr = lastR; break
      default: return
    }
    e.preventDefault()
    focusCell(nr, nc)
  }

  const duplicate = (role: Role) => {
    if (roles.length >= MAX_ROLES) return
    const base = `${role.name} copy`
    let name = base
    let n = 2
    while (roles.some((r) => r.name === name)) name = `${base} ${n++}`
    const id = `${uid}-copy-${copies.current++}`
    setRoles((list) => [...list, { id, name, people: 0 }])
    setDraft((d) => ({ ...d, [id]: [...(d[role.id] ?? [])] }))
    setNote(`${name} added with the same permissions as ${role.name}.`)
  }
  const removeRole = (role: Role) => {
    setRoles((list) => list.filter((r) => r.id !== role.id))
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== role.id)))
    setNote(`${role.name} removed.`)
  }
  const resetRole = (role: Role) => setDraft((d) => ({ ...d, [role.id]: [...(saved[role.id] ?? [])] }))
  const discard = () => {
    setRoles(savedRoles)
    setDraft(saved)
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

  const pop = (delay: number) => (reduced || !ready ? { initial: false as const, transition: { duration: 0 } } : { initial: { opacity: 0, scale: 0.6 }, transition: { ...transitions.press, delay } })
  const rowGroupMotion = reduced ? { ...collapse, transition: { duration: 0 } } : collapse
  const renderCell = ({ role, rowKey, rowIndex, colIndex, state, changed, label, delay, onToggle }: { role: Role; rowKey: string; rowIndex: number; colIndex: number; state: boolean | 'mixed'; changed: boolean; label: string; delay: number; onToggle: () => void }) => {
    const p = pop(delay)
    return (
      <div role="gridcell" className={s.cell} data-hot={hotCol === role.id || undefined} onPointerEnter={() => setHotCol(role.id)}>
        <button
          ref={(node) => { if (node) cells.current.set(`${rowKey}|${role.id}`, node); else cells.current.delete(`${rowKey}|${role.id}`) }}
          type="button"
          role="checkbox"
          className={s.check}
          aria-checked={state}
          aria-disabled={role.locked || undefined}
          aria-label={label}
          tabIndex={rowKey === activeRow && role.id === activeCol ? 0 : -1}
          onFocus={() => setActive({ row: rowKey, col: role.id })}
          onClick={onToggle}
          onKeyDown={(e) => onCellKey(e, rowIndex, colIndex)}
        >
          <span className={s.box}>
            {state !== false && (
              <motion.span key={String(state)} className={s.mark} initial={p.initial} animate={{ opacity: 1, scale: 1 }} transition={p.transition}>
                {state === 'mixed' ? <Minus size={12} strokeWidth={3} aria-hidden="true" /> : <Check size={12} strokeWidth={3} aria-hidden="true" />}
              </motion.span>
            )}
          </span>
        </button>
        <AnimatePresence initial={false}>
          {changed && <motion.span key="dot" className={s.dot} initial={reduced ? false : { opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press} aria-hidden="true" />}
        </AnimatePresence>
      </div>
    )
  }

  return (
    <div className={s.frame}>
      <section className={s.root} aria-label={title}>
        <header className={s.head}>
          <div>
            <h3 className={s.title}>{title}</h3>
            <p className={s.sub}>{workspace} · <strong>{members}</strong> members across <strong>{roles.length}</strong> roles</p>
          </div>
          <div className={s.avatars} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <img key={i} className={s.avatar} src={v2Avatar(i)} alt="" />)}
            <span className={s.more}>+{Math.max(0, members - 4)}</span>
          </div>
        </header>

        <div className={s.scroll} role="region" aria-label="Permission matrix" tabIndex={-1}>
          <div role="treegrid" aria-label="Permissions by role" aria-rowcount={navRows.length + 1} className={s.grid} style={{ '--n': roles.length } as CSSProperties} onPointerLeave={() => setHotCol(null)}>
            <div role="row" className={`${s.row} ${s.headRow}`}>
              <div role="columnheader" className={`${s.cell} ${s.label}`}>Permission</div>
              {roles.map((role) => {
                const isNew = !savedRoles.some((r) => r.id === role.id)
                return (
                  <div key={role.id} role="columnheader" className={s.cell} data-hot={hotCol === role.id || undefined}>
                    <div className={s.roleHead}>
                      <Dropdown.Root>
                        <Dropdown.Trigger asChild>
                          <button type="button" className={s.roleBtn} aria-label={`${role.name} role options`}>
                            {role.locked && <KeyRound size={14} aria-hidden="true" />}
                            <span className={s.roleName}>{role.name}</span>
                            <ChevronDown size={14} className={s.chev} aria-hidden="true" />
                          </button>
                        </Dropdown.Trigger>
                        <Dropdown.Portal>
                          <Dropdown.Content className={s.menu} align="center" sideOffset={4}>
                            <Dropdown.Item className={s.menuItem} disabled={roles.length >= MAX_ROLES} onSelect={() => duplicate(role)}>Duplicate role</Dropdown.Item>
                            <Dropdown.Item className={s.menuItem} disabled={role.locked || roleChanges(role.id) === 0} onSelect={() => resetRole(role)}>Reset changes</Dropdown.Item>
                            {isNew && <Dropdown.Item className={s.menuItem} onSelect={() => removeRole(role)}>Remove role</Dropdown.Item>}
                          </Dropdown.Content>
                        </Dropdown.Portal>
                      </Dropdown.Root>
                      <span className={s.people}>{plural(role.people, 'person', 'people')}</span>
                    </div>
                  </div>
                )
              })}
            </div>

            {GROUPS.map((g) => {
              const Icon = g.icon
              const gi = navRows.findIndex((r) => r.key === `g-${g.id}`)
              return (
                <div key={g.id} role="rowgroup">
                  <div role="row" className={s.row} aria-level={1} aria-expanded={open[g.id]}>
                    <div role="rowheader" className={`${s.cell} ${s.label}`}>
                      <button type="button" className={s.toggle} aria-expanded={open[g.id]} aria-label={`${open[g.id] ? 'Collapse' : 'Expand'} ${g.name}`} onClick={() => setOpen((o) => ({ ...o, [g.id]: !o[g.id] }))}>
                        <ChevronDown size={14} aria-hidden="true" />
                      </button>
                      <Icon size={16} className={s.groupIcon} aria-hidden="true" />
                      <span className={s.groupName}>{g.name}</span>
                      <span className={s.count}>{g.perms.length}</span>
                    </div>
                    {roles.map((role, ci) => (
                      <Fragment key={role.id}>
                        {renderCell({ role, rowKey: `g-${g.id}`, rowIndex: gi, colIndex: ci, state: groupState(role.id, g), changed: g.perms.some((p) => has(role.id, keyOf(g, p)) !== wasSaved(role.id, keyOf(g, p))), label: `All ${g.name.toLowerCase()} permissions for ${role.name}`, delay: 0, onToggle: () => toggleGroup(role, g) })}
                      </Fragment>
                    ))}
                  </div>
                  <AnimatePresence initial={false}>
                    {open[g.id] && (
                      <motion.div key="perms" className={s.rowGroup} role="presentation" {...rowGroupMotion}>
                        {g.perms.map((p, pi) => {
                          const rowKey = `p-${keyOf(g, p)}`
                          const ri = navRows.findIndex((r) => r.key === rowKey)
                          return (
                            <div key={p.id} role="row" aria-level={2} className={s.row}>
                              <div role="rowheader" className={`${s.cell} ${s.label} ${s.permLabel}`}><span className={s.permName}>{p.name}</span></div>
                              {roles.map((role, ci) => (
                                <Fragment key={role.id}>
                                  {renderCell({ role, rowKey, rowIndex: ri, colIndex: ci, state: has(role.id, keyOf(g, p)), changed: has(role.id, keyOf(g, p)) !== wasSaved(role.id, keyOf(g, p)), label: `${p.name} for ${role.name}`, delay: ripple && ripple.role === role.id && ripple.group === g.id ? pi * stagger.item : 0, onToggle: () => togglePerm(role, g, p) })}
                                </Fragment>
                              ))}
                            </div>
                          )
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </div>

        <div className={s.foot}>
          <span><KeyRound size={14} aria-hidden="true" />Owners always have every permission</span>
          <span><span className={s.footDot} aria-hidden="true" />Unsaved change</span>
        </div>

        <AnimatePresence>
          {changes > 0 && (
            <motion.div key="review" className={s.review} role="region" aria-label="Review changes" initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }} transition={reduced ? { duration: 0 } : transitions.spring}>
              <span className={s.reviewText}><Swap id={changes}>{plural(changes, 'unsaved change', 'unsaved changes')}</Swap></span>
              <div className={s.actions}>
                <button type="button" className={s.btn} onClick={discard} disabled={saving}>Discard</button>
                <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={save} disabled={saving}>
                  {saving && <span className={s.spinner} aria-hidden="true" />}
                  {saving ? 'Saving' : 'Save changes'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <span className={s.sr} role="status" aria-live="polite">{note}</span>
      </section>
    </div>
  )
}
