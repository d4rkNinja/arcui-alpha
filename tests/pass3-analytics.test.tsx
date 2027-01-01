import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountClusters } from '../src/blocks/analytics/account-clusters'
import { ActivitySurface } from '../src/blocks/analytics/activity-surface'
import { AiInsightCard } from '../src/blocks/analytics/ai-insight-card'
import { CohortRetention } from '../src/blocks/analytics/cohort-retention'
import { ConnectedScatter } from '../src/blocks/analytics/connected-scatter'
import { HorizonOverview } from '../src/blocks/analytics/horizon-overview'
import { JourneyFlow } from '../src/blocks/analytics/journey-flow'
import { KpiDrilldown } from '../src/blocks/analytics/kpi-drilldown'
import { MetricExplorer } from '../src/blocks/analytics/metric-explorer'
import { MrrWaterfall } from '../src/blocks/analytics/mrr-waterfall'
import { OrgZoom } from '../src/blocks/analytics/org-zoom'
import { PaymentsGlobe } from '../src/blocks/analytics/payments-globe'
import { PivotBuilder } from '../src/blocks/analytics/pivot-builder'
import { RegionMap } from '../src/blocks/analytics/region-map'
import { RegionalMultiples } from '../src/blocks/analytics/regional-multiples'
import { RevenueExplorer } from '../src/blocks/analytics/revenue-explorer'
import { TrafficReplay } from '../src/blocks/analytics/traffic-replay'
import { StatRow } from '../src/blocks/dashboards/stat-row'
import { AlertRules } from '../src/blocks/monitoring/alert-rules'

afterEach(cleanup)

type StateProps = { status?: 'ready' | 'loading' | 'empty' | 'error'; onRetry?: () => void }
const blocks: Array<[string, ComponentType<StateProps>]> = [
  ['account clusters', AccountClusters], ['activity surface', ActivitySurface], ['AI insight card', AiInsightCard], ['cohort retention', CohortRetention],
  ['connected scatter', ConnectedScatter], ['horizon overview', HorizonOverview], ['journey flow', JourneyFlow], ['KPI drilldown', KpiDrilldown],
  ['metric explorer', MetricExplorer], ['MRR waterfall', MrrWaterfall], ['org zoom', OrgZoom], ['payments globe', PaymentsGlobe], ['pivot builder', PivotBuilder],
  ['region map', RegionMap], ['regional multiples', RegionalMultiples], ['revenue explorer', RevenueExplorer], ['traffic replay', TrafficReplay],
  ['stat row', StatRow], ['alert rules', AlertRules],
]

describe.each(blocks)('%s data states', (_, Block) => {
  it('marks the region busy while loading', () => {
    const { container } = render(<Block status="loading" />)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
  it('offers a retry when loading failed', async () => {
    const onRetry = vi.fn()
    render(<Block status="error" onRetry={onRetry} />)
    await userEvent.setup().click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

/** Records can be absent at first and arrive later, so both directions must render. */
const none: Array<[string, ComponentType<Record<string, unknown>>, Record<string, unknown>, RegExp]> = [
  ['account clusters', AccountClusters as never, { count: 0 }, /no accounts yet/i],
  ['cohort retention', CohortRetention as never, { cohorts: [] }, /no cohorts yet/i],
  ['connected scatter', ConnectedScatter as never, { series: [] }, /no months to plot yet/i],
  ['horizon overview', HorizonOverview as never, { series: [] }, /no usage yet/i],
  ['KPI drilldown', KpiDrilldown as never, { kpis: [] }, /no measures yet/i],
  ['metric explorer', MetricExplorer as never, { metrics: [] }, /no measures yet/i],
  ['MRR waterfall', MrrWaterfall as never, { months: [] }, /no months closed yet/i],
  ['org zoom', OrgZoom as never, { data: { name: 'Northwind', teams: [], people: [] } }, /no teams yet\./i],
  ['payments globe', PaymentsGlobe as never, { payments: [] }, /no payments yet today/i],
  ['pivot builder', PivotBuilder as never, { records: [] }, /no orders to pivot/i],
  ['region map', RegionMap as never, { areas: [] }, /no regions yet/i],
  ['regional multiples', RegionalMultiples as never, { series: [] }, /no signups yet/i],
  ['revenue explorer', RevenueExplorer as never, { data: { start: '2026-01', opening: 0, added: [], expansion: [], churn: [] } }, /no revenue yet/i],
  ['traffic replay', TrafficReplay as never, { data: [] }, /no visits recorded/i],
  ['stat row', StatRow as never, { stats: [] }, /no figures yet/i],
  ['alert rules', AlertRules as never, { rules: [] }, /no alert rules yet/i],
]

describe.each(none)('%s with no records', (_, Block, props, message) => {
  it('says so, then draws the records when they arrive and can lose them again', () => {
    const view = render(<Block {...props} />)
    expect(screen.getAllByText(message).length).toBeGreaterThan(0)
    view.rerender(<Block />)
    // The leaving message stays in jsdom until its exit ends, so read the region state instead.
    expect(view.container.querySelector('[data-status="empty"]')).toBeNull()
    view.rerender(<Block {...props} />)
    expect(screen.getAllByText(message).length).toBeGreaterThan(0)
  })
})
