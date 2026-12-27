import { createElement, type ReactElement, type ReactNode } from 'react'

type MarkProps = { title?: string }

const glyph = ({ title }: MarkProps, ...children: ReactNode[]): ReactElement =>
  createElement(
    'svg',
    { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', role: title ? 'img' : undefined, 'aria-label': title, 'aria-hidden': title ? undefined : true },
    ...children,
  )

/** Three stacked logs seen end on, for the pulp intake. */
export const PulpMark = (p: MarkProps) =>
  glyph(p, createElement('circle', { key: 'a', cx: 5, cy: 10.500, r: 2.500 }), createElement('circle', { key: 'b', cx: 11, cy: 10.500, r: 2.500 }), createElement('circle', { key: 'c', cx: 8, cy: 5.500, r: 2.500 }))

/** A felt loop running over two rollers, for the wet press. */
export const WetPressMark = (p: MarkProps) =>
  glyph(p, createElement('circle', { key: 'a', cx: 4.500, cy: 8, r: 2.200 }), createElement('circle', { key: 'b', cx: 11.500, cy: 8, r: 2.200 }), createElement('path', { key: 'c', d: 'M4.500 5.800h7M4.500 10.200h7', opacity: 0.6 }))

/** A steam can with three rising curls, for the dryer section. */
export const DryerMark = (p: MarkProps) =>
  glyph(p, createElement('rect', { key: 'a', x: 3, y: 8.500, width: 10, height: 5, rx: 2 }), createElement('path', { key: 'b', d: 'M5.500 6.500c-1-1 1-2 0-3M8 6.500c-1-1 1-2 0-3M10.500 6.500c-1-1 1-2 0-3' }))

/** Four rolls in a column, for the calender stack. */
export const CalenderMark = (p: MarkProps) =>
  glyph(p, createElement('circle', { key: 'a', cx: 8, cy: 3.500, r: 1.700 }), createElement('circle', { key: 'b', cx: 8, cy: 7, r: 1.700 }), createElement('circle', { key: 'c', cx: 8, cy: 10.500, r: 1.700 }), createElement('circle', { key: 'd', cx: 8, cy: 14, r: 1, opacity: 0.6 }))

/** A reel on a core with a loose tail, for the cutter and winder. */
export const WinderMark = (p: MarkProps) =>
  glyph(p, createElement('circle', { key: 'a', cx: 7, cy: 7.500, r: 5 }), createElement('circle', { key: 'b', cx: 7, cy: 7.500, r: 1.500 }), createElement('path', { key: 'c', d: 'M12 8.500l2 5h-8' }))

/** A raised letter on a block, for the letterpress hall. */
export const TypeHallMark = (p: MarkProps) =>
  glyph(p, createElement('rect', { key: 'a', x: 4, y: 2.500, width: 8, height: 11, rx: 1 }), createElement('path', { key: 'b', d: 'M6.500 11V5.500l3 5.500V5.500' }))
