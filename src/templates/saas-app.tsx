'use client'
import { House, Users, CreditCard, Settings } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow } from '../blocks/dashboards/stat-row'
import { RevenueExplorer } from '../blocks/analytics/revenue-explorer'
import { TeamMembers } from '../blocks/team/team-members'
import { BillingOverview } from '../blocks/billing/billing-overview'
import { SecuritySettings } from '../blocks/security/security-settings'

export function SaasApp({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Acme Cloud', accent: 'blue', ...brand }} pages={[
    { id: 'home', label: 'Home', icon: <House size={16} />, content: <><StatRow /><RevenueExplorer /></> },
    { id: 'team', label: 'Team', icon: <Users size={16} />, content: <TeamMembers /> },
    { id: 'billing', label: 'Billing', icon: <CreditCard size={16} />, content: <BillingOverview /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={16} />, content: <SecuritySettings /> },
  ]} />
}
