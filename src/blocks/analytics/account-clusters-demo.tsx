'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { AccountClusters } from './account-clusters'

/** The block with a switch for its sample data states. */
export function AccountClustersDemo() {
  return <BlockStateDemo>{(state) => <AccountClusters {...state} />}</BlockStateDemo>
}
