/** Demo scene: a usage summary whose numbers roll when the period changes. */
import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Plus } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Badge } from '../../components/data-display/badge/badge'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import s from './animated-counter.module.css'

const periods = {
  day: { label: 'Today', requests: 48210, change: 4.2, spend: 61.4, errors: 0.18 },
  week: { label: '7 days', requests: 312940, change: 12.6, spend: 402.75, errors: 0.24 },
  month: { label: '30 days', requests: 1284605, change: -3.1, spend: 1649.2, errors: 0.31 },
}
type Period = keyof typeof periods
const batch = 2400

export function AnimatedCounterDemo() {
  const [period, setPeriod] = useState<Period>('week')
  const [added, setAdded] = useState(0)
  const data = periods[period]
  const up = data.change >= 0
  const Trend = up ? ArrowUpRight : ArrowDownRight
  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="API usage">
        <header className={s.head}>
          <div>
            <h2 className={s.title}>API requests</h2>
            <p className={s.sub}>Northwind workspace, sample data</p>
          </div>
          <SegmentedControl label="Period" value={period} onValueChange={(v) => setPeriod(v as Period)} options={Object.entries(periods).map(([value, p]) => ({ value, label: p.label }))} />
        </header>
        <div className={s.hero}>
          <AnimatedCounter size="xl" value={data.requests + added} animateOnView />
          <Badge size="lg" tone={up ? 'success' : 'warning'} icon={<Trend aria-hidden="true" />}>{`${up ? '+' : ''}${data.change}%`}</Badge>
        </div>
        <dl className={s.stats}>
          <div>
            <dt>Spend</dt>
            <dd><AnimatedCounter size="md" prefix="$" decimals={2} value={data.spend + added * 0.0013} /></dd>
          </div>
          <div>
            <dt>Error rate</dt>
            <dd><AnimatedCounter size="md" suffix="%" decimals={2} value={data.errors} /></dd>
          </div>
        </dl>
      </section>
      <Button variant="secondary" onClick={() => setAdded((n) => n + batch)}>
        <Plus size={iconSize.sm} aria-hidden="true" /> Simulate {batch.toLocaleString('en-US')} requests
      </Button>
    </div>
  )
}
