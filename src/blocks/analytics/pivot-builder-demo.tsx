'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { PivotBuilder } from './pivot-builder'

/** The block with a switch for its sample data states. */
export function PivotBuilderDemo() {
  return <BlockStateDemo>{(state) => <PivotBuilder {...state} />}</BlockStateDemo>
}
