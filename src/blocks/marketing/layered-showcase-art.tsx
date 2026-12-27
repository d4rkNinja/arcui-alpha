'use client'
// Artwork for layered-showcase: a timber cider press drawn as five transparent plates. Kept in its own file; it also exports the assembled press as a small item of its own.
import type { ReactNode } from 'react'
import s from './layered-showcase.module.css'

/** Design size of one plate, in px. Every layer is drawn at this size. */
export const PLATE = { width: 360, height: 440 }
/** Older name of PLATE, kept so existing imports keep working. */
export const PHONE = PLATE

const VIEW = `0 0 ${PLATE.width} ${PLATE.height}`
const wood = 'var(--surface-muted)'
const ink = 'var(--text-secondary)'
const line = 'var(--border-strong)'

function Plate({ children }: { children: ReactNode }) {
  return <svg className={s.svg} viewBox={VIEW} aria-hidden="true" focusable="false">{children}</svg>
}

/** Layer 1: the oak frame, the base beam and the juice tray with its spout. */
export function SurfaceLayer() {
  return (
    <Plate>
      <rect x="1" y="1" width="358" height="438" rx="14" fill="var(--surface)" stroke={line} />
      <rect x="40" y="372" width="280" height="34" rx="4" fill={wood} stroke={ink} strokeWidth="1.5" />
      <path d="M64 372 L80 344 H280 L296 372 Z" fill="var(--surface)" stroke={ink} strokeWidth="1.5" />
      <rect x="30" y="360" width="42" height="9" rx="2" fill="var(--surface)" stroke={ink} strokeWidth="1.5" />
      <rect x="62" y="56" width="26" height="288" rx="3" fill={wood} stroke={ink} strokeWidth="1.5" />
      <rect x="272" y="56" width="26" height="288" rx="3" fill={wood} stroke={ink} strokeWidth="1.5" />
      <rect x="44" y="40" width="272" height="36" rx="4" fill={wood} stroke={ink} strokeWidth="1.5" />
      <path d="M72 96 V330 M284 96 V330 M60 52 H300 M60 64 H300 M60 390 H300" stroke={line} strokeWidth="1" fill="none" />
    </Plate>
  )
}

/** Layer 2: painted fill lines and widths, drawn only while the stack is apart. */
export function GridLayer() {
  const accent = 'color-mix(in oklab, var(--accent) 70%, transparent)'
  return (
    <Plate>
      <path d="M180 28 V424" stroke={accent} strokeDasharray="6 5" fill="none" />
      <path d="M88 124 H272 M88 116 V132 M272 116 V132" stroke={accent} fill="none" />
      <path d="M40 176 H320 M40 252 H320 M40 332 H320" stroke={accent} strokeDasharray="4 5" fill="none" />
      <g className={s.artText} fill="var(--link-accent)">
        <text x="180" y="110" textAnchor="middle">Basket width 48 cm</text>
        <text x="46" y="168">Top of the cheese</text>
        <text x="46" y="244">Cloth line</text>
        <text x="46" y="324">Tray lip</text>
      </g>
    </Plate>
  )
}

/** Layer 3: six layers of pulp folded in cloths. */
export function ContentLayer() {
  const slabs = [0, 1, 2, 3, 4, 5]
  return (
    <Plate>
      {slabs.map((i) => (
        <g key={i}>
          <rect x="96" y={316 - i * 30} width="168" height="8" rx="2" fill="var(--surface)" stroke={ink} strokeWidth="1" />
          <rect x="100" y={288 - i * 30} width="160" height="28" rx="3" fill="color-mix(in oklab, var(--series-3) 38%, var(--surface))" stroke="var(--series-3)" strokeWidth="1" />
          <circle cx={120 + (i % 3) * 56} cy={302 - i * 30} r="3" fill="color-mix(in oklab, var(--tone-rose) 60%, var(--surface))" />
          <circle cx={148 + (i % 2) * 70} cy={298 - i * 30} r="2" fill="color-mix(in oklab, var(--tone-green) 60%, var(--surface))" />
        </g>
      ))}
    </Plate>
  )
}

/** Layer 4: the oak screw, the pressing plate and the capstan bar. */
export function ControlsLayer() {
  return (
    <Plate>
      <rect x="168" y="76" width="24" height="212" rx="3" fill={wood} stroke="var(--foreground)" strokeWidth="1.5" />
      <path d="M168 100 L192 112 M168 124 L192 136 M168 148 L192 160 M168 172 L192 184 M168 196 L192 208 M168 220 L192 232 M168 244 L192 256" stroke="var(--foreground)" strokeWidth="1.5" fill="none" />
      <rect x="150" y="68" width="60" height="44" rx="4" fill="var(--surface)" stroke="var(--foreground)" strokeWidth="1.5" />
      <rect x="64" y="84" width="232" height="12" rx="3" fill={wood} stroke="var(--foreground)" strokeWidth="1.5" />
      <circle cx="64" cy="90" r="9" fill="var(--surface)" stroke="var(--foreground)" strokeWidth="1.5" />
      <circle cx="296" cy="90" r="9" fill="var(--surface)" stroke="var(--foreground)" strokeWidth="1.5" />
      <rect x="104" y="284" width="152" height="14" rx="3" fill="var(--surface)" stroke="var(--foreground)" strokeWidth="1.5" />
    </Plate>
  )
}

/** Layer 5: a jug of fresh juice with a floating label. */
export function FloatingLayer() {
  return (
    <Plate>
      <path d="M250 300 C250 286 262 278 276 278 H312 C326 278 338 286 338 300 V372 C338 384 330 392 318 392 H270 C258 392 250 384 250 372 Z" fill="var(--surface)" stroke="var(--foreground)" strokeWidth="1.5" />
      <path d="M252 330 H336 V372 C336 383 329 390 318 390 H270 C259 390 252 383 252 372 Z" fill="color-mix(in oklab, var(--series-3) 45%, var(--surface))" />
      <path d="M338 300 C356 300 356 336 338 336" fill="none" stroke="var(--foreground)" strokeWidth="1.5" />
      <path d="M52 366 C52 366 46 376 52 380 C58 376 52 366 52 366 Z" fill="color-mix(in oklab, var(--series-3) 60%, var(--surface))" />
      <g>
        <rect x="110" y="218" width="216" height="42" rx="6" fill="var(--surface)" stroke="var(--border-strong)" />
        <text x="122" y="235" className={s.artText} fill="var(--foreground)">Fresh juice</text>
        <text x="122" y="251" className={s.artText} fill="var(--text-secondary)">62 litres, Kingston Black</text>
      </g>
    </Plate>
  )
}

export const layerArt = [SurfaceLayer, GridLayer, ContentLayer, ControlsLayer, FloatingLayer]

/** The assembled press the exploded view takes apart, shown flat. */
export function LayeredShowcaseArt() {
  return (
    <div className={s.flat} style={{ width: PLATE.width, height: PLATE.height }}>
      {layerArt.map((Layer, i) => <div key={i} className={s.flatLayer}><Layer /></div>)}
    </div>
  )
}
