import { createElement, type ReactElement } from 'react'

/** The assistant's mark: a four point star with a small companion, drawn in the current colour. */
export function AssistantMark({ size = 16 }: { size?: number }): ReactElement {
  return createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    createElement('path', { d: 'M10 5c.9 5 2.5 6.6 7.5 7.5-5 .9-6.6 2.5-7.5 7.5-.9-5-2.5-6.6-7.5-7.5C7.5 11.6 9.1 10 10 5Z' }),
    createElement('path', { d: 'M18.5 3v4M16.5 5h4' }),
  )
}
