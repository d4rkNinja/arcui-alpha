'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { TrafficReplay } from './traffic-replay'

/** The block with a switch for its sample data states. */
export function TrafficReplayDemo() {
  return <BlockStateDemo>{(state) => <TrafficReplay {...state} />}</BlockStateDemo>
}
