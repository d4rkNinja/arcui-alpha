'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { Users, Shield, Activity } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow } from '../blocks/dashboards/stat-row'
import { RecordTable, type Column } from '../components/data-display/record-table/record-table'
import { InvitePeople } from '../blocks/team/invite-people'
import { samplePending, sampleTeam } from '../blocks/team/invite-people-data'
import { RolesPermissions } from '../blocks/security/roles-permissions'
import { ActivityFeed } from '../blocks/notifications/activity-feed'

// The table lists the same people the invite card counts as members.
const access = [['Admin', 'Today'], ['Admin', 'Today'], ['Member', 'Today'], ['Member', 'Yesterday'], ['Guest', 'Last week'], ['Member', 'Today']]
const members = sampleTeam.map((person, i) => ({ id: person.email, name: person.name, email: person.email, role: access[i % access.length]![0]!, seen: access[i % access.length]![1]! }))
const columns: Column<(typeof members)[number]>[] = [{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'seen', label: 'Last active' }]
const stats = [{ label: 'Members', value: members.length }, { label: 'Active this week', value: members.filter((m) => m.seen !== 'Last week').length }, { label: 'Pending invites', value: samplePending.length }]

export function AdminDashboard({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Northline', accent: 'neutral', ...brand }} pages={[
    { id: 'users', label: 'Members', description: 'Who is in this workspace and who to invite next.', icon: <Users size={iconSize.md} />, content: <><StatRow stats={stats} /><RecordTable label="Directory" rows={members} columns={columns} empty="No member matches that search." /><InvitePeople /></> },
    { id: 'roles', label: 'Access', description: 'What each role can see and change.', icon: <Shield size={iconSize.md} />, content: <RolesPermissions /> },
    { id: 'audit', label: 'Audit', description: 'Recent changes, newest first.', icon: <Activity size={iconSize.md} />, content: <ActivityFeed /> },
  ]} />
}
