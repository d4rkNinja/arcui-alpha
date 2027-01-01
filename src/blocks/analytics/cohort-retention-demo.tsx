'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { CohortRetention } from './cohort-retention'

/** The block with a switch for its sample data states. */
export function CohortRetentionDemo() {
  return <BlockStateDemo>{(state) => <CohortRetention {...state} />}</BlockStateDemo>
}
