'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { ShieldCheck, Server, ScrollText, KeyRound, LogIn, UserCog, ShieldAlert } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { StatRow, type Stat } from '../blocks/dashboards/stat-row'
import { SecuritySettings } from '../blocks/security/security-settings'
import { RolesPermissions } from '../blocks/security/roles-permissions'
import { StatusPage } from '../blocks/developer/status-page'
import { TraceWaterfall } from '../components/charts/trace-waterfall/trace-waterfall'
import { NetworkGraph } from '../components/charts/network-graph/network-graph'
import { Timeline, type TimelineEvent } from '../components/data-display/timeline/timeline'
import { Panel } from '../components/kit/kit'
import styles from './template-shell.module.css'

const stats: Stat[] = [
  { label: 'Open findings', value: 7, change: -22, goodWhen: 'down' },
  { label: 'Two-factor coverage', value: 96, suffix: '%', change: 3 },
  { label: 'Keys unused for 30 days', value: 1, goodWhen: 'down' },
]

const glyph = { size: iconSize.sm, 'aria-hidden': true } as const
const events: TimelineEvent[] = [
  { id: 'e1', at: '2026-09-24T10:42:00Z', actor: 'Maya Chen', title: 'revoked the key Nightly export', meta: 'Unused for 41 days', icon: <KeyRound {...glyph} />, detail: <p>sk_live_••••2b0a, scope projects:read. Requests with this key now return 401.</p> },
  { id: 'e2', at: '2026-09-24T09:05:00Z', title: 'Blocked a sign in from an unrecognised device', meta: 'Berlin, Firefox 130', icon: <ShieldAlert {...glyph} />, tone: 'danger', detail: <p>Five wrong codes for theo@northline.example. The account is unchanged.</p> },
  { id: 'e3', at: '2026-09-23T16:12:00Z', actor: 'Theo Watts', title: 'changed June Park from Viewer to Editor', meta: 'Workspace Northline', icon: <UserCog {...glyph} /> },
  { id: 'e4', at: '2026-09-23T08:30:00Z', actor: 'June Park', title: 'signed in with a passkey', meta: 'Lisbon, Chrome 129', icon: <LogIn {...glyph} /> },
  { id: 'e5', at: '2026-09-22T14:20:00Z', title: 'Rolled the webhook signing secret', meta: 'Scheduled rotation succeeded', icon: <KeyRound {...glyph} />, tone: 'success', detail: <p>The previous secret stays valid for 24 hours.</p> },
]
const now = Date.parse('2026-09-24T12:00:00Z')

export function SecurityDashboard({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Watchtower', accent: 'amber', theme: 'sharp', ...brand }} pages={[
    { id: 'posture', label: 'Posture', description: 'Open findings and how your own account is protected.', icon: <ShieldCheck size={iconSize.md} />, content: <><StatRow stats={stats} /><SecuritySettings defaultSettingUp={false} /></> },
    { id: 'access', label: 'Access', description: 'What each role can see and change.', icon: <UserCog size={iconSize.md} />, content: <RolesPermissions /> },
    { id: 'infra', label: 'Infrastructure', description: 'Service health and what depends on what.', icon: <Server size={iconSize.md} />, content: null, tabs: [
      { id: 'health', label: 'Health', content: <StatusPage /> },
      { id: 'dependencies', label: 'Dependencies', content: <div className={styles.charts}><Panel title="Service dependencies"><NetworkGraph /></Panel><TraceWaterfall /></div> },
    ] },
    { id: 'audit', label: 'Audit log', description: 'Security events from people and the system, newest first.', icon: <ScrollText size={iconSize.md} />, content: <Timeline events={events} now={now} label="Security events" headingLevel={2} /> },
  ]} />
}
