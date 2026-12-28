'use client'
import { Waypoints } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { RunTimeline } from './run-timeline'
import d from './run-timeline-demo.module.css'

/** The reference state: a completed agent run in an operations panel. Replay is user controlled, while scrubbing, span inspection and handoff tracing stay live. */
export function RunTimelineDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Agent run review">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Run review</span>
            <span className={d.sub}>Glasshouse operations, batch audit</span>
          </div>
          <span className={d.headMeta}><Waypoints size={iconSize.sm} aria-hidden="true" />Five agents, 72 seconds</span>
        </header>
        <div className={d.body}>
          <RunTimeline className={d.flush} autoPlay={false} />
        </div>
        <footer className={d.foot}>
          <span>Finished run, shown in full</span>
          <span data-push="">Press play to replay the handoffs</span>
        </footer>
      </section>
      <p className={d.muted}>Sample agent run. Events and token counts are invented; replay, scrubbing, span inspection and handoff tracing are real.</p>
    </div>
  )
}
