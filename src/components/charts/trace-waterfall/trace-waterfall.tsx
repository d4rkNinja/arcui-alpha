'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { kit, Panel, Pill, Collapse } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type Span = { name: string; service: string; start: number; ms: number; depth: number; error?: boolean }
const sample: Span[] = [{ name: 'GET /orders', service: 'gateway', start: 0, ms: 420, depth: 0 }, { name: 'authorize', service: 'auth', start: 8, ms: 40, depth: 1 }, { name: 'list orders', service: 'orders', start: 52, ms: 340, depth: 1 }, { name: 'SELECT orders', service: 'db', start: 70, ms: 260, depth: 2 }, { name: 'enrich prices', service: 'pricing', start: 335, ms: 48, depth: 2, error: true }]

/** A distributed trace as staggered bars; select a span for its detail. */
export function TraceWaterfall({ spans = sample }: { spans?: Span[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const [run, setRun] = useState(0)
  const total = Math.max(...spans.map((s) => s.start + s.ms))
  const slowest = [...spans].filter((s) => s.depth > 0).sort((a, b) => b.ms - a.ms)[0]
  return (
    <Panel title="Request trace" description={`${total} ms total`} actions={<Button size="sm" variant="ghost" onClick={() => setRun(run + 1)}>Replay</Button>}>
      <ul className={kit.list}>
        {spans.map((s, i) => (
          <li key={s.name}>
            <button type="button" className={kit.choice} aria-expanded={open === s.name} onClick={() => setOpen(open === s.name ? null : s.name)}>
              <span className={kit.truncate} style={{ width: '30%', paddingInlineStart: `calc(var(--space-3) * ${s.depth})` }}>{s.name}</span>
              <span className={kit.grow} style={{ position: 'relative', height: 'var(--space-2)' }}>
                <motion.span key={run} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ ...transitions.chart, delay: i * stagger.line }} style={{ position: 'absolute', insetBlock: 0, left: `${(s.start / total) * 100}%`, width: `${(s.ms / total) * 100}%`, transformOrigin: 'left', borderRadius: 'var(--radius-pill)', background: s.error ? 'var(--danger)' : s === slowest ? 'var(--warning)' : 'var(--series-1)' }} />
              </span>
              <span className={`${kit.num} ${kit.small}`}>{s.ms} ms</span>
              {s.error && <Pill tone="danger">Error</Pill>}
            </button>
            <Collapse open={open === s.name}><p className={kit.tile}>Service {s.service}, starts at {s.start} ms.{s === slowest ? ' Slowest child span.' : ''}</p></Collapse>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
