'use client'
import { LayoutDashboard, Users } from 'lucide-react'
import { useState } from 'react'
import { Screen, nav } from './screen-kit'
import { StatRow } from '../blocks/dashboards/stat-row'
import { ActivityFeed } from '../blocks/notifications/activity-feed'
import { TeamGrid } from '../blocks/team/team-grid'
import { ReleaseReadiness } from '../blocks/projects/release-readiness'
import { AnimatedList, kit, Panel } from '../components/kit/kit'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'

const milestones: Record<string, string[]> = { Alpha: ['Token source', 'Motion engine'], Beta: ['Component set', 'Charts'], Launch: ['Docs site', 'Registry'] }

function Milestones() {
  const [at, setAt] = useState('Alpha')
  const [done, setDone] = useState<string[]>(['Token source'])
  return (
    <Panel title="Milestones">
      <SegmentedControl label="Milestone" value={at} onValueChange={setAt} options={Object.keys(milestones).map((m) => ({ value: m, label: m }))} />
      <AnimatedList items={milestones[at]} getKey={(t) => t}>{(t) => <div className={kit.item}><Checkbox label={t} checked={done.includes(t)} onCheckedChange={(v) => setDone(v === true ? [...done, t] : done.filter((x) => x !== t))} /></div>}</AnimatedList>
    </Panel>
  )
}

/** Progress stats, a milestone track, activity and the team. */
export function ProjectOverview() {
  return <Screen brand="Atlas project" items={[
    nav('overview', 'Overview', <LayoutDashboard size={16} />, <><StatRow stats={[{ label: 'Tasks done', value: 38 }, { label: 'Open', value: 11 }, { label: 'Days left', value: 17 }]} /><Milestones /><ActivityFeed /></>),
    nav('team', 'Team', <Users size={16} />, <><TeamGrid /><ReleaseReadiness /></>),
  ]} />
}
