'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Copy, CreditCard, Folder, KeyRound, Rocket, RotateCcw, Trash2, Users, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, pop, transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { ActionMenu } from '../../components/actions/action-menu/action-menu'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { UnsavedBar } from '../../components/feedback/unsaved-bar/unsaved-bar'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import s from './roles-permissions.module.css'

/** Granted permission keys per role id, as `group:permission`. */
export type Matrix = Record<string, string[]>

interface Role { id: string; name: string; people: number; locked?: boolean }
interface Perm { id: string; name: string }
interface Group { id: string; name: string; icon: LucideIcon; perms: Perm[] }

const GROUPS: Group[] = [
  { id: 'projects', name: 'Projects', icon: Folder, perms: [{ id: 'view', name: 'View projects' }, { id: 'create', name: 'Create projects' }, { id: 'edit', name: 'Edit project settings' }, { id: 'archive', name: 'Archive projects' }] },
  { id: 'deploys', name: 'Deploys', icon: Rocket, perms: [{ id: 'staging', name: 'Deploy to staging' }, { id: 'production', name: 'Deploy to production' }, { id: 'rollback', name: 'Roll back a release' }] },
  { id: 'members', name: 'Members', icon: Users, perms: [{ id: 'invite', name: 'Invite people' }, { id: 'roles', name: 'Change roles' }, { id: 'remove', name: 'Remove people' }] },
  { id: 'billing', name: 'Billing', icon: CreditCard, perms: [{ id: 'invoices', name: 'See invoices' }, { id: 'payment', name: 'Update payment details' }, { id: 'plan', name: 'Change plan' }] },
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
  admin: ALL.filter((k) => k !== 'billing:payment' && k !== 'billing:plan'),
  editor: ['projects:view', 'projects:create', 'projects:edit', 'deploys:staging', 'members:invite'],
  viewer: ['projects:view'],
  billing: ['billing:invoices', 'billing:payment', 'billing:plan'],
}
const PEOPLE = ['Maya Chen', 'Sam Okafor', 'Dana Reyes', 'Priya Natarajan', 'Jordan Reyes', 'Ava Mitchell']
const MAX_ROLES = 7
const SAVE_MS = 900
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export interface RolesPermissionsProps {
  /** Heading of the card. */
  title?: string
  /** Workspace name shown in the summary line. */
  workspace?: string
  /** Called with the saved grants after Save. The request is simulated; return a promise to keep the bar pending. */
  onSave?: (matrix: Matrix) => void | Promise<void>
}

/** The dot that marks a cell or role with an unsaved change. */
function Dot({ show }: { show: boolean }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {show && <motion.span key="dot" className={s.dot} aria-hidden="true" {...pop} transition={reduced ? transitions.instant : pop.transition} />}
    </AnimatePresence>
  )
}

