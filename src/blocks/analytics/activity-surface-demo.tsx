'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { ActivitySurface } from './activity-surface'

/** The block with a switch for its sample data states. */
export function ActivitySurfaceDemo() {
  return <BlockStateDemo>{(state) => <ActivitySurface {...state} />}</BlockStateDemo>
}
