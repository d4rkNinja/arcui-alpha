'use client'
import { useState } from 'react'
import { useStream } from '../../hooks/use-timers'
import { kit, Panel, Pill, Row } from '../../components/kit/kit'
import { RadialGauge } from '../../components/charts/radial-chart/radial-chart'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { Button } from '../../components/actions/button/button'

const signals = [{ name: 'Weekly active', data: [40, 44, 41, 38, 33, 29], source: 'Product analytics' }, { name: 'Support tickets', data: [2, 1, 3, 4, 6, 7], source: 'Helpdesk' }, { name: 'Seats used', data: [18, 18, 19, 19, 19, 20], source: 'Billing' }]

/** A health score, renewal countdown, sourced signals and one recommended next step. */
export function AccountHealth({ account = 'Northwind (sample)', score = 58, renewalDays = 46 }: { account?: string; score?: number; renewalDays?: number }) {
  const [scheduled, setScheduled] = useState(false)
  const summary = useStream('Usage is falling while tickets rise. Book a business review before renewal to agree on the blockers.')
  return (
    <Panel title={account} description={`Renews in ${renewalDays} days`} actions={<Pill tone={score >= 70 ? 'success' : 'warning'}>{score >= 70 ? 'Healthy' : 'At risk'}</Pill>}>
      <div style={{ alignSelf: 'center' }}><RadialGauge value={score} label="Health score" /></div>
      {signals.map((s) => <Row key={s.name} between><span>{s.name}<span className={`${kit.muted} ${kit.small}`} style={{ display: 'block' }}>{s.source}</span></span><Sparkline data={s.data} label={s.name} width={120} height={32} interactive={false} /></Row>)}
      <p className={kit.tile} aria-label="Risk summary">{summary.text}</p>
      <Button disabled={scheduled} onClick={() => setScheduled(true)}>{scheduled ? 'Review requested' : 'Schedule business review'}</Button>
    </Panel>
  )
}
