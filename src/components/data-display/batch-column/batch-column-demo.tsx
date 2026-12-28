import { BatchColumn, type EnrichCell } from './batch-column'
import d from './batch-column-demo.module.css'

const restoredCells: Record<string, EnrichCell> = {
  nj21: {
    status: 'done',
    value: 'Next depot visit 14 Jan · 1 open fault, a sticking berth door',
    source: { label: 'Depot sheet 21', href: 'https://depot.nightjar.example/sheets/21' },
  },
  nj22: {
    status: 'done',
    value: 'Next depot visit 28 Jan · no open faults',
    source: { label: 'Depot sheet 22', href: 'https://depot.nightjar.example/sheets/22' },
  },
  lp5: { status: 'failed', error: 'No depot sheet found' },
  mr3: {
    status: 'done',
    value: 'Next depot visit 21 Jan · no open faults',
    source: { label: 'Guard report 3', href: 'https://guards.nightjar.example/reports/3' },
  },
}

/** A partly completed service sheet in a depot planning workspace. */
export function BatchColumnDemo() {
  return (
    <div className={d.scene}>
      <header className={d.context}>
        <div className={d.contextText}>
          <h2 className={d.title}>Depot planning sheet</h2>
          <p className={d.meta}>Winter roster · prepared for the morning operations meeting</p>
        </div>
        <dl className={d.facts} aria-label="Sheet progress">
          <div><dt>Answered</dt><dd>3 of 5</dd></div>
          <div><dt>Needs attention</dt><dd>1 service</dd></div>
        </dl>
      </header>
      <BatchColumn title="Winter night services" note="sample timetable" initialCells={restoredCells} />
      <p className={d.note}>Sample services. Checking a row is simulated and nothing is sent.</p>
    </div>
  )
}
