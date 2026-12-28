import { CloudSnow, Leaf, PackageCheck } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AgentLog, type AgentLogStep } from './agent-log'
import d from './agent-log-demo.module.css'

const markClass = { teal: 'teal', amber: 'amber', sky: 'sky' } as const
const readingsMark = <span className={d.toolMark} data-tone={markClass.teal}><Leaf size={iconSize.md} aria-hidden="true" /></span>
const ordersMark = <span className={d.toolMark} data-tone={markClass.amber}><PackageCheck size={iconSize.md} aria-hidden="true" /></span>
const forecastMark = <span className={d.toolMark} data-tone={markClass.sky}><CloudSnow size={iconSize.md} aria-hidden="true" /></span>

const steps: AgentLogStep[] = [
  { id: 'brief', type: 'thought', text: 'Begin with the ripeness readings, since they decide which rows cannot wait.' },
  {
    id: 'readings',
    type: 'tool',
    name: 'List ripeness readings',
    state: 'done',
    result: '9 rows',
    source: 'Orchard sheet',
    input: 'block: north slope\nreading above: 82',
    output: 'row 4     reading 91\nrow 11    reading 88\nrow 16    reading 84',
    mark: readingsMark,
  },
  { id: 'orders-note', type: 'thought', text: 'Three rows are ripe. Next, see which of them have pick orders waiting.' },
  {
    id: 'orders',
    type: 'tool',
    name: 'Count pending pick orders',
    state: 'done',
    result: '17 crates',
    source: 'Orders desk',
    input: 'rows: 4, 11, 16\nstate: pending',
    output: 'row 4     11 crates\nrow 11     0 crates\nrow 16     6 crates',
    mark: ordersMark,
  },
  {
    id: 'forecast',
    type: 'tool',
    name: 'Read frost forecast',
    state: 'done',
    result: 'Low of 1°',
    source: 'Weather post',
    input: 'site: north slope\nnights: next 3',
    output: 'Thursday    low 4°\nFriday      low 1°\nSaturday    low 3°',
    mark: forecastMark,
  },
  { id: 'answer', type: 'answer', text: 'Pick row 4 first, then row 16, and finish both before Friday night when frost is forecast. Row 11 is ripe but has no orders, so it can wait until Saturday.' },
]

/** A finished run presented as part of an orchard planning desk. */
export function AgentLogDemo() {
  return (
    <div className={d.scene}>
      <header className={d.context}>
        <div className={d.contextText}>
          <h2 className={d.title}>Harvest planning desk</h2>
          <p className={d.meta}>North slope orchard · week 47</p>
        </div>
        <dl className={d.facts} aria-label="Sample orchard facts">
          <div><dt>Rows</dt><dd>18</dd></div>
          <div><dt>Orders</dt><dd>17 crates</dd></div>
          <div><dt>Frost risk</dt><dd>Friday night</dd></div>
        </dl>
      </header>
      <AgentLog
        title="Which orchard rows should be picked first this week?"
        steps={steps}
        status="done"
        tokens={23870}
        cost={0.26}
        runId="harvest-demo"
      />
      <p className={d.note}>Sample run record. The lookups shown already happened; nothing is sent.</p>
    </div>
  )
}
