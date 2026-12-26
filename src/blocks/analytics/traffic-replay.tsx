'use client'
import { useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Row, Swap } from '../../components/kit/kit'
import { CartesianChart } from '../../components/charts/core/cartesian'
import { Button } from '../../components/actions/button/button'
import { Slider } from '../../components/inputs/slider/slider'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const day = Array.from({ length: 48 }, (_, i) => Math.round(40 + 60 * Math.sin((i / 48) * Math.PI) + (i === 30 ? 90 : 0) + (i % 7) * 3))
const time = (i: number) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`
const moments: Record<number, string> = { 16: 'Newsletter sent', 30: 'Launch spike', 40: 'Traffic settles' }

/** Replay a day of traffic with a playhead, speed control and annotated moments. */
export function TrafficReplay() {
  const [at, setAt] = useState(47)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState('1')
  useInterval(() => (at >= day.length - 1 ? setPlaying(false) : setAt(at + 1)), playing ? 240 / Number(speed) : null)
  const note = Object.entries(moments).filter(([i]) => Number(i) <= at).pop()?.[1] ?? 'Quiet morning'
  return (
    <Panel title="Traffic replay" description={<Swap id={note}>{note}</Swap>}>
      <CartesianChart title="Visitors" zoomable={false} labels={day.slice(0, at + 1).map((_, i) => time(i))} series={[{ name: 'Visitors', values: day.slice(0, at + 1), type: 'area' }]} />
      <span className={kit.title} role="status">{day[at]} at {time(at)}</span>
      <Slider label="Time of day" min={0} max={day.length - 1} value={at} onValueChange={(v) => { setPlaying(false); setAt(v) }} format={time} />
      <Row wrap><Button onClick={() => { if (at >= day.length - 1) setAt(0); setPlaying(!playing) }}>{playing ? 'Pause' : 'Play'}</Button><SegmentedControl label="Speed" value={speed} onValueChange={setSpeed} options={['1', '2', '4'].map((s) => ({ value: s, label: `${s}x` }))} /></Row>
    </Panel>
  )
}
