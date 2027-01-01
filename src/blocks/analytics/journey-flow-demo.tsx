'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { JourneyFlow } from './journey-flow'

/** The block with a switch for its sample data states. */
export function JourneyFlowDemo() {
  return <BlockStateDemo>{(state) => <JourneyFlow {...state} />}</BlockStateDemo>
}
