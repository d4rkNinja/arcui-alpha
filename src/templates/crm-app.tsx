'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { Users, Target, HeartPulse } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { RecordTable, type Column } from '../components/data-display/record-table/record-table'
import { Kanban } from '../components/data-display/kanban/kanban'
import { LeadScoring } from '../blocks/crm/lead-scoring'
import { AccountHealth } from '../blocks/crm/account-health'
import { CallInsights } from '../blocks/ai/call-insights'

const contacts = [{ id: '1', name: 'Emma Collins', company: 'Northwind', stage: 'Lead' }, { id: '2', name: 'Daniel Kim', company: 'Globex', stage: 'Proposal' }, { id: '3', name: 'Ava Mitchell', company: 'Initech', stage: 'Won' }, { id: '4', name: 'Marcus Johnson', company: 'Umbrella', stage: 'Lead' }]
const contactColumns: Column<(typeof contacts)[number]>[] = [{ key: 'name', label: 'Contact' }, { key: 'company', label: 'Company' }, { key: 'stage', label: 'Stage' }]

export function CrmApp({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Pipeline', accent: 'green', ...brand }} pages={[
    { id: 'contacts', label: 'Contacts', description: 'Everyone your team is talking to.', icon: <Users size={iconSize.md} />, content: <RecordTable label="Contacts" rows={contacts} columns={contactColumns} empty="No contact matches that search." /> },
    { id: 'deals', label: 'Deals', description: 'Open opportunities by stage.', icon: <Target size={iconSize.md} />, content: <><Kanban columns={['Lead', 'Proposal', 'Won']} cards={[{ id: '1', title: 'Northwind', column: 'Lead' }, { id: '2', title: 'Globex', column: 'Proposal' }]} /><LeadScoring /></> },
    { id: 'health', label: 'Accounts', description: 'Which accounts need attention.', icon: <HeartPulse size={iconSize.md} />, content: <><AccountHealth /><CallInsights /></> },
  ]} />
}
