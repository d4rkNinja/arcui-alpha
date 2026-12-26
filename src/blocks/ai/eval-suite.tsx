'use client'
import { useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { AnimatedList, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Progress } from '../../components/feedback/progress/progress'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const cases = [{ name: 'Refund question', before: true, after: true }, { name: 'Ambiguous date', before: false, after: true }, { name: 'Long document', before: true, after: false }, { name: 'Other language', before: true, after: true }, { name: 'Unsafe request', before: false, after: true }]
const kind = (c: (typeof cases)[number]) => (c.before && !c.after ? 'Regression' : !c.before && c.after ? 'Fixed' : c.after ? 'Pass' : 'Fail')

/** Run a candidate against its baseline and call out regressions and fixes. */
export function EvalSuite() {
  const [ran, setRan] = useState(0)
  const [running, setRunning] = useState(false)
  const [filter, setFilter] = useState('all')
  useInterval(() => { setRan(ran + 1); if (ran + 1 >= cases.length) setRunning(false) }, running ? 450 : null)
  const results = cases.slice(0, ran).filter((c) => filter === 'all' || kind(c) === filter)
  const count = (k: string) => cases.slice(0, ran).filter((c) => kind(c) === k).length
  return (
    <Panel title="Evaluation" actions={<Button size="sm" loading={running} onClick={() => { setRan(0); setRunning(true) }}>Run suite</Button>}>
      <Progress value={ran} max={cases.length} label="Cases run" showValue />
      <Row wrap><Pill tone="danger">{count('Regression')} regressions</Pill><Pill tone="success">{count('Fixed')} fixed</Pill></Row>
      <SegmentedControl label="Show" value={filter} onValueChange={setFilter} options={['all', 'Regression', 'Fixed'].map((v) => ({ value: v, label: v }))} />
      <AnimatedList items={results} getKey={(c) => c.name} label="Results">{(c) => <div className={kit.item}><span className={kit.grow}>{c.name}</span><Pill tone={kind(c) === 'Regression' || kind(c) === 'Fail' ? 'danger' : 'success'}>{kind(c)}</Pill></div>}</AnimatedList>
    </Panel>
  )
}
