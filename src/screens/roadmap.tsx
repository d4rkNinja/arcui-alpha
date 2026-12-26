'use client'
import { ChartNoAxesGantt, List, Rss } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { useState } from 'react'
import { TimelineChart, type Task } from '../components/charts/timeline-chart/timeline-chart'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { Slider } from '../components/inputs/slider/slider'
import { ActivityFeed } from '../blocks/notifications/activity-feed'
import { Collapse, kit, Panel, Row } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'

function Gantt() {
  const [tasks, setTasks] = useState<Task[]>([{ name: 'Research', group: 'Design', start: 1, end: 4, done: 1 }, { name: 'Tokens', group: 'Design', start: 3, end: 7, done: 0.7 }, { name: 'Components', group: 'Build', start: 6, end: 12, done: 0.3 }, { name: 'Release', group: 'Launch', start: 12, end: 14, done: 0 }])
  const [picked, setPicked] = useState('')
  const task = tasks.find((t) => t.name === picked)
  const shift = (d: number) => setTasks(tasks.map((t) => (t.name === picked && t.start + d >= 0 ? { ...t, start: t.start + d, end: t.end + d } : t)))
  return (
    <Panel title="Roadmap">
      <TimelineChart tasks={tasks} onSelect={setPicked} />
      <Collapse open={!!task}>
        {task && <div className={kit.tile}><span>{task.name}: weeks {task.start} to {task.end}</span><Row><Button size="sm" variant="secondary" onClick={() => shift(-1)}>Move earlier</Button><Button size="sm" variant="secondary" onClick={() => shift(1)}>Move later</Button></Row><Slider label="Progress" value={Math.round((task.done ?? 0) * 100)} onValueChange={(v) => setTasks(tasks.map((t) => (t.name === picked ? { ...t, done: v / 100 } : t)))} /></div>}
      </Collapse>
    </Panel>
  )
}

/** A schedulable gantt with details, a list view and an updates feed. */
export function Roadmap() {
  return <Screen brand="Roadmap" items={[
    nav('gantt', 'Timeline', <ChartNoAxesGantt size={16} />, <Gantt />),
    nav('list', 'List', <List size={16} />, <Panel title="Plan"><RecordTable label="Plan" rows={[{ id: '1', name: 'Research', owner: 'Ana' }, { id: '2', name: 'Release', owner: 'Marc' }]} columns={[{ key: 'name', label: 'Item' }, { key: 'owner', label: 'Owner' }]} /></Panel>),
    nav('updates', 'Updates', <Rss size={16} />, <ActivityFeed />),
  ]} />
}
