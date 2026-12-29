import { createElement, type ReactElement } from 'react'

/** The pointer: a small arrow with a notch, filled by the cursor colour. */
export function PressPointer({ className }: { className?: string }): ReactElement {
  return createElement(
    'svg',
    { className, width: 14, height: 18, viewBox: '0 0 14 18', 'aria-hidden': true },
    createElement('path', { d: 'M1.500 1.200v13l3.400-3.200 2.500 5.600 2.300-1-2.500-5.500H12z' }),
  )
}
