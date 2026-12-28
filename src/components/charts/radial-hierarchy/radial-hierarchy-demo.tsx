'use client'
import { CalendarDays } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { RadialHierarchy } from './radial-hierarchy'
import d from './radial-hierarchy-demo.module.css'

/** The reference state: a rehearsal planning panel. Segments zoom, the term switch morphs every arc and the ledger stays in step. */
export function RadialHierarchyDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Rehearsal planning report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Rehearsal planner</span>
            <span className={d.sub}>Kendal Conservatoire, ensemble operations</span>
          </div>
          <span className={d.headMeta}><CalendarDays size={iconSize.sm} aria-hidden="true" />Autumn and spring terms</span>
        </header>
        <div className={d.body}>
          <RadialHierarchy className={d.flush} />
        </div>
        <footer className={d.foot}>
          <span>Spring term opens on the whole orchestra</span>
          <span data-push="">Open a segment or ledger row to zoom in</span>
        </footer>
      </section>
      <p className={d.muted}>Sample rehearsal log. Hours are invented; zooming, keyboard traversal and term morphing are real.</p>
    </div>
  )
}