/** Permission matrix: roles across, permissions down, group boxes that ripple, role duplication and a review bar while changes exist. Roles and grants are sample data. */
export function RolesPermissions({ title = 'Roles and permissions', workspace = 'Northline', onSave }: RolesPermissionsProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [roles, setRoles] = useState<Role[]>(ROLES)
  const [savedRoles, setSavedRoles] = useState<Role[]>(ROLES)
  const [draft, setDraft] = useState<Matrix>(GRANTED)
  const [saved, setSaved] = useState<Matrix>(GRANTED)
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const [picked, setPicked] = useState(ROLES[1].id)
  const [band, setBand] = useState('')
  const [cursor, setCursor] = useState(`g-${GROUPS[0].id}|${ROLES[1].id}`)
  const [note, setNote] = useState('')
  const [round, setRound] = useState(0)
  const table = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])
  const copies = useRef(0)
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])

  const selected = roles.some((r) => r.id === picked) ? picked : roles[0].id
  const has = (rid: string, key: string) => draft[rid]?.includes(key) ?? false
  const wasSaved = (rid: string, key: string) => saved[rid]?.includes(key) ?? false
  const isNew = (rid: string) => !savedRoles.some((r) => r.id === rid)
  const roleChanges = (rid: string) => ALL.filter((k) => has(rid, k) !== wasSaved(rid, k)).length
  const changedRoles = roles.filter((r) => isNew(r.id) || roleChanges(r.id) > 0)
  const changes = roles.reduce((n, r) => n + (isNew(r.id) ? 1 : roleChanges(r.id)), 0)
  const affected = changedRoles.reduce((n, r) => n + r.people, 0)
  const members = roles.reduce((n, r) => n + r.people, 0)

  const setKeys = (rid: string, keys: string[], on: boolean) =>
    setDraft((d) => ({ ...d, [rid]: on ? [...new Set([...(d[rid] ?? []), ...keys])] : (d[rid] ?? []).filter((k) => !keys.includes(k)) }))

  const togglePerm = (r: Role, g: Group, p: Perm) => {
    if (r.locked) return
    const on = !has(r.id, keyOf(g, p))
    setKeys(r.id, [keyOf(g, p)], on)
    setNote(`${r.name} ${on ? 'can now' : 'can no longer'} ${p.name.toLowerCase()}.`)
  }
  /** Changes land one row after the next so the eye can follow what a group box touched. */
  const toggleGroup = (r: Role, g: Group) => {
    if (r.locked) return
    const on = !g.perms.every((p) => has(r.id, keyOf(g, p)))
    const keys = g.perms.map((p) => keyOf(g, p)).filter((k) => has(r.id, k) !== on)
    timers.current.forEach(window.clearTimeout)
    if (reduced) setKeys(r.id, keys, on)
    else timers.current = keys.map((key, i) => window.setTimeout(() => setKeys(r.id, [key], on), i * stagger.item * 1000 * 2))
    setNote(`${on ? 'Turned on' : 'Turned off'} every ${g.name.toLowerCase()} permission for ${r.name}.`)
  }

  const duplicate = (r: Role) => {
    if (roles.length >= MAX_ROLES) return
    let name = `${r.name} copy`
    let n = 2
    while (roles.some((x) => x.name === name)) name = `${r.name} copy ${n++}`
    const id = `${uid}-copy-${copies.current++}`
    setRoles((list) => [...list, { id, name, people: 0 }])
    setDraft((d) => ({ ...d, [id]: [...(d[r.id] ?? [])] }))
    setPicked(id)
    setNote(`${name} added with the same permissions as ${r.name}.`)
  }
  const removeRole = (r: Role) => {
    setRoles((list) => list.filter((x) => x.id !== r.id))
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== r.id)))
    setNote(`${r.name} removed.`)
  }
  const resetRole = (r: Role) => setDraft((d) => ({ ...d, [r.id]: [...(saved[r.id] ?? [])] }))
  const discard = () => {
    timers.current.forEach(window.clearTimeout)
    setRoles(savedRoles)
    setDraft(saved)
    setRound((n) => n + 1)
    setNote('Changes discarded.')
  }
  const save = async () => {
    const matrix = draft
    const list = roles
    if (onSave) await onSave(matrix)
    else await new Promise<void>((resolve) => { timers.current.push(window.setTimeout(resolve, SAVE_MS)) })
    setSaved(matrix)
    setSavedRoles(list)
    setNote('Changes saved.')
    // The unsaved bar is about to leave with the focused Save button, so focus returns to the grid.
    if (document.activeElement?.closest(`.${s.dock}`)) table.current?.querySelector<HTMLElement>(`[data-cell="${activeCell}"]`)?.focus({ preventScroll: true })
  }

  // One tab stop for the whole grid; arrows move between boxes.
  const rowKeys = GROUPS.flatMap((g) => [`g-${g.id}`, ...(closed[g.id] ? [] : g.perms.map((p) => `p-${keyOf(g, p)}`))])
  const [cursorRow, cursorRole] = cursor.split('|')
  const activeCell = `${rowKeys.includes(cursorRow) ? cursorRow : rowKeys[0]}|${roles.some((r) => r.id === cursorRole) ? cursorRole : selected}`
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
    const id = (e.target as HTMLElement).dataset.cell
    if (!step || !id) return
    e.preventDefault()
    const [row, rid] = id.split('|')
    const nextRow = rowKeys[Math.max(0, Math.min(rowKeys.length - 1, rowKeys.indexOf(row) + step[0]))]
    const nextRole = roles[Math.max(0, Math.min(roles.length - 1, roles.findIndex((r) => r.id === rid) + step[1]))].id
    table.current?.querySelector<HTMLElement>(`[data-cell="${nextRow}|${nextRole}"]`)?.focus()
  }

  const cell = (rowKey: string, r: Role, label: string, checked: boolean | 'indeterminate', changed: boolean, toggle: () => void): ReactNode => {
    const id = `${rowKey}|${r.id}`
    return (
      <span key={r.id} role="cell" className={s.cell} data-selected={r.id === selected || undefined} data-band={band === r.id || undefined} onPointerEnter={() => setBand(r.id)}>
        <span className={s.box}>
          <Checkbox
            data-cell={id}
            aria-label={label}
            aria-disabled={r.locked || undefined}
            className={r.locked ? s.locked : undefined}
            tabIndex={id === activeCell || (r.id === selected && activeCell.startsWith(`${rowKey}|`)) ? 0 : -1}
            onFocus={() => setCursor(id)}
            checked={checked}
            onCheckedChange={toggle}
          />
          <Dot show={changed} />
        </span>
      </span>
    )
  }

  const rowMotion = reduced ? { ...collapse, transition: transitions.instant } : collapse

  return (
    <section className={s.root} data-house="" aria-label={title} style={{ '--roles': roles.length } as CSSProperties}>
      <header className={s.head}>
        <div className={s.headText}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}>{workspace}, {members} members across {roles.length} roles</p>
        </div>
        <AvatarGroup size="sm" max={4} label={`${workspace} members`} members={PEOPLE.map((name) => ({ name, src: v2Avatar(name) }))} />
      </header>

      <div className={s.picker}>
        <SegmentedControl label="Role" overflow="scroll" value={selected} onValueChange={setPicked} options={roles.map((r) => ({ value: r.id, label: r.name }))} />
      </div>

      <div ref={table} role="table" aria-label={`Permissions by role in ${workspace}`} className={s.table} onKeyDown={onKeyDown} onPointerLeave={() => setBand('')}>
        <div role="row" className={s.headRow}>
          <span role="columnheader" className={s.corner}>Permission</span>
          {roles.map((r) => (
            <span key={r.id} role="columnheader" className={s.roleHead} data-selected={r.id === selected || undefined} data-band={band === r.id || undefined} onPointerEnter={() => setBand(r.id)}>
              <ActionMenu
                align="center"
                shortcuts={false}
                announce={false}
                actions={[
                  { id: 'duplicate', label: 'Duplicate role', icon: <Copy size={iconSize.md} aria-hidden="true" />, disabled: roles.length >= MAX_ROLES, run: () => duplicate(r) },
                  { id: 'reset', label: 'Reset changes', icon: <RotateCcw size={iconSize.md} aria-hidden="true" />, disabled: r.locked || roleChanges(r.id) === 0, run: () => resetRole(r) },
                  ...(isNew(r.id) ? [{ id: 'remove', label: 'Remove role', icon: <Trash2 size={iconSize.md} aria-hidden="true" />, run: () => removeRole(r) }] : []),
                ]}
                trigger={
                  <Button type="button" variant="ghost" size="sm" className={s.roleButton} aria-label={`${r.name} role options`}>
                    <span className={s.roleLabel}>
                      {r.locked && <KeyRound size={iconSize.sm} aria-hidden="true" />}
                      <span className={s.roleName}>{r.name}</span>
                      <ChevronDown size={iconSize.xs} aria-hidden="true" />
                    </span>
                  </Button>
                }
              />
              <span className={s.people}>
                {(isNew(r.id) || roleChanges(r.id) > 0) && <span className={s.changedMark}><span className={s.sr}>Unsaved changes, </span></span>}
                {r.people === 0 ? 'No people yet' : plural(r.people, 'person', 'people')}
              </span>
            </span>
          ))}
        </div>

        {GROUPS.map((g) => {
          const Icon = g.icon
          const open = !closed[g.id]
          return (
            <div key={g.id} role="rowgroup">
              <div role="row" className={`${s.row} ${s.groupRow}`}>
                <span role="rowheader" className={s.name}>
                  {/* reuse-ok: a full-width group row is one disclosure hit area */}
                  <button type="button" className={s.groupButton} aria-expanded={open} onClick={() => setClosed((c) => ({ ...c, [g.id]: open }))}>
                    <ChevronDown className={s.chevron} size={iconSize.sm} aria-hidden="true" />
                    <Icon size={iconSize.md} aria-hidden="true" />
                    <span>{g.name}</span>
                    <span className={s.count}>{g.perms.length}</span>
                  </button>
                </span>
                {roles.map((r) => {
                  const on = g.perms.filter((p) => has(r.id, keyOf(g, p))).length
                  const changed = g.perms.some((p) => has(r.id, keyOf(g, p)) !== wasSaved(r.id, keyOf(g, p)))
                  return cell(`g-${g.id}`, r, `All ${g.name.toLowerCase()} permissions for ${r.name}`, on === g.perms.length ? true : on === 0 ? false : 'indeterminate', changed && !open, () => toggleGroup(r, g))
                })}
              </div>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div key="rows" role="presentation" className={s.clip} {...rowMotion}>
                    {g.perms.map((p) => {
                      const k = keyOf(g, p)
                      return (
                        <div key={p.id} role="row" className={s.row}>
                          <span role="rowheader" className={`${s.name} ${s.permName}`}>{p.name}</span>
                          {roles.map((r) => cell(`p-${k}`, r, `${p.name} for ${r.name}`, has(r.id, k), has(r.id, k) !== wasSaved(r.id, k), () => togglePerm(r, g, p)))}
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

      <div className={s.legend}>
        <span><KeyRound size={iconSize.sm} aria-hidden="true" />Owners always have every permission</span>
        <span><span className={s.changedMark} aria-hidden="true" />Unsaved change</span>
      </div>

      <div className={s.dock}>
        <UnsavedBar
          key={round}
          dirty={changes > 0}
          message={`${plural(changes, 'unsaved change', 'unsaved changes')}, affects ${plural(affected, 'person', 'people')}`}
          saveLabel="Save changes"
          onSave={save}
          onDiscard={discard}
        />
      </div>
      <span className={s.sr} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
