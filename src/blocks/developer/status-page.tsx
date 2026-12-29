'use client'
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CodeXml, KeyRound, LayoutDashboard, Webhook } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { LineChart } from '../../components/charts/line-chart/line-chart'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { StatusDot } from '../../components/data-display/status-dot/status-dot'
import { Accordion } from '../../components/disclosure/accordion/accordion'
import { enter, swap, transitions } from '../../design-system/motion/presets'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { DAYS, INCIDENTS, MINUTES_PER_DAY, POINTS, SERVICES, dayLabel, latency, sampleTime, type DayLevel, type ServiceId, type StatusIncident, type StatusService } from './status-page-data'
import s from './status-page.module.css'

const icons: Record<ServiceId, typeof CodeXml> = { api: CodeXml, dashboard: LayoutDashboard, webhooks: Webhook, auth: KeyRound }
const TARGET = 400
const TODAY = DAYS - 1
const LEVEL: Record<DayLevel, string> = { up: 'No incidents', degraded: 'Degraded', down: 'Outage' }

interface Day {
  level: DayLevel
  minutes: number
  title: string
}

/** Ninety bars that read as one slider: point at a day or step through them with the arrow keys. */
function History({ name, days, active, onActive }: { name: string; days: Day[]; active: number | null; onActive: (day: number | null) => void }) {
  const reduced = useReducedMotion()
  const at = active ?? TODAY
  const describe = (d: number) => `${dayLabel(d)}${d === TODAY ? ', today' : ''}: ${days[d].minutes ? `${LEVEL[days[d].level].toLowerCase()} for ${days[d].minutes} minutes, ${days[d].title}` : 'no incidents'}`
  const keys = (e: KeyboardEvent) => {
    const next = ({ ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 7, PageUp: at + 7, Home: 0, End: TODAY } as Record<string, number>)[e.key]
    if (e.key === 'Escape') return onActive(null)
    if (next === undefined) return
    e.preventDefault()
    onActive(Math.max(0, Math.min(TODAY, next)))
  }
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    onActive(Math.max(0, Math.min(TODAY, Math.floor(((e.clientX - box.left) / box.width) * DAYS))))
  }
  const share = at / TODAY
  return (
    <div
      className={s.history}
      role="slider"
      tabIndex={0}
      aria-label={`${name} history by day`}
      aria-valuemin={1}
      aria-valuemax={DAYS}
      aria-valuenow={at + 1}
      aria-valuetext={describe(at)}
      onKeyDown={keys}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onActive(null)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && onActive(at)}
      onBlur={() => onActive(null)}
    >
      <span className={s.bars} aria-hidden="true">
        {days.map((d, i) => <span key={i} className={s.bar} data-level={d.level} data-active={active === i || undefined} />)}
      </span>
      <AnimatePresence>
        {active !== null && (
          <motion.span className={s.tipTrack} aria-hidden="true" initial={{ opacity: 0, x: `${share * 100}%` }} animate={{ opacity: 1, x: `${share * 100}%` }} exit={{ opacity: 0, transition: transitions.exit }} transition={reduced ? transitions.instant : transitions.glide}>
            <span className={s.tip} style={{ translate: `${-share * 100}% 0` }}>
              <span className={s.tipDate}>{dayLabel(active)}{active === TODAY ? ', today' : ''}</span>
              <span className={s.tipText}>{days[active].minutes ? `${LEVEL[days[active].level]} · ${days[active].minutes} min` : 'No incidents'}</span>
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

export interface StatusPageProps {
  /** Services to show, each with 90 days of history and response time baselines. */
  services?: StatusService[]
  /** Incidents in the window, newest first. */
  incidents?: StatusIncident[]
  /** Service whose response times are charted first. */
  defaultService?: ServiceId
}

/** A public status page on one surface: overall state, a 90 day uptime strip per service, response time for the selected service, and past incidents. Data is sample data. */
export function StatusPage({ services = SERVICES, incidents = INCIDENTS, defaultService = 'api' }: StatusPageProps) {
  const reduced = useReducedMotion()
  const [selected, setSelected] = useState<ServiceId>(defaultService)
  const [hover, setHover] = useState<{ id: ServiceId; day: number } | null>(null)
  const [reading, setReading] = useState<number | null>(null)
  const [simulated, setSimulated] = useState(false)

  const all: StatusIncident[] = simulated
    ? [{ id: 'sim', title: 'Elevated API latency', day: TODAY, minutes: 9, level: 'degraded', services: ['api'], updates: [{ label: 'Investigating', time: '16:30', text: 'Simulated incident for this demo. No real service is affected.' }] }, ...incidents]
    : incidents

  const days = (id: ServiceId): Day[] => {
    const list: Day[] = Array.from({ length: DAYS }, () => ({ level: 'up', minutes: 0, title: '' }))
    for (const inc of all) if (inc.services.includes(id)) list[inc.day] = { level: inc.level, minutes: inc.minutes, title: inc.title }
    return list
  }
  const uptime = (id: ServiceId) => (100 - (days(id).reduce((n, d) => n + d.minutes, 0) / (DAYS * MINUTES_PER_DAY)) * 100).toFixed(2)

  const service = services.find((x) => x.id === selected) ?? services[0]
  const data = useMemo(
    () => latency(service, service.p95).map((d, i) => ({ key: String(i), label: `${sampleTime(i)} UTC`, axisLabel: i % 8 === 3 ? sampleTime(i) : undefined, values: { p95: d.p95, p50: d.p50, target: TARGET } })),
    [service],
  )
  const point = data[reading ?? POINTS - 1]
  const nameOf = (id: ServiceId) => services.find((x) => x.id === id)?.name ?? id
  const headline = simulated ? 'API is degraded' : 'All systems operational'

  return (
    <motion.section className={s.page} data-house="" aria-label="System status" {...enter}>
      <header className={s.head}>
        <div className={s.headMain}>
          <h2 className={s.title}>System status</h2>
          <p className={s.state} role="status">
            <StatusDot status={simulated ? 'degraded' : 'online'} label={simulated ? 'Degraded' : 'Operational'} showLabel={false} />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={headline} {...swap(1)}>{headline}</motion.span>
            </AnimatePresence>
          </p>
        </div>
        <Button size="sm" variant="secondary" aria-pressed={simulated} onClick={() => setSimulated((v) => !v)}>
          {simulated ? 'Clear incident' : 'Simulate incident'}
        </Button>
      </header>

      <div className={s.section}>
        <ul className={s.services}>
          <ElasticIndicator selector="[data-selected]" className={s.selection} />
          {services.map((svc) => {
            const Icon = icons[svc.id]
            const on = svc.id === service.id
            return (
              <li key={svc.id} className={s.service} data-selected={on || undefined}>
                {/* reuse-ok: the whole name and uptime line selects the service under the travelling pill; Button's own surface would draw a second one */}
                <button type="button" className={s.pick} aria-pressed={on} onClick={() => setSelected(svc.id)}>
                  <Icon size={iconSize.md} aria-hidden="true" />
                  <span className={s.name}>{svc.name}</span>
                  <span className={s.pct}>{uptime(svc.id)}%<span className={s.sr}> uptime</span></span>
                </button>
                <History name={svc.name} days={days(svc.id)} active={hover?.id === svc.id ? hover.day : null} onActive={(day) => setHover(day === null ? null : { id: svc.id, day })} />
              </li>
            )
          })}
        </ul>
        <p className={s.range}><span>{dayLabel(0)}</span><span>Today</span></p>
      </div>

      <section className={s.section} aria-label="Response time">
        <div className={s.sectionHead}>
          <div>
            <h3 className={s.heading}>Response time</h3>
            <p className={s.sub}>{service.name}, {reading === null ? 'last 24 hours' : point.label}</p>
          </div>
          <div className={s.readings}>
            <p><span className={s.figure}><AnimatedCounter size="sm" value={point.values.p95} /> <span className={s.unit}>ms</span></span><span className={s.sub}>p95</span></p>
            <p><span className={s.figure}><AnimatedCounter size="sm" value={point.values.p50} /> <span className={s.unit}>ms</span></span><span className={s.sub}>p50</span></p>
          </div>
        </div>
        <LineChart
          label={`${service.name} response time`}
          categoryLabel="Time"
          unit="ms"
          height={200}
          data={data}
          series={[
            { key: 'p95', label: 'p95' },
            { key: 'p50', label: 'p50' },
            { key: 'target', label: 'Target', dashed: true, area: false },
          ]}
          onActiveChange={(i) => setReading(i)}
        />
      </section>

      <section className={s.section} aria-label="Incidents">
        <div className={s.sectionHead}>
          <div>
            <h3 className={s.heading}>Past incidents</h3>
            <p className={s.sub}>{all.length} in the last {DAYS} days</p>
          </div>
        </div>
        <div className={s.incidents}>
          <Accordion
            key={simulated ? 'sim' : 'real'}
            defaultOpen={simulated ? 0 : -1}
            items={all.map((inc) => ({
              title: inc.title,
              icon: <span className={s.severity} data-level={inc.level} />,
              content: (
                <div className={s.detail}>
                  <p className={s.sub}>{inc.id === 'sim' ? 'Today' : dayLabel(inc.day)} · {LEVEL[inc.level]} for {inc.minutes} min · {inc.services.map(nameOf).join(', ')}</p>
                  <ol className={s.updates} data-reduced={reduced || undefined}>
                    {inc.updates.map((u) => (
                      <li key={u.label}>
                        <p className={s.update}><span className={s.updateLabel}>{u.label}</span> <span className={s.sub}>{u.time}</span></p>
                        <p className={s.updateText}>{u.text}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              ),
              meta: <span className={s.when}>{inc.id === 'sim' ? 'Today' : dayLabel(inc.day)}</span>,
            }))}
          />
        </div>
      </section>
    </motion.section>
  )
}

export default StatusPage
