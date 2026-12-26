'use client'
import { Shield, Users, KeyRound, Settings } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { StatRow } from '../blocks/dashboards/stat-row'
import { InvitePeople } from '../blocks/team/invite-people'
import { RolesPermissions } from '../blocks/security/roles-permissions'
import { ApiKeys } from '../blocks/security/api-keys'
import { SettingsSearch } from '../blocks/settings/settings-search'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { Panel } from '../components/kit/kit'

/** User management, roles, keys and workspace settings. */
export function AdminPanel() {
  return <Screen brand="Admin" items={[
    nav('users', 'Users', <Users size={16} />, <><StatRow stats={[{ label: 'Members', value: 42 }, { label: 'Pending', value: 3 }, { label: 'Admins', value: 4 }]} /><Panel title="Directory"><RecordTable label="Users" /></Panel><InvitePeople /></>),
    nav('roles', 'Roles', <Shield size={16} />, <RolesPermissions />),
    nav('keys', 'API keys', <KeyRound size={16} />, <ApiKeys />),
    nav('settings', 'Settings', <Settings size={16} />, <SettingsSearch />),
  ]} />
}
