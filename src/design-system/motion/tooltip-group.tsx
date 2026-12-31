'use client'
/**
 * Tooltip delay group. Wrap a toolbar or a row of icon buttons: the first tooltip waits a moment, and moving to a
 * neighbour within the skip window opens the next one at once. Wraps Radix's provider, which tracks the window.
 *
 * <TooltipDelayGroup><Toolbar/></TooltipDelayGroup>
 */
import * as RadixTooltip from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'
import { tooltipGroup } from '../tokens/tokens'

export function TooltipDelayGroup({ children, delayDuration = tooltipGroup.open * 1000, skipDelayDuration = tooltipGroup.skip * 1000 }: {
  children?: ReactNode
  /** Milliseconds before the first tooltip opens. */
  delayDuration?: number
  /** Milliseconds after one closes during which the next opens at once. */
  skipDelayDuration?: number
}) {
  return (
    <RadixTooltip.Provider delayDuration={delayDuration} skipDelayDuration={skipDelayDuration}>
      {children}
    </RadixTooltip.Provider>
  )
}
