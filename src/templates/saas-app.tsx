'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { House, Users, CreditCard, Settings } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow } from '../blocks/dashboards/stat-row'
import { RevenueExplorer } from '../blocks/analytics/revenue-explorer'
import { TeamMembers } from '../blocks/team/team-members'
import { BillingOverview } from '../blocks/billing/billing-overview'
import { SecuritySettings } from '../blocks/security/security-settings'

// Figures the revenue chart does not already show, matching the Team and Plan pages.
const stats = [{ label: 'Members', value: 5 }, { label: 'Pending invites', value: 2 }, { label: 'API requests this period', value: 431200 }]

export function SaasApp({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Northline', ...brand }} pages={[
    { id: 'home', label: 'Home', description: 'Your workspace this period, and recurring revenue over time.', icon: <House size={iconSize.md} />, content: <><StatRow stats={stats} /><RevenueExplorer /></> },
    { id: 'team', label: 'Team', description: 'Who has access and what they can do.', icon: <Users size={iconSize.md} />, content: <TeamMembers seats={10} /> },
    { id: 'billing', label: 'Plan', description: 'Usage, invoices and payment details.', icon: <CreditCard size={iconSize.md} />, content: <BillingOverview /> },
    { id: 'settings', label: 'Settings', description: 'Sign in methods and active sessions.', icon: <Settings size={iconSize.md} />, content: <SecuritySettings defaultSettingUp={false} /> },
  ]} />
}
