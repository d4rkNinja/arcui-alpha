'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { RegionalMultiples } from './regional-multiples'

/** The block with a switch for its sample data states. */
export function RegionalMultiplesDemo() {
  return <BlockStateDemo>{(state) => <RegionalMultiples {...state} />}</BlockStateDemo>
}
