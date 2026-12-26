'use client'
import { kit, Panel, Pill, Row } from '../../components/kit/kit'
import { ServiceStatus } from '../../components/data-display/service-status/service-status'
import { CartesianChart } from '../../components/charts/core/cartesian'
import { Timeline } from '../../components/data-display/timeline/timeline'

const hours = Array.from({ length: 24 }, (_, i) => `${i}h`)

/** Public status: overall state, per service uptime, latency and incident history. */
export function StatusPage() {
  return (
    <div className={kit.stack}>
      <Panel><Row between><h3 className={kit.title}>Service status</h3><Pill tone="warning">Partial degradation</Pill></Row></Panel>
      <ServiceStatus />
      <Panel title="Latency, last 24 hours"><CartesianChart title="Latency" labels={hours} format={(v) => `${v}ms`} series={[{ name: 'API p50', values: hours.map((_, i) => 110 + ((i * 17) % 40)), type: 'line' }, { name: 'API p95', values: hours.map((_, i) => 260 + ((i * 31) % 90) + (i > 18 ? 120 : 0)), type: 'line' }]} /></Panel>
      <Panel title="Incident history"><Timeline label="Incidents" now={Date.UTC(2026, 2, 4, 12)} events={[{ id: '2', title: 'Slow inference responses', meta: 'Capacity added. Monitoring.', at: '2026-03-04T09:25:00Z' }, { id: '1', title: 'Elevated API errors', meta: 'Resolved after a rollback.', at: '2026-02-11T14:00:00Z' }]} /></Panel>
    </div>
  )
}
