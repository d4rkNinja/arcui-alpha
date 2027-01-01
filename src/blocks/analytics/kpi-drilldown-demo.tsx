'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { KpiDrilldown } from './kpi-drilldown'

/** The block with a switch for its sample data states. */
export function KpiDrilldownDemo() {
  return <BlockStateDemo>{(state) => <KpiDrilldown {...state} />}</BlockStateDemo>
}
