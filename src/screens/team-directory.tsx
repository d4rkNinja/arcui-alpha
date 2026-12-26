'use client'
import { LayoutGrid, Table2, Network } from 'lucide-react'
import { useState } from 'react'
import { Screen, nav } from './screen-kit'
import { TeamGrid } from '../blocks/team/team-grid'
import { OrgZoom } from '../blocks/analytics/org-zoom'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { AnimatedList, kit, Panel, Pill, Row } from '../components/kit/kit'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Button } from '../components/actions/button/button'

const offices: Record<string, number> = { Lisbon: 0, 'New York': -5, Tokyo: 9 }
const people = [{ id: '1', name: 'Ana Ruiz', office: 'Lisbon', team: 'Design' }, { id: '2', name: 'Marc Bell', office: 'New York', team: 'Engineering' }, { id: '3', name: 'Ines Okafor', office: 'Tokyo', team: 'Research' }]

function Directory() {
  const [office, setOffice] = useState('All')
  const [requests, setRequests] = useState([{ id: 1, who: 'Marc Bell', days: '3 days in May', state: 'Pending' }])
  return (
    <>
      <SegmentedControl label="Office" value={office} onValueChange={setOffice} options={['All', ...Object.keys(offices)].map((o) => ({ value: o, label: o }))} />
      <Row wrap>{Object.entries(offices).map(([o, z]) => <Pill key={o}>{o} {new Date(Date.UTC(2026, 0, 1, 12 + z)).toISOString().slice(11, 16)}</Pill>)}</Row>
      <Panel title="People"><RecordTable label="People" rows={people.filter((p) => office === 'All' || p.office === office)} columns={[{ key: 'name', label: 'Name' }, { key: 'team', label: 'Team' }, { key: 'office', label: 'Office' }]} /></Panel>
      <Panel title="Time off requests"><AnimatedList items={requests} getKey={(r) => r.id}>{(r) => <div className={`${kit.item} ${kit.wrap}`}><span className={kit.grow}>{r.who}, {r.days}</span><Pill tone={r.state === 'Approved' ? 'success' : 'warning'}>{r.state}</Pill>{r.state === 'Pending' && <Button size="sm" onClick={() => setRequests(requests.map((x) => (x === r ? { ...x, state: 'Approved' } : x)))}>Approve</Button>}</div>}</AnimatedList></Panel>
    </>
  )
}

/** People by office and team, a sortable table, org view and time off approvals. */
export function TeamDirectory() {
  return <Screen brand="People" items={[
    nav('directory', 'Directory', <Table2 size={16} />, <Directory />),
    nav('cards', 'Cards', <LayoutGrid size={16} />, <TeamGrid />),
    nav('org', 'Org chart', <Network size={16} />, <OrgZoom />),
  ]} />
}
