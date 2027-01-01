'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { MrrWaterfall } from './mrr-waterfall'

/** The block with a switch for its sample data states. */
export function MrrWaterfallDemo() {
  return <BlockStateDemo>{(state) => <MrrWaterfall {...state} />}</BlockStateDemo>
}
