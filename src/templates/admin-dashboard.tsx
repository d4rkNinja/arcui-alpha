'use client'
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
    { id: 'users', label: 'Users', icon: <Users size={16} />, content: <><StatRow /><Panel title="Users"><RecordTable label="Users" /></Panel><InvitePeople /></> },
    { id: 'roles', label: 'Roles', icon: <Shield size={16} />, content: <RolesPermissions /> },
    { id: 'audit', label: 'Audit', icon: <Activity size={16} />, content: <ActivityFeed /> },
  ]} />
}
