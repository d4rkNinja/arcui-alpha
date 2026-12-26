'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { kit, Meter, Panel, Row } from '../../components/kit/kit'
import { CartesianChart } from '../../components/charts/core/cartesian'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'
import { InlineConfirm } from '../../components/overlays/inline-confirm/inline-confirm'

const days = Array.from({ length: 30 }, (_, i) => `${i + 1}`)
const actual = days.slice(0, 18).map((_, i) => 12 * (i + 1) + (i % 5) * 9)

/** Metered usage with projected spend against limits, alerts and an upgrade confirmation. */
export function UsageBilling() {
  const [limit, setLimit] = useState(400)
  const [alerts, setAlerts] = useState(true)
  const rate = actual[actual.length - 1] / actual.length
  const projected = days.map((_, i) => Math.round(rate * (i + 1)))
  const total = projected[projected.length - 1]
  return (
    <Panel title="Usage this period" description={`Projected ${money(total)} against a ${money(limit)} limit`}>
      <CartesianChart title="Spend" labels={days} format={(v) => `$${v}`} series={[{ name: 'Spend', values: projected.map((p, i) => actual[i] ?? p), type: 'area' }, { name: 'Limit', values: days.map(() => limit), dashed: true, color: 'var(--warning)' }]} />
      {[['Requests', 72], ['Storage GB', 41], ['Build minutes', 93]].map(([n, v]) => <Row key={n}><span style={{ width: '8rem' }}>{n}</span><Meter label={String(n)} value={Number(v)} tone={Number(v) > 90 ? 'warning' : undefined} /><span className={kit.num}>{v}%</span></Row>)}
      <Switch label="Alert me at 80% of the limit" checked={alerts} onCheckedChange={setAlerts} />
      {total > limit && <Row between className={kit.tile} style={{ flexDirection: 'row' }}><span role="status" className={kit.warning}>You will exceed the limit this period.</span><InlineConfirm label="Raise limit" consequence={`Raise the limit to ${money(limit + 200)}?`} onConfirm={() => setLimit(limit + 200)} /></Row>}
      <Button size="sm" variant="ghost" onClick={() => setLimit(400)}>Reset demo</Button>
    </Panel>
  )
}
