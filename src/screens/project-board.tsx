'use client'
import { Kanban as KanbanIcon, List, ChartNoAxesGantt } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { Kanban } from '../components/data-display/kanban/kanban'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { TimelineChart } from '../components/charts/timeline-chart/timeline-chart'
import { Panel, Meter } from '../components/kit/kit'

const tasks = [{ id: 't1', title: 'Define tokens', owner: 'Ana', priority: 'High' }, { id: 't2', title: 'Build chart core', owner: 'Marc', priority: 'Medium' }, { id: 't3', title: 'Write docs', owner: 'Ines', priority: 'Low' }]

/** Board, list and timeline views of the same project. */
export function ProjectBoard() {
  return <Screen brand="Sprint" items={[
    nav('board', 'Board', <KanbanIcon size={16} />, <><Meter label="Cycle progress" value={6} max={14} /><Kanban /></>),
    nav('list', 'List', <List size={16} />, <Panel title="All tasks"><RecordTable label="Tasks" rows={tasks} columns={[{ key: 'title', label: 'Task' }, { key: 'owner', label: 'Owner' }, { key: 'priority', label: 'Priority' }]} /></Panel>),
    nav('timeline', 'Timeline', <ChartNoAxesGantt size={16} />, <Panel title="Timeline"><TimelineChart /></Panel>),
  ]} />
}
