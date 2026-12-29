'use client'
import { useState } from 'react'
import { iconSize } from '../design-system/tokens/tokens'
import { Users, Target, HeartPulse } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { RecordTable, type Column } from '../components/data-display/record-table/record-table'
import { Kanban, type Card } from '../components/data-display/kanban/kanban'
import { StatRow } from '../blocks/dashboards/stat-row'
import { LeadScoring } from '../blocks/crm/lead-scoring'
import { AccountHealth } from '../blocks/crm/account-health'
import { CallInsights } from '../blocks/ai/call-insights'

const contacts = [
  { id: '1', name: 'Jonas Weber', company: 'Northwind', stage: 'Proposal' },
  { id: '2', name: 'Priya Raman', company: 'Northwind', stage: 'Proposal' },
  { id: '3', name: 'Sofia Lindqvist', company: 'Halcyon', stage: 'Lead' },
  { id: '4', name: 'Daniel Okafor', company: 'Cobalt', stage: 'Lead' },
  { id: '5', name: 'Tomás Herrera', company: 'Meridian', stage: 'Won' },
  { id: '6', name: 'Alex Kim', company: 'Tessera', stage: 'Won' },
]
const contactColumns: Column<(typeof contacts)[number]>[] = [{ key: 'name', label: 'Contact' }, { key: 'company', label: 'Company' }, { key: 'stage', label: 'Stage' }]

const deals: Card[] = [
  { id: '1', title: 'Halcyon, 40 engineer seats', column: 'Lead', tag: '$28,800', assignee: 'Maya Chen' },
  { id: '2', title: 'Cobalt, single sign-on', column: 'Lead', tag: '$12,000', assignee: 'Leo Park' },
  { id: '3', title: 'Northwind renewal', column: 'Proposal', tag: '$184,000', assignee: 'Maya Chen' },
  { id: '4', title: 'Meridian team plan', column: 'Won', tag: '$9,600', assignee: 'Leo Park' },
  { id: '5', title: 'Tessera starter', column: 'Won', tag: '$2,400', assignee: 'Maya Chen' },
]

// The headline figures follow the board, so moving a card changes them.
const total = (cards: Card[]) => cards.reduce((sum, card) => sum + Number(card.tag?.replace(/\D/g, '') ?? 0), 0)
const figures = (board: Card[]) => [
  { label: 'Open pipeline', value: total(board.filter((c) => c.column !== 'Won')), prefix: '$' },
  { label: 'Deals in proposal', value: board.filter((c) => c.column === 'Proposal').length },
  { label: 'Won this quarter', value: total(board.filter((c) => c.column === 'Won')), prefix: '$' },
]

export function CrmApp({ brand }: TemplateProps) {
  const [board, setBoard] = useState(deals)
  return <TemplateShell brand={{ name: 'Pipeline', accent: 'green', ...brand }} pages={[
    { id: 'contacts', label: 'Contacts', description: 'Everyone your team is talking to.', icon: <Users size={iconSize.md} />, content: <RecordTable label="Directory" rows={contacts} columns={contactColumns} empty="No contact matches that search." /> },
    { id: 'deals', label: 'Deals', description: 'Open opportunities by stage, and the leads coming in.', icon: <Target size={iconSize.md} />, content: null, tabs: [
      { id: 'board', label: 'Board', content: <>
        <StatRow stats={figures(board)} />
        <Kanban columns={['Lead', 'Proposal', 'Won']} cards={board} onMove={(id, column) => setBoard((all) => all.map((c) => (c.id === id ? { ...c, column } : c)))} onAdd={(card) => setBoard((all) => [...all, card])} />
      </> },
      { id: 'leads', label: 'Inbound leads', content: <LeadScoring /> },
    ] },
    { id: 'health', label: 'Accounts', description: 'Which accounts need attention.', icon: <HeartPulse size={iconSize.md} />, content: <><AccountHealth /><CallInsights /></> },
  ]} />
}
