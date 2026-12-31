/** Demo scene: a project list that sorts, filters, opens rows, selects and pages. All projects are sample data. */
import { useState } from 'react'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { CopyButton } from '../../actions/copy-button/copy-button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Avatar } from '../avatar/avatar'
import { Badge } from '../badge/badge'
import { SortableDataTable } from './sortable-data-table'
import s from './sortable-data-table-demo.module.css'

type Project = { name: string; owner: string; status: string; due: string; day: number; tasks: number; note: string } & Record<string, unknown>

const projects: Project[] = [
  { name: 'Invoice export', owner: 'Emma Collins', status: 'In review', due: 'Mar 11', day: 311, tasks: 5, note: 'CSV and PDF export for invoices. Waiting on the finance team to confirm the column order.' },
  { name: 'Role permissions', owner: 'Daniel Kim', status: 'On track', due: 'Mar 18', day: 318, tasks: 12, note: 'Per-workspace roles with an audit entry for every change.' },
  { name: 'Search rebuild', owner: 'Jasmine Brooks', status: 'At risk', due: 'Mar 24', day: 324, tasks: 21, note: 'Indexing takes 40 minutes on the largest account. The team is testing incremental updates.' },
  { name: 'Usage alerts', owner: 'Marcus Johnson', status: 'Done', due: 'Mar 3', day: 303, tasks: 0, note: 'Shipped. Alerts go out at 80% and 100% of a plan limit.' },
  { name: 'Public API keys', owner: 'Ava Mitchell', status: 'On track', due: 'Apr 7', day: 407, tasks: 9, note: 'Scoped keys with expiry dates and a last-used time.' },
  { name: 'Audit log', owner: 'Sofia Ramirez', status: 'In review', due: 'Apr 22', day: 422, tasks: 7, note: 'Searchable history of sign-ins, role changes and exports.' },
  { name: 'Onboarding checklist', owner: 'Daniel Kim', status: 'On track', due: 'Apr 29', day: 429, tasks: 4, note: 'A short list of first steps that hides itself once finished.' },
  { name: 'Data retention rules for archived workspaces', owner: 'Emma Collins', status: 'At risk', due: 'May 6', day: 506, tasks: 16, note: 'Legal asked for a 30 day grace period before anything is removed.' },
  { name: 'Single sign-on', owner: 'Ava Mitchell', status: 'In review', due: 'May 13', day: 513, tasks: 8, note: 'SAML first, then SCIM provisioning in a later release.' },
  { name: 'Mobile inbox', owner: 'Jasmine Brooks', status: 'On track', due: 'May 27', day: 527, tasks: 18, note: 'Triage notifications from a phone.' },
  { name: 'Webhook retries', owner: 'Sofia Ramirez', status: 'Done', due: 'Feb 26', day: 226, tasks: 0, note: 'Shipped. Failed deliveries retry five times with a growing delay.' },
  { name: 'Currency settings', owner: 'Marcus Johnson', status: 'On track', due: 'Jun 3', day: 603, tasks: 6, note: 'Invoices in the currency of the billing address.' },
]
const tone: Record<string, 'neutral' | 'info' | 'success' | 'warning'> = { Done: 'neutral', 'In review': 'info', 'On track': 'success', 'At risk': 'warning' }
const filters = ['All', 'On track', 'In review', 'At risk', 'Done']

export function SortableDataTableDemo() {
  const [state, setState] = useState('data')
  const [status, setStatus] = useState('All')
  const rows = state === 'empty' ? [] : projects.filter((project) => status === 'All' || project.status === status)
  return (
    <div className={s.scene}>
      <SortableDataTable<Project>
        caption="Projects"
        title="Projects"
        description="Sample data"
        selectable
        pageSize={6}
        itemName={{ one: 'project', other: 'projects' }}
        bulkActions={(keys) => <CopyButton size="sm" label="Copy names" value={keys.join('\n')} />}
        rowKey={(row) => row.name}
        rows={rows}
        loading={state === 'loading'}
        emptyMessage={state === 'empty' ? 'No projects yet. New projects appear here.' : 'No projects have this status.'}
        defaultSort={{ key: 'day', direction: 'asc' }}
        toolbar={<div className={s.filter}><SegmentedControl label="Status" value={status} onValueChange={setStatus} options={filters.map((value) => ({ value, label: value }))} /></div>}
        renderDetail={(row) => <p className={s.note}>{row.note}</p>}
        columns={[
          { key: 'name', label: 'Project', sortable: true, width: '26%' },
          { key: 'owner', label: 'Owner', sortable: true, width: '32%', render: (value) => <span className={s.person}><Avatar name={String(value)} src={v2Avatar(String(value))} size="sm" /><span>{String(value)}</span></span> },
          { key: 'status', label: 'Status', sortable: true, width: '17%', render: (value) => <Badge tone={tone[String(value)]}>{String(value)}</Badge> },
          { key: 'day', label: 'Due', sortable: true, numeric: false, width: '13%', render: (_, row) => <span className={s.due}>{row.due}</span> },
          { key: 'tasks', label: 'Open', sortable: true, numeric: true, width: '12%' },
        ]}
      />
      <SegmentedControl label="Table state" value={state} onValueChange={setState} options={[{ value: 'data', label: 'Loaded' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]} />
    </div>
  )
}
