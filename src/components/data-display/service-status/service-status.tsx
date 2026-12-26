'use client'
import { useState } from 'react'
import { useInterval } from '../../../hooks/use-timers'
import { seeded } from '../../../utilities/cx'
import { Collapse, kit, Panel, Pill, Row, Swap } from '../../kit/kit'
import { Tooltip } from '../../overlays/tooltip/tooltip'

export type Service = { name: string; health: 'ok' | 'degraded' | 'down'; latency: number; updates?: string[] }
const sample: Service[] = [{ name: 'API', health: 'ok', latency: 120 }, { name: 'Inference', health: 'degraded', latency: 840, updates: ['09:10 Investigating slow responses', '09:25 Capacity added'] }, { name: 'Storage', health: 'ok', latency: 45 }]
const tone = { ok: 'success', degraded: 'warning', down: 'danger' } as const
const word = { ok: 'Operational', degraded: 'Degraded', down: 'Down' }

/** Provider health with a 30 day strip, incident timeline and a visible recheck countdown. */
export function ServiceStatus({ services = sample, every = 30 }: { services?: Service[]; every?: number }) {
  const [open, setOpen] = useState<string | null>(null)
  const [left, setLeft] = useState(every)
  const [checks, setChecks] = useState(0)
  useInterval(() => { if (left <= 1) { setLeft(every); setChecks(checks + 1) } else setLeft(left - 1) }, 1000)
  return (
    <Panel title="Service status" description={`Next check in ${left}s`}>
      {services.map((s, i) => {
        const r = seeded(i + 3)
        const days = Array.from({ length: 30 }, (_, d) => (d > 27 && s.health !== 'ok' ? s.health : r() > 0.95 ? 'degraded' : 'ok'))
        return (
          <div key={s.name} className={kit.stack}>
            <button type="button" className={kit.choice} aria-expanded={open === s.name} disabled={!s.updates} onClick={() => setOpen(open === s.name ? null : s.name)} style={{ opacity: 1 }}>
              <span className={kit.grow}>{s.name}</span>
              <span className={`${kit.num} ${kit.muted}`}><Swap id={checks}>{s.latency + ((checks * 7) % 13)} ms</Swap></span>
              <Pill tone={tone[s.health]}>{word[s.health]}</Pill>
            </button>
            <Tooltip content={`${days.filter((d) => d === 'ok').length} of 30 days without incident`}>
              <div tabIndex={0} role="img" aria-label={`${s.name}: last 30 days`} style={{ display: 'flex', gap: 'var(--space-1)', height: 'var(--space-8)' }}>
                {days.map((d, n) => <span key={n} style={{ flex: 1, borderRadius: 'var(--space-1)', background: `var(--${tone[d]})` }} />)}
              </div>
            </Tooltip>
            <Collapse open={open === s.name}><ol className={kit.list}>{s.updates?.map((u) => <li key={u}><Row>{u}</Row></li>)}</ol></Collapse>
          </div>
        )
      })}
    </Panel>
  )
}
