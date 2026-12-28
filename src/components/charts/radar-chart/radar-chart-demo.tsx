'use client'
import { Music2 } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { RadarChart } from './radar-chart'
import d from './radar-chart-demo.module.css'

/** The reference state: an assessment panel for one ensemble. The overlay switch morphs the web, and the ledger reads every measure. */
export function RadarChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Ensemble readiness report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Ensemble readiness</span>
            <span className={d.sub}>Kendal Conservatoire, spring assessment</span>
          </div>
          <span className={d.headMeta}><Music2 size={iconSize.sm} aria-hidden="true" />Six rehearsal measures</span>
        </header>
        <div className={d.body}>
          <RadarChart className={d.flush} />
        </div>
        <footer className={d.foot}>
          <span>Strings compared with one section at a time</span>
          <span data-push="">Swap the overlay or point at the web</span>
        </footer>
      </section>
      <p className={d.muted}>Sample assessment. Scores are invented; the comparison, keyboard reading and morphing are real.</p>
    </div>
  )
}
