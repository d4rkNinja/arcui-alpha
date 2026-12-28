'use client'
import { Server } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { clamp, seeded } from '../../../utilities/cx'
import { HorizonChart } from './horizon-chart'
import d from './horizon-chart-demo.module.css'

/* One night shift, 48 half-hour samples per service. The invoice batch pushes worker and billing hard around sample 30; api stays flat. */
const wave = (seed: number, base: number, spikeAt: number, spike: number) => {
  const r = seeded(seed)
  let v = base
  return Array.from({ length: 48 }, (_, j) => {
    const push = spike * Math.exp(-((j - spikeAt) ** 2) / 30)
    v = clamp(v + (r() - 0.5) * 14, 0, 100)
    return clamp(v * 0.4 + base * 0.6 + push, 0, 100)
  })
}
const services = [
  { name: 'api', values: wave(3, 26, 40, 8) },
  { name: 'auth', values: wave(7, 18, 40, 5) },
  { name: 'billing', values: wave(11, 22, 30, 52) },
  { name: 'search', values: wave(15, 30, 34, 18) },
  { name: 'worker', values: wave(19, 24, 29, 64) },
  { name: 'web', values: wave(23, 34, 42, 12) },
]

/** The reference state: a night-shift operations panel. One cursor reads every row, and the band count reshapes the folding. */
export function HorizonChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Service load overnight">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Service load</span>
            <span className={d.sub}>Night shift, half-hour samples</span>
          </div>
          <span className={d.headMeta}><Server size={iconSize.sm} aria-hidden="true" />Invoice batch at 2:30</span>
        </header>
        <div className={d.body}>
          <HorizonChart series={services} title="Load by service" />
        </div>
        <footer className={d.foot}>
          <span>Worker and billing spike with the batch</span>
          <span data-push="">Sweep across the rows to read one moment</span>
        </footer>
      </section>
      <p className={d.muted}>Sample telemetry. The shared cursor and band control are real.</p>
    </div>
  )
}
