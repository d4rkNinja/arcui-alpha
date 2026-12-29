'use client'
// Artwork for layered-showcase: a sample usage screen split into five transparent layers, built from library parts.
// Every layer is a full plate, so at rest they line up into one screen. It also exports the assembled screen as a small item of its own.
import { Check, ChevronRight } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { ToggleGroup } from '../../components/inputs/toggle-group/toggle-group'
import { iconSize } from '../../design-system/tokens/tokens'
import a from './layered-showcase-art.module.css'

/** Design size of one plate, in px. Every layer is drawn at this size. */
export const PLATE = { width: 360, height: 500 }
/** Older name of PLATE, kept so existing imports keep working. */
export const PHONE = PLATE

const BARS = [42, 58, 51, 74, 66, 88, 79]
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const ENDPOINTS = [
  ['/v1/projects', '612k', '84 ms'],
  ['/v1/deploys', '418k', '121 ms'],
  ['/v1/members', '254k', '63 ms'],
]

/** Layer 1: the surface every other layer sits on. */
export function SurfaceLayer() {
  return <div className={a.plate}><div className={a.surface} /></div>
}

/** Layer 2: the four column grid and the row guides, drawn only while the stack is apart. */
export function GridLayer() {
  return (
    <div className={a.plate}>
      <div className={a.grid}>{[0, 1, 2, 3].map((i) => <span key={i} />)}</div>
      <span className={a.guide} data-at="head" />
      <span className={a.guide} data-at="chart" />
      <span className={a.guide} data-at="list" />
    </div>
  )
}

/** Layer 3: the reading content: title, headline figure, chart and rows. */
export function ContentLayer() {
  return (
    <div className={a.plate}>
      <p className={a.title}>API usage</p>
      <p className={a.sub}>Sample data, last 7 days</p>
      <p className={a.figure}>1.28M</p>
      <p className={a.delta}>requests, up 8% on the week before</p>
      <div className={a.chart}>
        {BARS.map((h, i) => (
          <span key={i} className={a.day}>
            <span className={a.bar} data-peak={i === 5 || undefined} style={{ height: `${h}%` }} />
            <span>{DAYS[i]}</span>
          </span>
        ))}
      </div>
      <ul className={a.rows}>
        {ENDPOINTS.map(([path, calls, latency]) => (
          <li key={path}><code>{path}</code><span>{calls}</span><span className={a.latency}>{latency}</span></li>
        ))}
      </ul>
    </div>
  )
}

/** Layer 4: the parts a person presses. */
export function ControlsLayer() {
  return (
    <div className={a.plate}>
      <div className={a.range}>
        <ToggleGroup label="Range" value="week" size="sm">
          <ToggleGroup.Item value="day">Day</ToggleGroup.Item>
          <ToggleGroup.Item value="week">Week</ToggleGroup.Item>
          <ToggleGroup.Item value="month">Month</ToggleGroup.Item>
        </ToggleGroup>
      </div>
      <Button type="button" variant="primary" className={a.action}>View request logs <ChevronRight size={iconSize.md} aria-hidden="true" /></Button>
    </div>
  )
}

/** Layer 5: a toast, the only part that casts a shadow. */
export function FloatingLayer() {
  return (
    <div className={a.plate}>
      <div className={a.toast}>
        <span className={a.tick}><Check size={iconSize.sm} aria-hidden="true" /></span>
        <span className={a.toastText}><strong>Deploy finished</strong><span>web-app went live in 42 s</span></span>
      </div>
    </div>
  )
}

export const layerArt = [SurfaceLayer, GridLayer, ContentLayer, ControlsLayer, FloatingLayer]

/** The assembled screen the exploded view takes apart, shown flat. */
export function LayeredShowcaseArt() {
  return (
    <div className={a.flat} inert aria-hidden="true">
      {layerArt.map((Layer, i) => (i === 1 ? null : <div key={i} className={a.flatLayer}><Layer /></div>))}
    </div>
  )
}
