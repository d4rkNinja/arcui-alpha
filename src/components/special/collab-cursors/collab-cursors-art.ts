import { createElement, type ReactElement } from 'react'

/** The default agent mark: a drop of ink above a short rule, drawn in currentColor on a 24 by 24 grid. */
export function InkDrop({ size = 16 }: { size?: number }): ReactElement {
  return createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    createElement('path', { d: 'M12 3.5c3 3.6 5 6.1 5 9a5 5 0 0 1-10 0c0-2.900 2-5.400 5-9z' }),
    createElement('path', { d: 'M8 21h8' }),
  )
}

/** The pointer: a small type-high arrow with a notch, filled by the cursor colour. */
export function PressPointer({ className }: { className?: string }): ReactElement {
  return createElement(
    'svg',
    { className, width: 14, height: 18, viewBox: '0 0 14 18', 'aria-hidden': true },
    createElement('path', { d: 'M1.500 1.200v13l3.400-3.200 2.500 5.600 2.300-1-2.500-5.500H12z' }),
  )
}
