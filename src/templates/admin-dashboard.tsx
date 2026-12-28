'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { Users, Shield, Activity } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow } from '../blocks/dashboards/stat-row'
import { RecordTable, type Column } from '../components/data-display/record-table/record-table'
import { InvitePeople } from '../blocks/team/invite-people'
import { RolesPermissions } from '../blocks/security/roles-permissions'
import { ActivityFeed } from '../blocks/notifications/activity-feed'

const users = [{ id: '1', name: 'Emma Collins', role: 'Admin', seen: 'Today' }, { id: '2', name: 'Daniel Kim', role: 'Member', seen: 'Today' }, { id: '3', name: 'Ava Mitchell', role: 'Member', seen: 'Yesterday' }, { id: '4', name: 'Marcus Johnson', role: 'Viewer', seen: 'Last week' }]
const userColumns: Column<(typeof users)[number]>[] = [{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'seen', label: 'Last active' }]

export function AdminDashboard({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Admin', accent: 'neutral', ...brand }} pages={[
    { id: 'users', label: 'Users', description: 'Accounts in this workspace and who to invite next.', icon: <Users size={iconSize.md} />, content: <><StatRow /><RecordTable label="Users" rows={users} columns={userColumns} empty="No user matches that search." /><InvitePeople /></> },
    { id: 'roles', label: 'Roles', description: 'What each role can see and change.', icon: <Shield size={iconSize.md} />, content: <RolesPermissions /> },
    { id: 'audit', label: 'Audit', description: 'Recent changes, newest first.', icon: <Activity size={iconSize.md} />, content: <ActivityFeed /> },
  ]} />
}
