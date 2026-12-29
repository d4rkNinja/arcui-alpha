import { BatchColumn, type EnrichCell } from './batch-column'
import d from './batch-column-demo.module.css'

const restoredCells: Record<string, EnrichCell> = {
  northwind: { status: 'done', value: '240 people · Series B, $38M', source: { label: 'Press release', href: 'https://northwind.example/news' } },
  fernhill: { status: 'done', value: '85 people · Series A, $12M', source: { label: 'Company site', href: 'https://fernhill.example/about' } },
  juniper: { status: 'failed', error: 'No dated source found' },
}

/** A partly filled column, so the value, failed and not run states are all on screen before the first run. */
export function BatchColumnDemo() {
  return (
    <div className={d.scene}>
      <BatchColumn initialCells={restoredCells} />
      <p className={d.note}>Running the column is simulated. Nothing is searched or sent.</p>
    </div>
  )
}