'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { House, Users, CreditCard, Settings } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow } from '../blocks/dashboards/stat-row'
import { RevenueExplorer } from '../blocks/analytics/revenue-explorer'
import { TeamMembers } from '../blocks/team/team-members'
import { BillingOverview } from '../blocks/billing/billing-overview'
import { SecuritySettings } from '../blocks/security/security-settings'

export function SaasApp({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Acme Cloud', ...brand }} pages={[
    { id: 'home', label: 'Home', description: 'Revenue, active people and the trend behind them.', icon: <House size={iconSize.md} />, content: <><StatRow /><RevenueExplorer /></> },
    { id: 'team', label: 'Team', description: 'Who has access and what they can do.', icon: <Users size={iconSize.md} />, content: <TeamMembers /> },
    { id: 'billing', label: 'Billing', description: 'Plan, invoices and payment details.', icon: <CreditCard size={iconSize.md} />, content: <BillingOverview /> },
    { id: 'settings', label: 'Settings', description: 'Sign in methods and active sessions.', icon: <Settings size={iconSize.md} />, content: <SecuritySettings /> },
  ]} />
}
