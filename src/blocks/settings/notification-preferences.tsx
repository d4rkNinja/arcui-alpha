'use client'
import { useState } from 'react'
import { kit, Panel, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'

const events = ['Mentions', 'Assignments', 'Comments', 'Releases']
const channels = ['Email', 'Push', 'Chat']

/** Event by channel routing with column toggles, row mute, autosave and undo. */
export function NotificationPreferences() {
  const [on, setOn] = useState<string[]>(['Mentions:Email', 'Mentions:Push', 'Assignments:Email'])
  const [prev, setPrev] = useState<string[] | null>(null)
  const set = (next: string[]) => { setPrev(on); setOn([...new Set(next)]) }
  const toggle = (keys: string[], v: boolean) => set(v ? [...on, ...keys] : on.filter((k) => !keys.includes(k)))
  return (
    <Panel title="Notifications">
      <div className={kit.scroll} tabIndex={0} role="region" aria-label="Notification matrix">
        <table className={kit.table}>
          <thead><tr><th>Event</th>{channels.map((c) => <th key={c}><Checkbox label={c} checked={events.every((e) => on.includes(`${e}:${c}`))} onCheckedChange={(v) => toggle(events.map((e) => `${e}:${c}`), v === true)} /></th>)}<th>Row</th></tr></thead>
          <tbody>{events.map((e) => <tr key={e}><th scope="row">{e}</th>{channels.map((c) => <td key={c}><Checkbox aria-label={`${e} by ${c}`} checked={on.includes(`${e}:${c}`)} onCheckedChange={(v) => toggle([`${e}:${c}`], v === true)} /></td>)}<td><Button size="sm" variant="ghost" aria-label={`Mute ${e}`} disabled={!on.some((k) => k.startsWith(e))} onClick={() => toggle(channels.map((c) => `${e}:${c}`), false)}>Mute</Button></td></tr>)}</tbody>
        </table>
      </div>
      <p className={kit.tile} role="status"><Swap id={on.length}>{on.length} routes active: {channels.map((c) => `${c} ${on.filter((k) => k.endsWith(c)).length}`).join(', ')}</Swap></p>
      {prev && <Row><span className={kit.success}>Saved</span><Button size="sm" variant="secondary" onClick={() => { setOn(prev); setPrev(null) }}>Undo</Button></Row>}
    </Panel>
  )
}
