'use client'
import { Building2, Contact, Kanban as KanbanIcon, ListChecks } from 'lucide-react'
import { useState } from 'react'
import { Screen, nav } from './screen-kit'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { Kanban } from '../components/data-display/kanban/kanban'
import { Drawer, DrawerContent } from '../components/overlays/drawer/drawer'
import { LeadScoring } from '../blocks/crm/lead-scoring'
import { AccountHealth } from '../blocks/crm/account-health'
import { GoalTracker } from '../blocks/projects/goal-tracker'
import { kit, Panel } from '../components/kit/kit'
import { Textarea } from '../components/inputs/textarea/textarea'
import { Button } from '../components/actions/button/button'

const contacts = [{ id: 'c1', name: 'Dana Li', company: 'Northwind', stage: 'Lead', owner: 'Ana' }, { id: 'c2', name: 'Omar Haddad', company: 'Globex', stage: 'Qualified', owner: 'Marc' }, { id: 'c3', name: 'Priya Nair', company: 'Initech', stage: 'Customer', owner: 'Ines' }]

function Contacts() {
  const [open, setOpen] = useState<(typeof contacts)[number] | null>(null)
  const [notes, setNotes] = useState<Record<string, string[]>>({})
  const [note, setNote] = useState('')
  return (
    <Panel title="People">
      <RecordTable label="Contacts" rows={contacts} onOpen={setOpen} columns={[{ key: 'name', label: 'Name' }, { key: 'company', label: 'Company' }, { key: 'stage', label: 'Stage' }, { key: 'owner', label: 'Owner' }]} />
      <Drawer open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DrawerContent title={open?.name ?? 'Contact'}>
          <p className={kit.muted}>{open?.company}, {open?.stage}</p>
          <ul className={kit.list}>{(notes[open?.id ?? ''] ?? []).map((n, i) => <li key={i} className={kit.tile}>{n}</li>)}</ul>
          <Textarea label="Add a note" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button disabled={!note.trim()} onClick={() => { setNotes({ ...notes, [open!.id]: [...(notes[open!.id] ?? []), note.trim()] }); setNote('') }}>Save note</Button>
        </DrawerContent>
      </Drawer>
    </Panel>
  )
}

/** Contacts, a deals pipeline, lead scoring and account health. */
export function CrmWorkspace() {
  return <Screen brand="Relay (demo)" items={[
    nav('people', 'People', <Contact size={16} />, <Contacts />),
    nav('deals', 'Deals', <KanbanIcon size={16} />, <Kanban columns={['Lead', 'Proposal', 'Won']} cards={[{ id: 'd1', title: 'Northwind renewal', column: 'Proposal' }, { id: 'd2', title: 'Globex pilot', column: 'Lead' }, { id: 'd3', title: 'Initech seats', column: 'Won' }]} />),
    nav('leads', 'Companies', <Building2 size={16} />, <><LeadScoring /><AccountHealth /></>),
    nav('tasks', 'Goals', <ListChecks size={16} />, <GoalTracker />),
  ]} />
}
