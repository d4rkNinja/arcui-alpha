'use client'
import { User, Bell, ShieldCheck, Plug, Palette } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { MemberProfile } from '../blocks/team/member-profile'
import { NotificationPreferences } from '../blocks/settings/notification-preferences'
import { SecuritySettings } from '../blocks/security/security-settings'
import { IntegrationConnect } from '../components/special/integration-connect/integration-connect'
import { DomainVerify } from '../blocks/security/domain-verify'
import { SettingsSearch } from '../blocks/settings/settings-search'

/** Profile, notifications, security, integrations and workspace options. */
export function SettingsWorkspace() {
  return <Screen brand="Settings" items={[
    nav('profile', 'Profile', <User size={16} />, <MemberProfile />),
    nav('notifications', 'Notifications', <Bell size={16} />, <NotificationPreferences />),
    nav('security', 'Security', <ShieldCheck size={16} />, <SecuritySettings />),
    nav('integrations', 'Integrations', <Plug size={16} />, <><IntegrationConnect /><DomainVerify /></>),
    nav('workspace', 'Workspace', <Palette size={16} />, <SettingsSearch />),
  ]} />
}
