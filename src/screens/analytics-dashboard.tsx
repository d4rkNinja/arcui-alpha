'use client'
import { ChartLine, Filter, Globe, Users } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { MetricExplorer } from '../blocks/analytics/metric-explorer'
import { JourneyFlow } from '../blocks/analytics/journey-flow'
import { CohortRetention } from '../blocks/analytics/cohort-retention'
import { RegionMap } from '../blocks/analytics/region-map'
import { FunnelChart } from '../components/charts/funnel-chart/funnel-chart'
import { PivotBuilder } from '../blocks/analytics/pivot-builder'
import { Panel } from '../components/kit/kit'

/** KPI tabs over a zoomable chart, journeys, retention and breakdowns. */
export function AnalyticsDashboard() {
  return <Screen brand="Insight" items={[
    nav('metrics', 'Metrics', <ChartLine size={16} />, <><MetricExplorer /><Panel title="Funnel"><FunnelChart /></Panel></>),
    nav('journeys', 'Journeys', <Filter size={16} />, <><JourneyFlow /><CohortRetention /></>),
    nav('regions', 'Regions', <Globe size={16} />, <RegionMap />),
    nav('explore', 'Explore', <Users size={16} />, <PivotBuilder />),
  ]} />
}
