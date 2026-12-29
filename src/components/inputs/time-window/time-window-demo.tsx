'use client'
import { TimeWindow } from './time-window'
import s from './time-window.module.css'

/** The window inside a product report card. */
export function TimeWindowDemo() {
  return (
    <div className={s.demo} data-house="">
      <TimeWindow />
      <p className={s.sampleNote}>Sample data, March to August 2026.</p>
    </div>
  )
}
