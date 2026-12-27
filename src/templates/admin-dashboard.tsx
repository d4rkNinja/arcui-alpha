'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { Users, Shield, Activity } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow } from '../blocks/dashboards/stat-row'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { InvitePeople } from '../blocks/team/invite-people'
import { RolesPermissions } from '../blocks/security/roles-permissions'
import { ActivityFeed } from '../blocks/notifications/activity-feed'
import { Panel } from '../components/kit/kit'

export function AdminDashboard({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Admin', accent: 'neutral', ...brand }} pages={[
    { id: 'users', label: 'Users', description: 'Accounts in this workspace and who to invite next.', icon: <Users size={iconSize.md} />, content: <><StatRow /><Panel title="Users"><RecordTable label="Users" /></Panel><InvitePeople /></> },
    { id: 'roles', label: 'Roles', description: 'What each role can see and change.', icon: <Shield size={iconSize.md} />, content: <RolesPermissions /> },
    { id: 'audit', label: 'Audit', description: 'Recent changes, newest first.', icon: <Activity size={iconSize.md} />, content: <ActivityFeed /> },
  ]} />
}
