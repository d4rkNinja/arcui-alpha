'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { RegionMap } from './region-map'

/** The block with a switch for its sample data states. */
export function RegionMapDemo() {
  return <BlockStateDemo>{(state) => <RegionMap {...state} />}</BlockStateDemo>
}
