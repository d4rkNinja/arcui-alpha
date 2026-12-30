'use client'

import { useState } from 'react'
import { ExpandableCard } from '../expandable-card/expandable-card'
import s from '../expandable-card/details.module.css'
import { CloudRain, CloudSun, Droplets, Sun, Wind } from 'lucide-react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

const outlook = [
  ['Mon', 70, Sun, 'Sunny'], ['Tue', 71, CloudSun, 'Partly cloudy'], ['Wed', 72, CloudRain, 'Rain'],
  ['Thu', 73, CloudSun, 'Partly cloudy'], ['Fri', 74, Sun, 'Sunny'],
] as const

/** Switch temperature units and reveal five days of sample weather in place. */
export function WeatherForecastCard({ location = 'Palo Alto', initialUnit = 'F' }: {
  /** Location shown in the sample forecast. */
  location?: string
  /** Temperature unit on first render. */
  initialUnit?: 'C' | 'F'
} = {}) {
  const [unit, setUnit] = useState<string>(initialUnit)
  const temp = (f: number) => (unit === 'F' ? f : Math.round((f - 32) * 5 / 9)) + '°'
  return (
    <ExpandableCard className={s.card} width={352} expandedWidth={480} title={location} description={temp(72) + unit + ' and sunny'}
      media={<span className={s.media} aria-hidden="true"><Sun /></span>}
      meta={<span className={s.meta}>Feels like {temp(75)}</span>}>
      <div className={s.details}>
        <div className={s.actions}>
          <span>High {temp(78)} / Low {temp(65)}</span>
          <SegmentedControl label="Temperature unit" value={unit} onValueChange={setUnit} options={['F', 'C'].map(value => ({ label: '°' + value, value }))} />
        </div>
        <div className={s.actions}>
          <span className={s.line}><Droplets aria-hidden="true" />45% humidity</span>
          <span className={s.line}><Wind aria-hidden="true" />{unit === 'F' ? '8 mph' : '13 km/h'}</span>
          <span className={s.line}><CloudRain aria-hidden="true" />0% rain</span>
        </div>
        <ul className={s.days} aria-label="Five-day forecast">
          {outlook.map(([day, high, Icon, condition]) => <li key={day}>{day}<Icon role="img" aria-label={condition} /><strong>{temp(high)}</strong></li>)}
        </ul>
        <p className={s.note}>Sample forecast for the next five days.</p>
      </div>
    </ExpandableCard>
  )
}
