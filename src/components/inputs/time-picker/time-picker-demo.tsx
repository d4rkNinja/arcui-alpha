'use client'
import { useState } from 'react'
import SegmentedControl from '../segmented-control/segmented-control'
import { TimePicker } from './time-picker'
import styles from './time-picker-demo.module.css'

const minutesOf = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}
const clockOf = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const lengthOf = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`)

/** Setting a meeting: the end keeps the length when the start moves, and says so when it falls before the start. */
export function TimePickerDemo() {
  const [start, setStart] = useState('09:30')
  const [end, setEnd] = useState('10:15')
  const [clock, setClock] = useState('12h')
  const format = clock === '12h' ? '12h' : '24h'
  const length = minutesOf(end) - minutesOf(start)
  const moveStart = (next: string) => {
    setStart(next)
    setEnd(clockOf(Math.min(23 * 60 + 45, minutesOf(next) + Math.max(15, length))))
  }

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.head}>
          <h2 className={styles.title}>Design review</h2>
          <p className={styles.note} aria-live="polite">{length > 0 ? `Thursday, ${lengthOf(length)}` : 'Thursday'}</p>
        </div>
        <div className={styles.pair}>
          <TimePicker label="Starts" value={start} onChange={moveStart} minuteStep={15} format={format} />
          <TimePicker label="Ends" value={end} onChange={setEnd} minuteStep={15} format={format} error={length > 0 ? undefined : 'Pick a time after the start.'}
            getOptionHint={(option) => (minutesOf(option) > minutesOf(start) ? lengthOf(minutesOf(option) - minutesOf(start)) : undefined)} />
        </div>
        <TimePicker label="Room released" value="18:00" format={format} disabled description="Set by the building." />
      </div>
      <SegmentedControl label="Clock" value={clock} onValueChange={setClock} options={[{ value: '12h', label: '12 hour' }, { value: '24h', label: '24 hour' }]} />
    </div>
  )
}
