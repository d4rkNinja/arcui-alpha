'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'

const groups = { Projects: ['View', 'Edit', 'Delete'], Billing: ['View invoices', 'Change plan'], Members: ['Invite', 'Remove'] }
type Matrix = Record<string, string[]>
const start: Matrix = { Admin: Object.entries(groups).flatMap(([g, p]) => p.map((x) => `${g}:${x}`)), Editor: ['Projects:View', 'Projects:Edit'], Viewer: ['Projects:View'] }

/** A permissions matrix with group toggles, role duplication and a review bar before saving. */
export function RolesPermissions({ onSave }: { onSave?: (m: Matrix) => void }) {
  const [saved, setSaved] = useState(start)
  const [draft, setDraft] = useState(start)
  const roles = Object.keys(draft)
  const changes = roles.reduce((n, r) => { const a = new Set(saved[r]), b = new Set(draft[r]); return n + [...b].filter((x) => !a.has(x)).length + [...a].filter((x) => !b.has(x)).length + (saved[r] ? 0 : 1) }, 0)
  const set = (role: string, keys: string[], on: boolean) => setDraft({ ...draft, [role]: on ? [...new Set([...draft[role], ...keys])] : draft[role].filter((k) => !keys.includes(k)) })
  return (
    <Panel title="Roles and permissions" actions={<Button size="sm" variant="secondary" onClick={() => setDraft({ ...draft, [`Custom ${roles.length - 2}`]: [...draft.Editor] })} disabled={roles.length >= 5}>Duplicate Editor</Button>}>
      <div className={kit.scroll} tabIndex={0} role="region" aria-label="Permission matrix">
        <table className={kit.table}>
          <thead><tr><th>Permission</th>{roles.map((r) => <th key={r}>{r}</th>)}</tr></thead>
          <tbody>
            {Object.entries(groups).flatMap(([group, perms]) => [
              <tr key={group}>
                <th scope="row">{group} (all)</th>
                {roles.map((r) => { const keys = perms.map((p) => `${group}:${p}`); return <td key={r}><Checkbox aria-label={`All ${group} for ${r}`} disabled={r === 'Admin'} checked={keys.every((k) => draft[r].includes(k))} onCheckedChange={(v) => set(r, keys, v === true)} /></td> })}
              </tr>,
              ...perms.map((p) => (
                <tr key={group + p}>
                  <td style={{ paddingInlineStart: 'var(--space-8)' }}>{p}</td>
                  {roles.map((r) => <td key={r}><motion.span key={String(draft[r].includes(`${group}:${p}`))} initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={transitions.press} style={{ display: 'inline-block' }}><Checkbox aria-label={`${group} ${p} for ${r}`} disabled={r === 'Admin'} checked={draft[r].includes(`${group}:${p}`)} onCheckedChange={(v) => set(r, [`${group}:${p}`], v === true)} /></motion.span></td>)}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
      {changes > 0 && <Row between className={kit.tile} style={{ flexDirection: 'row' }}><span role="status"><Swap id={changes}>{changes} unsaved changes</Swap></span><Row><Button size="sm" variant="ghost" onClick={() => setDraft(saved)}>Discard</Button><Button size="sm" onClick={() => { setSaved(draft); onSave?.(draft) }}>Save</Button></Row></Row>}
    </Panel>
  )
}
