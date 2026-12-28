'use client'
import { useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { seeded } from '../../../utilities/cx'
import SegmentedControl from '../segmented-control/segmented-control'
import { TimeWindow } from './time-window'
import s from './time-window.module.css'

const FIRST = Date.UTC(2026, 8, 1)

/** Visitors of one hall over the season, deterministic so the first render never changes. */
function makeSeries(seed: number, base: number, weekend: number, surgeAt: number): number[] {
  const rnd = seeded(seed)
  const week = [-0.1, 0, 0.005, 0, 0.012, weekend * 0.7, weekend]
  return Array.from({ length: 183 }, (_, i) => {
    const surge = i >= surgeAt ? 0.14 + 0.2 * Math.exp(-(i - surgeAt) / 6) : 0
    const level = base + i * 0.0006 + surge + (i >= surgeAt ? (i - surgeAt) * 0.0002 : 0)
    return Math.max(4, Math.round((level + week[i % 7] + (rnd() - 0.5) * 0.03) * 700))
  })
}

const halls = {
  clock: { title: 'Clock hall visitors', data: makeSeries(23, 0.32, 0.085, 118), note: 'The winter chime festival opened late December' },
  gallery: { title: 'Long gallery visitors', data: makeSeries(7, 0.22, 0.05, 64), note: 'The glassware exhibition opened early November' },
} as const
type Hall = keyof typeof halls

/** The reference state: the window inside the visitor insights page, switching halls to show the chart morphing in place. */
export function TimeWindowDemo() {
  const [hall, setHall] = useState<Hall>('clock')
  const shown = halls[hall]
  return (
    <div className={s.demo} data-house="">
      <div className={s.demoHead}>
        <h3 className={s.demoTitle}><BarChart3 size={iconSize.md} aria-hidden="true" />Visitor insights</h3>
        <SegmentedControl
          label="Hall"
          value={hall}
          onValueChange={(next) => setHall(next as Hall)}
          options={[{ value: 'clock', label: 'Clock hall' }, { value: 'gallery', label: 'Long gallery' }]}
        />
      </div>
      <TimeWindow title={shown.title} data={shown.data} label={`${shown.title} period`} />
      <p className={s.sampleNote}>Sample attendance for the six months from {new Date(FIRST).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}. {shown.note}. Nothing is measured.</p>
    </div>
  )
}
