import { createElement, type ReactElement } from 'react'

/** A platen press seen from the front: a flat bed, a pressing plate and two side posts. Drawn on a 24 by 24 grid. */
export function PlatenPress(): ReactElement {
  return createElement(
    'svg',
    { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
    createElement('path', { d: 'M5 20h14M7 20V6M17 20V6', stroke: 'var(--series-1)', strokeWidth: 2, strokeLinecap: 'round' }),
    createElement('rect', { x: 7, y: 4, width: 10, height: 4, fill: 'var(--series-2)' }),
    createElement('rect', { x: 9, y: 13, width: 6, height: 3, fill: 'none', stroke: 'var(--series-1)', strokeWidth: 2 }),
  )
}

/** A reel of paper on its core with a ribbon coming off the bottom. */
export function PaperReel(): ReactElement {
  return createElement(
    'svg',
    { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'var(--series-1)', strokeWidth: 2.200, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    createElement('circle', { cx: 11, cy: 10, r: 7 }),
    createElement('circle', { cx: 11, cy: 10, r: 2 }),
    createElement('path', { d: 'M18 14.500l3 6H9' }),
  )
}

/** A small ledger book with a ribbon, for the order the run belongs to. */
export function OrderLedger(): ReactElement {
  return createElement(
    'svg',
    { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true },
    createElement('rect', { x: 2.500, y: 1.500, width: 11, height: 13, rx: 1, fill: 'var(--tone-amber)' }),
    createElement('path', { d: 'M5 5h6M5 8h6M5 11h3.500', stroke: 'var(--surface)', strokeWidth: 1.300, strokeLinecap: 'round' }),
  )
}
