'use client'
import { BlockStateDemo } from '../dashboards/stat-row-state'
import { OrgZoom } from './org-zoom'

/** The block with a switch for its sample data states. */
export function OrgZoomDemo() {
  return <BlockStateDemo>{(state) => <OrgZoom {...state} />}</BlockStateDemo>
}
