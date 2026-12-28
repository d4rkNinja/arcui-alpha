'use client'
import { Music2 } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { SankeyChart } from './sankey-chart'
import d from './sankey-chart-demo.module.css'

/** The reference state: an admissions flow in a recruitment panel. Year switching morphs the ribbons, and the particle layer is a deliberate opt-in. */
export function SankeyChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Admissions flow report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Admissions flow</span>
            <span className={d.sub}>Kendal Conservatoire, recruitment</span>
          </div>
          <span className={d.headMeta}><Music2 size={iconSize.sm} aria-hidden="true" />Two intake years</span>
        </header>
        <div className={d.body}>
          <SankeyChart className={d.flush} defaultParticles={false} />
        </div>
        <footer className={d.foot}>
          <span>Four hundred applicants in the 2026 sample</span>
          <span data-push="">Point at a ribbon, or switch on moving dots</span>
        </footer>
      </section>
      <p className={d.muted}>Sample admissions. Counts are invented; flow tracing, keyboard traversal, year morphing and particles are real.</p>
    </div>
  )
}
