'use client'
import { ShieldCheck, Server, ScrollText } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow } from '../blocks/dashboards/stat-row'
import { SecuritySettings } from '../blocks/security/security-settings'
import { RolesPermissions } from '../blocks/security/roles-permissions'
import { StatusPage } from '../blocks/developer/status-page'
import { HorizonOverview } from '../blocks/analytics/horizon-overview'
import { TraceWaterfall } from '../components/charts/trace-waterfall/trace-waterfall'
import { NetworkGraph } from '../components/charts/network-graph/network-graph'
import { AgentLog } from '../components/data-display/agent-log/agent-log'
import { Panel } from '../components/kit/kit'

export function SecurityDashboard({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Watchtower', accent: 'amber', theme: 'sharp', ...brand }} pages={[
    { id: 'posture', label: 'Posture', icon: <ShieldCheck size={16} />, content: <><StatRow stats={[{ label: 'Open findings', value: 7, change: -22 }, { label: 'MFA coverage', value: 96, suffix: '%', change: 3 }]} /><SecuritySettings /><RolesPermissions /></> },
    { id: 'infra', label: 'Infrastructure', icon: <Server size={16} />, content: <><StatusPage /><HorizonOverview /><Panel title="Dependencies"><NetworkGraph /></Panel><TraceWaterfall /></> },
    { id: 'audit', label: 'Audit log', icon: <ScrollText size={16} />, content: <AgentLog /> },
  ]} />
}
