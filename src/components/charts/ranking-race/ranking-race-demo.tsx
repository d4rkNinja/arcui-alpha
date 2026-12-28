'use client'
import { Clock } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { RankingRace } from './ranking-race'
import d from './ranking-race-demo.module.css'

/** The reference state: a depot league in an operations panel. Playback is user controlled, while scrubbing, row reading and overtaking motion stay live. */
export function RankingRaceDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Depot league report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Depot league</span>
            <span className={d.sub}>Harbour parcel cooperative</span>
          </div>
          <span className={d.headMeta}><Clock size={iconSize.sm} aria-hidden="true" />Twelve weeks, one frame at a time</span>
        </header>
        <div className={d.body}>
          <RankingRace className={d.flush} autoPlay={false} />
        </div>
        <footer className={d.foot}>
          <span>Top six depots stay in view</span>
          <span data-push="">Press play or scrub the timeline</span>
        </footer>
      </section>
      <p className={d.muted}>Sample delivery league. Parcel counts are invented; playback, scrubbing and row motion are real.</p>
    </div>
  )
}
