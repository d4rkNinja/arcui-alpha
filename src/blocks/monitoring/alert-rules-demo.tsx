'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { AlertRules } from './alert-rules'

/** The block with a switch for its sample data states. */
export function AlertRulesDemo() {
  return <BlockStateDemo>{(state) => <AlertRules {...state} />}</BlockStateDemo>
}
