'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { RevenueExplorer } from './revenue-explorer'

/** The block with a switch for its sample data states. */
export function RevenueExplorerDemo() {
  return <BlockStateDemo>{(state) => <RevenueExplorer {...state} />}</BlockStateDemo>
}
