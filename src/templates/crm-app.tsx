'use client'
import { Users, Target, HeartPulse } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { Kanban } from '../components/data-display/kanban/kanban'
import { LeadScoring } from '../blocks/crm/lead-scoring'
import { AccountHealth } from '../blocks/crm/account-health'
import { CallInsights } from '../blocks/ai/call-insights'
import { Panel } from '../components/kit/kit'

export function CrmApp({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Pipeline', accent: 'green', ...brand }} pages={[
    { id: 'contacts', label: 'Contacts', icon: <Users size={16} />, content: <Panel title="Contacts"><RecordTable label="Contacts" /></Panel> },
    { id: 'deals', label: 'Deals', icon: <Target size={16} />, content: <><Kanban columns={['Lead', 'Proposal', 'Won']} cards={[{ id: '1', title: 'Northwind', column: 'Lead' }, { id: '2', title: 'Globex', column: 'Proposal' }]} /><LeadScoring /></> },
    { id: 'health', label: 'Accounts', icon: <HeartPulse size={16} />, content: <><AccountHealth /><CallInsights /></> },
  ]} />
}
