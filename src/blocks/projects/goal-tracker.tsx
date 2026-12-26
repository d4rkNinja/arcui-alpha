'use client'
import { useState } from 'react'
import { Collapse, kit, Meter, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Slider } from '../../components/inputs/slider/slider'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const initial = [{ objective: 'Make onboarding effortless', results: [{ name: 'Activation rate', owner: 'Ana', value: 62 }, { name: 'Time to first project', owner: 'Marc', value: 40 }] }, { objective: 'Ship the component library', results: [{ name: 'Items documented', owner: 'Ines', value: 85 }] }]

/** Objectives open into key results; weekly check-ins update progress per quarter. */
export function GoalTracker() {
  const [goals, setGoals] = useState(initial)
  const [quarter, setQuarter] = useState('current')
  const [open, setOpen] = useState(initial[0].objective)
  const shown = quarter === 'next' ? goals.map((g) => ({ ...g, results: g.results.map((r) => ({ ...r, value: 0 })) })) : quarter === 'last' ? goals.map((g) => ({ ...g, results: g.results.map((r) => ({ ...r, value: Math.min(100, r.value + 30) })) })) : goals
  const avg = (rs: { value: number }[]) => Math.round(rs.reduce((a, r) => a + r.value, 0) / rs.length)
  return (
    <Panel title="Goals" actions={<SegmentedControl label="Quarter" value={quarter} onValueChange={setQuarter} options={[{ value: 'last', label: 'Last' }, { value: 'current', label: 'Current' }, { value: 'next', label: 'Next' }]} />}>
      {shown.map((g, gi) => (
        <div key={g.objective} className={kit.stack}>
          <button type="button" className={kit.choice} aria-expanded={open === g.objective} onClick={() => setOpen(open === g.objective ? '' : g.objective)}><span className={kit.grow}>{g.objective}</span><Pill tone={avg(g.results) >= 70 ? 'success' : avg(g.results) >= 40 ? 'warning' : 'neutral'}><Swap id={avg(g.results)}>{avg(g.results)}%</Swap></Pill></button>
          <Meter label={g.objective} value={avg(g.results)} />
          <Collapse open={open === g.objective}>
            <div className={kit.stack}>
              {g.results.map((r, ri) => (
                <div key={r.name} className={kit.tile}>
                  <Row between><span>{r.name}</span><span className={kit.muted}>{r.owner}</span></Row>
                  <Slider label={`${r.name} progress`} value={r.value} disabled={quarter !== 'current'} onValueChange={(v) => setGoals(goals.map((x, i) => (i === gi ? { ...x, results: x.results.map((y, j) => (j === ri ? { ...y, value: v } : y)) } : x)))} format={(v) => `${v}%`} />
                </div>
              ))}
            </div>
          </Collapse>
        </div>
      ))}
    </Panel>
  )
}
