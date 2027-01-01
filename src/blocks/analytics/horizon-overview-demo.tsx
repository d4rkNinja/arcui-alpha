'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { HorizonOverview } from './horizon-overview'

/** The block with a switch for its sample data states. */
export function HorizonOverviewDemo() {
  return <BlockStateDemo>{(state) => <HorizonOverview {...state} />}</BlockStateDemo>
}
