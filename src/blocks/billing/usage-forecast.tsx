'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { kit, Panel, Swap } from '../../components/kit/kit'
import { CartesianChart } from '../../components/charts/core/cartesian'
import { Slider } from '../../components/inputs/slider/slider'

const days = Array.from({ length: 30 }, (_, i) => `${i + 1}`)
const used = [8, 17, 29, 36, 49, 60, 66, 79, 92, 101, 118, 126, 139, 150]

/** Actual spend plus a low to high forecast cone, with a draggable budget that dates the crossing. */
export function UsageForecast() {
  const [budget, setBudget] = useState(280)
  const rate = used[used.length - 1] / used.length
  const forecast = (k: number) => days.map((_, i) => (i < used.length ? used[i] : Math.round(used[used.length - 1] + (i - used.length + 1) * rate * k)))
  const mid = forecast(1)
  const cross = mid.findIndex((v) => v > budget)
  return (
    <Panel title="Forecast" description={<Swap id={cross}>{cross < 0 ? 'Stays within budget' : `Crosses budget around day ${cross + 1}`}</Swap>}>
      <CartesianChart title="Spend forecast" labels={days} format={(v) => `$${v}`} series={[{ name: 'Expected', values: mid }, { name: 'High', values: forecast(1.35), dashed: true }, { name: 'Low', values: forecast(0.7), dashed: true }, { name: 'Budget', values: days.map(() => budget), color: 'var(--danger)' }]} />
      <Slider label="Budget" min={100} max={500} step={10} value={budget} onValueChange={setBudget} format={(v) => money(v)} />
      <span className={kit.muted}>Sample data through day {used.length}.</span>
    </Panel>
  )
}
