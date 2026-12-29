import { createElement, type ReactElement } from 'react'

/** A chip with pins, for the model being trained. Drawn on a 24 by 24 grid. */
export function ModelMark(): ReactElement {
  return createElement(
    'svg',
    { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'var(--series-1)', strokeWidth: 2, strokeLinecap: 'round', 'aria-hidden': true },
    createElement('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2 }),
    createElement('path', { d: 'M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3' }),
  )
}

/** Three linked nodes, an alternative model mark. */
export function NetworkMark(): ReactElement {
  return createElement(
    'svg',
    { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'var(--series-1)', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    createElement('circle', { cx: 6, cy: 7, r: 3 }),
    createElement('circle', { cx: 18, cy: 7, r: 3 }),
    createElement('circle', { cx: 12, cy: 18, r: 3 }),
    createElement('path', { d: 'M9 7h6M7.500 9.500l3 6M16.500 9.500l-3 6' }),
  )
}

/** Stacked records, for the dataset the run reads. */
export function DatasetMark(): ReactElement {
  return createElement(
    'svg',
    { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'var(--text-secondary)', strokeWidth: 1.300, strokeLinecap: 'round', 'aria-hidden': true },
    createElement('ellipse', { cx: 8, cy: 4, rx: 5.500, ry: 2 }),
    createElement('path', { d: 'M2.500 4v8c0 1.100 2.500 2 5.500 2s5.500-.900 5.500-2V4M2.500 8c0 1.100 2.500 2 5.500 2s5.500-.900 5.500-2' }),
  )
}
