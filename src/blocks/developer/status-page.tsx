'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronDown, Code2, KeyRound, LayoutGrid, Webhook } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { DAYS, INCIDENTS, MINUTES_PER_DAY, POINTS, SERVICES, dayLabel, latency, sampleTime, type DayLevel, type ServiceId, type StatusIncident, type StatusService } from './status-page-data'
import s from './status-page.module.css'

const icons: Record<ServiceId, typeof Code2> = { api: Code2, dashboard: LayoutGrid, webhooks: Webhook, auth: KeyRound }
const TARGET = 400
const SIM_DAY = DAYS - 1

export interface StatusPageProps {
  /** Services to show, each with a 90 day strip and latency baselines. */
  services?: StatusService[]
  /** Incidents in the window, newest first. */
  incidents?: StatusIncident[]
  /** Service whose latency is charted first. */
  defaultService?: ServiceId
}

/** Status page: 90 day uptime strips per service, a latency chart that follows the selected service, and expandable incidents. Data is sample data. */
export function StatusPage({ services = SERVICES, incidents = INCIDENTS, defaultService = 'api' }: StatusPageProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [selected, setSelected] = useState<ServiceId>(defaultService)
  const [inspect, setInspect] = useState<{ id: ServiceId; day: number; x: number } | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [openIncident, setOpenIncident] = useState<string | null>(null)
  const [simulated, setSimulated] = useState(false)
  const [announce, setAnnounce] = useState('')
  const strips = useRef(new Map<ServiceId, HTMLDivElement>())

  const days = (svc: ServiceId) => {
    const list: Array<{ level: DayLevel; minutes: number; title: string }> = Array.from({ length: DAYS }, () => ({ level: 'up' as DayLevel, minutes: 0, title: '' }))
    for (const inc of incidents) if (inc.services.includes(svc)) list[inc.day] = { level: inc.level, minutes: inc.minutes, title: inc.title }
    if (simulated && svc === 'api') list[SIM_DAY] = { level: 'down', minutes: 12, title: 'Elevated error rates on the API (simulated)' }
    return list
  }
  const uptime = (svc: ServiceId) => {
    const down = days(svc).reduce((n, d) => n + d.minutes, 0)
    return (100 - (down / (DAYS * MINUTES_PER_DAY)) * 100).toFixed(2)
  }

  const service = services.find((x) => x.id === selected) ?? services[0]
  const data = useMemo(() => latency(service, service.p95), [service])
  const shown = hover ?? POINTS - 1
  const point = data[shown]

  const X0 = 40, X1 = 596, Y0 = 8, Y1 = 188
  const px = (i: number) => X0 + ((X1 - X0) * i) / (POINTS - 1)
  const py = (v: number) => Y1 - ((Y1 - Y0) * Math.min(v, 500)) / 500
  const smooth = (values: number[]) => {
    const pts = values.map((v, i) => [px(i), py(v)] as const)
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
    }
    return d
  }
  const p95d = smooth(data.map((x) => x.p95))
  const p50d = smooth(data.map((x) => x.p50))
  const aread = `${p95d}L${X1} ${Y1}L${X0} ${Y1}Z`
  const morph = reduced ? { duration: 0 } : transitions.chart

  const select = (id: ServiceId) => { setSelected(id); setAnnounce(`${services.find((x) => x.id === id)?.name} latency shown.`) }
  const look = (id: ServiceId, day: number) => {
    const el = strips.current.get(id)
    const d = Math.max(0, Math.min(DAYS - 1, day))
    const raw = el ? (el.clientWidth * (d + 0.5)) / DAYS : 0
    const x = el ? Math.max(96, Math.min(el.clientWidth - 96, raw)) : 0
    setInspect({ id, day: d, x })
    const info = days(id)[d]
    setAnnounce(`${dayLabel(d)}${d === DAYS - 1 ? ', today' : ''}: ${info.minutes ? `${info.minutes} minutes of ${info.level === 'down' ? 'downtime' : 'degraded service'}` : 'no incidents'}.`)
  }
  const onStripKey = (e: KeyboardEvent, id: ServiceId) => {
    const at = inspect?.id === id ? inspect.day : DAYS - 1
    const map: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, PageUp: at - 7, PageDown: at + 7, Home: 0, End: DAYS - 1 }
    if (e.key === 'Escape') { setInspect(null); return }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id); return }
    if (e.key in map) { e.preventDefault(); look(id, map[e.key]) }
  }
  const onStripMove = (e: PointerEvent<HTMLDivElement>, id: ServiceId) => {
    const box = e.currentTarget.getBoundingClientRect()
    look(id, Math.floor(((e.clientX - box.left) / box.width) * DAYS))
  }
  const onChartMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * 640
    setHover(Math.max(0, Math.min(POINTS - 1, Math.round(((x - X0) / (X1 - X0)) * (POINTS - 1)))))
  }
  const onChartKey = (e: KeyboardEvent) => {
    const at = hover ?? POINTS - 1
    const map: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: POINTS - 1 }
    if (e.key === 'Escape') { setHover(null); return }
    if (e.key in map) {
      e.preventDefault()
      const n = Math.max(0, Math.min(POINTS - 1, map[e.key]))
      setHover(n)
      setAnnounce(`${sampleTime(n)} UTC: p95 ${data[n].p95} milliseconds, p50 ${data[n].p50} milliseconds.`)
    }
  }
  const toggleSim = () => { setSimulated((v) => !v); setAnnounce(simulated ? 'Simulated incident resolved.' : 'Simulated incident: the API is down.') }

  const allIncidents = simulated
    ? [{ id: 'sim', title: 'Elevated error rates on the API', day: SIM_DAY, minutes: 12, level: 'down' as const, services: ['api' as ServiceId], updates: [{ label: 'Investigating', time: '14:30 UTC', text: 'Simulated incident. Nothing is wrong with a real service.' }] }, ...incidents]
    : incidents
  const operational = !simulated
  const hoverTime = hover === null ? '14:30 UTC' : `${sampleTime(hover)} UTC`

  return (
    <motion.div className={s.page} {...enter}>
      <section className={cx(s.block, s.summary)} aria-labelledby={`${uid}-sum`}>
        <div className={s.grow}>
          <h3 id={`${uid}-sum`} className={s.title}>Service status</h3>
          <p className={s.status} data-ok={operational || undefined}>
            <span className={s.dot} aria-hidden="true" />
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={operational ? 'ok' : 'down'} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                {operational ? 'All systems operational' : 'API outage, we are investigating'}
              </motion.span>
            </AnimatePresence>
          </p>
        </div>
        <Button size="sm" variant="secondary" aria-pressed={simulated} onClick={toggleSim}>{simulated ? 'Resolve simulated incident' : 'Simulate an incident'}</Button>
      </section>

      <section className={s.block} aria-labelledby={`${uid}-up`}>
        <h3 id={`${uid}-up`} className={s.title}>Uptime</h3>
        <p className={s.muted}>Last 90 days</p>
        <ul className={s.services}>
          {services.map((svc) => {
            const Icon = icons[svc.id]
            const list = days(svc.id)
            const on = svc.id === selected
            const active = inspect?.id === svc.id ? inspect : null
            return (
              <li key={svc.id} className={s.service} data-selected={on || undefined}>
                {on && <motion.span layoutId={`${uid}-hl`} className={s.highlight} transition={reduced ? { duration: 0 } : transitions.layout} />}
                <div className={s.serviceHead}>
                  <button type="button" className={s.name} aria-pressed={on} onClick={() => select(svc.id)}><Icon size={16} aria-hidden="true" />{svc.name}</button>
                  <span className={s.pct}>{uptime(svc.id)}%</span>
                </div>
                <div
                  ref={(n) => { if (n) strips.current.set(svc.id, n); else strips.current.delete(svc.id) }}
                  className={s.strip} role="group" tabIndex={0}
                  aria-label={`${svc.name}, ${uptime(svc.id)}% uptime in the last 90 days. Arrow keys inspect days, Enter selects.`}
                  onKeyDown={(e) => onStripKey(e, svc.id)} onPointerMove={(e) => onStripMove(e, svc.id)} onPointerLeave={() => setInspect(null)} onClick={() => select(svc.id)} onBlur={() => setInspect(null)}
                >
                  {list.map((d, i) => <span key={i} className={s.bar} data-level={d.level} data-active={active?.day === i || undefined} style={{ '--i': i } as CSSProperties} />)}
                  <AnimatePresence>
                    {active && (
                      <motion.div className={s.tip} initial={{ opacity: 0, x: active.x }} animate={{ opacity: 1, x: active.x }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press} aria-hidden="true">
                        <strong>{dayLabel(active.day)}{active.day === DAYS - 1 ? ' (today)' : ''}</strong>
                        <span>{list[active.day].minutes ? `${list[active.day].minutes} min · ${list[active.day].title}` : 'No incidents'}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </li>
            )
          })}
        </ul>
        <div className={s.axis} aria-hidden="true"><span>{dayLabel(0)}</span><span>Today</span></div>
      </section>

      <section className={s.block} aria-labelledby={`${uid}-rt`}>
        <div className={s.rtHead}>
          <div className={s.grow}>
            <h3 id={`${uid}-rt`} className={s.title}>Response time</h3>
            <p className={s.muted}>{service.name} · last 24 hours</p>
          </div>
          <span className={s.muted}>{hoverTime}</span>
        </div>
        <dl className={s.legend}>
          <div><dt><span className={s.key} data-k="p95" />p95</dt><dd><InlineCounter value={point.p95} label="p95 milliseconds" /> <span className={s.unit}>ms</span></dd></div>
          <div><dt><span className={s.key} data-k="p50" />p50</dt><dd><InlineCounter value={point.p50} label="p50 milliseconds" /> <span className={s.unit}>ms</span></dd></div>
          <div><dt><span className={s.key} data-k="target" />Target</dt><dd>{TARGET} <span className={s.unit}>ms</span></dd></div>
        </dl>
        <div className={s.chart} tabIndex={0} role="group" aria-label={`${service.name} response time, last 24 hours. Latest p95 ${data[POINTS - 1].p95} milliseconds, p50 ${data[POINTS - 1].p50} milliseconds, target ${TARGET}. Arrow keys inspect points.`} onKeyDown={onChartKey} onPointerMove={onChartMove} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}>
          <svg viewBox="0 0 640 216" className={s.svg} aria-hidden="true">
            {[0, 100, 200, 300, 400, 500].map((t) => (
              <g key={t}>
                <line x1={X0} x2={X1} y1={py(t)} y2={py(t)} className={s.gridLine} />
                <text x={X0 - 8} y={py(t) + 4} textAnchor="end" className={s.axisText}>{t}</text>
              </g>
            ))}
            {[[6, '18:00'], [18, '00:00'], [30, '06:00'], [42, '12:00']].map(([i, t]) => <text key={t} x={px(i as number)} y={Y1 + 22} textAnchor="middle" className={s.axisText}>{t}</text>)}
            <line x1={X0} x2={X1} y1={py(TARGET)} y2={py(TARGET)} className={s.target} />
            <motion.path className={s.area} initial={false} animate={{ d: aread }} transition={morph} />
            <motion.path className={s.p95} initial={false} animate={{ d: p95d }} transition={morph} />
            <motion.path className={s.p50} initial={false} animate={{ d: p50d }} transition={morph} />
            <text x={X1 + 8} y={py(data[POINTS - 1].p95) + 4} className={s.endLabel}>p95</text>
            <text x={X1 + 8} y={py(data[POINTS - 1].p50) + 4} className={s.endLabel}>p50</text>
            <motion.g initial={false} animate={{ x: px(shown), opacity: hover === null ? 0 : 1 }} transition={reduced ? { duration: 0 } : transitions.press}>
              <line y1={Y0} y2={Y1} className={s.cursor} />
              <circle cy={py(point.p95)} r={4} className={s.pt95} />
              <circle cy={py(point.p50)} r={4} className={s.pt50} />
            </motion.g>
          </svg>
        </div>
      </section>

      <section className={s.block} aria-labelledby={`${uid}-inc`}>
        <h3 id={`${uid}-inc`} className={s.title}>Incidents</h3>
        <p className={s.muted}>{allIncidents.length} in 90 days</p>
        <ul className={s.incidents}>
          {allIncidents.map((inc) => {
            const open = openIncident === inc.id
            return (
              <li key={inc.id} className={s.incident}>
                <button type="button" className={s.incidentHead} aria-expanded={open} aria-controls={`${uid}-${inc.id}`} onClick={() => setOpenIncident(open ? null : inc.id)}>
                  <span className={s.grow}>
                    <span className={s.incidentTitle}>{inc.title}</span>
                    <span className={s.muted}>{inc.id === 'sim' ? 'Today' : dayLabel(inc.day)} · {inc.minutes} min</span>
                  </span>
                  <ChevronDown size={16} className={s.chev} data-open={open || undefined} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div id={`${uid}-${inc.id}`} key="detail" className={s.clip} initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
                      <ol className={s.updates}>
                        {inc.updates.map((u) => <li key={u.label}><span className={s.updateLabel}>{u.label}</span> <span className={s.muted}>{u.time}</span><p>{u.text}</p></li>)}
                      </ol>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      </section>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </motion.div>
  )
}
