import { createElement, type ReactElement } from 'react'

/** A piece of metal type seen from the side: a block with a raised letter and a nick on the shank. */
export function TypeSlug({ size = 16 }: { size?: number }): ReactElement {
  return createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    createElement('path', { d: 'M8 3h8v13H8z' }),
    createElement('path', { d: 'M10.5 12.5V6.5h3' }),
    createElement('path', { d: 'M10.5 9.5h2.2' }),
    createElement('path', { d: 'M7 16h10v5H7z' }),
    createElement('path', { d: 'M10 18.5h4' }),
  )
}

/** A roll of paper on a spindle, used for the ticket sources. */
export function PaperRoll({ size = 14 }: { size?: number }): ReactElement {
  return createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    createElement('ellipse', { cx: 8, cy: 12, rx: 4, ry: 8 }),
    createElement('path', { d: 'M8 4h11a2 2 0 0 1 0 4H8' }),
    createElement('path', { d: 'M8 20h11' }),
    createElement('circle', { cx: 8, cy: 12, r: 1 }),
  )
}

/** A folded sheet with ruled lines, used for written reviews. */
export function FoldedSheet({ size = 14 }: { size?: number }): ReactElement {
  return createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    createElement('path', { d: 'M6 3h9l4 4v14H6z' }),
    createElement('path', { d: 'M15 3v4h4' }),
    createElement('path', { d: 'M9 12h7M9 15.5h7' }),
  )
}
