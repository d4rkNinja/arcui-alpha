'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { PaymentsGlobe } from './payments-globe'

/** The block with a switch for its sample data states. */
export function PaymentsGlobeDemo() {
  return <BlockStateDemo>{(state) => <PaymentsGlobe {...state} />}</BlockStateDemo>
}
