'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { ConnectedScatter } from './connected-scatter'

/** The block with a switch for its sample data states. */
export function ConnectedScatterDemo() {
  return <BlockStateDemo>{(state) => <ConnectedScatter {...state} />}</BlockStateDemo>
}
