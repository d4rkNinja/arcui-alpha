import { createElement, type ReactElement } from 'react'

type MarkProps = { title?: string }

const glyph = ({ title }: MarkProps, d: string): ReactElement =>
  createElement(
    'svg',
    { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', role: title ? 'img' : undefined, 'aria-label': title, 'aria-hidden': title ? undefined : true },
    createElement('path', { d }),
  )

export const ApiMark = (p: MarkProps) => glyph(p, 'M8 5l-6 7 6 7 M16 5l6 7-6 7 M14 4l-4 16')
export const DashboardMark = (p: MarkProps) => glyph(p, 'M3 4h18v16H3z M3 9h18 M9 9v11')
export const DatabaseMark = (p: MarkProps) => glyph(p, 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6 M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3')
export const WebhookMark = (p: MarkProps) => glyph(p, 'M4 12h12 M12 7l5 5-5 5 M20 5v14')
export const MailMark = (p: MarkProps) => glyph(p, 'M3 5h18v14H3z M3 6l9 7 9-7')
export const AuthMark = (p: MarkProps) => glyph(p, 'M6 11h12v10H6z M9 11V7a3 3 0 0 1 6 0v4 M12 15v2')
