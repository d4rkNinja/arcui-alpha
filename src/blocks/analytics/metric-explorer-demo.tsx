'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { MetricExplorer } from './metric-explorer'

/** The block with a switch for its sample data states. */
export function MetricExplorerDemo() {
  return <BlockStateDemo>{(state) => <MetricExplorer {...state} />}</BlockStateDemo>
}
