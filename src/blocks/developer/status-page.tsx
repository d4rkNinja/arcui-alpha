'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronDown, Fuel, KeyRound, Anchor, Construction } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { DAYS, INCIDENTS, MINUTES_PER_DAY, POINTS, SERVICES, WEEK, dayLabel, latency, sampleTime, type DayLevel, type ServiceId, type StatusIncident, type StatusService } from './status-page-data'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import s from './status-page.module.css'

const icons: Record<ServiceId, typeof Anchor> = { api: Anchor, dashboard: Fuel, webhooks: Construction, auth: KeyRound }
const TARGET = 300
const SCALE = 420
const SIM_DAY = DAYS - 1
const COLUMNS = Math.ceil(DAYS / WEEK)
const RANK: Record<DayLevel, number> = { up: 0, degraded: 1, down: 2 }

export interface StatusPageProps {
  /** Services to show, each with a 90 day calendar and waiting time baselines. */
  services?: StatusService[]
  /** Incidents in the window, newest first. */
  incidents?: StatusIncident[]
  /** Service whose calendar and waiting times are shown first. */
  defaultService?: ServiceId
}

/** Yard status for a boat hire wharf. The log of incidents leads on the left. The right side lists the services as 13 week blocks and opens the chosen one as a day calendar with a range chart of waiting times. Data is sample data. */
export function StatusPage({ services = SERVICES, incidents = INCIDENTS, defaultService = 'api' }: StatusPageProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const calm = transitions.instant
  const [selected, setSelected] = useState<ServiceId>(defaultService)
  const [day, setDay] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [openIncident, setOpenIncident] = useState<string | null>(null)
  const [simulated, setSimulated] = useState(false)
  const [announce, setAnnounce] = useState('')

  const days = (svc: ServiceId) => {
    const list: Array<{ level: DayLevel; minutes: number; title: string }> = Array.from({ length: DAYS }, () => ({ level: 'up' as DayLevel, minutes: 0, title: '' }))
    for (const inc of incidents) if (inc.services.includes(svc)) list[inc.day] = { level: inc.level, minutes: inc.minutes, title: inc.title }
    if (simulated && svc === 'api') list[SIM_DAY] = { level: 'down', minutes: 9, title: 'Booking page stopped updating (simulated)' }
    return list
  }
  const uptime = (svc: ServiceId) => {
    const down = days(svc).reduce((n, d) => n + d.minutes, 0)
    return (100 - (down / (DAYS * MINUTES_PER_DAY)) * 100).toFixed(2)
  }
  const weeks = (svc: ServiceId) => {
    const list = days(svc)
    return Array.from({ length: COLUMNS }, (_, w) => list.slice(w * WEEK, w * WEEK + WEEK).reduce<DayLevel>((worst, d) => (RANK[d.level] > RANK[worst] ? d.level : worst), 'up'))
  }

  const service = services.find((x) => x.id === selected) ?? services[0]
  const calendar = days(service.id)
  const data = useMemo(() => latency(service, service.p95), [service])
  const shown = hover ?? POINTS - 1
  const point = data[shown]
  const read = day === null ? null : calendar[day]

  const X0 = 36, X1 = 632, Y0 = 8, Y1 = 176
  const slot = (X1 - X0) / POINTS
  const px = (i: number) => X0 + slot * i
  const py = (v: number) => Y1 - ((Y1 - Y0) * Math.min(v, SCALE)) / SCALE
  const morph = reduced ? calm : transitions.chart

  const select = (id: ServiceId) => { setSelected(id); setDay(null); setAnnounce(`${services.find((x) => x.id === id)?.name} calendar and waiting times shown.`) }
  const describe = (d: number) => {
    const info = calendar[d]
    return `${dayLabel(d)}${d === DAYS - 1 ? ', today' : ''}: ${info.minutes ? `${info.minutes} minutes of ${info.level === 'down' ? 'being out of use' : 'slow service'}` : 'no problems'}.`
  }
  const look = (d: number) => { const n = Math.max(0, Math.min(DAYS - 1, d)); setDay(n); setAnnounce(describe(n)) }
  const onCalKey = (e: KeyboardEvent) => {
    const at = day ?? DAYS - 1
    const map: Record<string, number> = { ArrowUp: at - 1, ArrowDown: at + 1, ArrowLeft: at - WEEK, ArrowRight: at + WEEK, PageUp: at - 28, PageDown: at + 28, Home: 0, End: DAYS - 1 }
    if (e.key === 'Escape') { setDay(null); return }
    if (e.key in map) { e.preventDefault(); look(map[e.key]) }
  }
  const onCalMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const col = Math.floor(((e.clientX - box.left) / box.width) * COLUMNS)
    const row = Math.floor(((e.clientY - box.top) / box.height) * WEEK)
    const d = col * WEEK + row
    if (col < 0 || row < 0 || d >= DAYS) { setDay(null); return }
    setDay(d)
  }
  const onChartMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * 640
    setHover(Math.max(0, Math.min(POINTS - 1, Math.floor((x - X0) / slot))))
  }
  const onChartKey = (e: KeyboardEvent) => {
    const at = hover ?? POINTS - 1
    const map: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: POINTS - 1 }
    if (e.key === 'Escape') { setHover(null); return }
    if (e.key in map) {
      e.preventDefault()
      const n = Math.max(0, Math.min(POINTS - 1, map[e.key]))
      setHover(n)
      setAnnounce(`${sampleTime(n)}: slowest one in twenty ${data[n].p95} seconds, typical ${data[n].p50} seconds.`)
    }
  }
  const toggleSim = () => { setSimulated((v) => !v); setAnnounce(simulated ? 'Simulated fault cleared.' : 'Simulated fault: the booking page has stopped updating.') }

  const allIncidents = simulated
    ? [{ id: 'sim', title: 'Booking page stopped updating', day: SIM_DAY, minutes: 9, level: 'down' as const, services: ['api' as ServiceId], updates: [{ label: 'Looking into it', time: '16:45', text: 'Simulated fault. Nothing is wrong at the real wharf.' }] }, ...incidents]
    : incidents
  const operational = !simulated
  const hoverTime = hover === null ? '16:45' : sampleTime(hover)
  const nameOf = (id: ServiceId) => services.find((x) => x.id === id)?.name ?? id

  return (
    <motion.div className={s.page} data-house {...enter}>
      <header className={s.head}>
        <h3 className={s.headTitle}>Wharf status</h3>
        <p className={s.status} data-ok={operational || undefined}>
          <span className={s.dot} aria-hidden="true" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={operational ? 'ok' : 'down'} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? calm : transitions.enter}>
              {operational ? 'All four services are working' : 'Berth bookings are down, the office is checking'}
            </motion.span>
          </AnimatePresence>
        </p>
        <Button size="sm" variant="secondary" aria-pressed={simulated} onClick={toggleSim}>{simulated ? 'Clear simulated fault' : 'Simulate a fault'}</Button>
      </header>

      <div className={s.body}>
        <section className={s.log} aria-labelledby={`${uid}-inc`}>
          <div className={s.panelHead}>
            <h4 id={`${uid}-inc`} className={s.title}>Yard log</h4>
            <p className={s.muted}>{allIncidents.length} entries since {dayLabel(0)}</p>
          </div>
          <ul className={s.incidents}>
            {allIncidents.map((inc) => {
              const open = openIncident === inc.id
              const mine = inc.services.includes(service.id)
              return (
                <li key={inc.id} className={s.incident} data-level={inc.level} data-mine={mine || undefined}>
                  {/* reuse-ok: the whole incident row (title, facts, chevron) is one disclosure hit area */}
                  <button type="button" className={s.incidentHead} aria-expanded={open} aria-controls={`${uid}-${inc.id}`} onClick={() => setOpenIncident(open ? null : inc.id)}>
                    <span className={s.grow}>
                      <span className={s.incidentTitle}>{inc.title}</span>
                      <span className={s.muted}>{inc.id === 'sim' ? 'Today' : dayLabel(inc.day)} · {inc.minutes} min · {inc.services.map(nameOf).join(', ')}</span>
                    </span>
                    <ChevronDown size={iconSize.md} className={s.chev} data-open={open || undefined} aria-hidden="true" />
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div id={`${uid}-${inc.id}`} key="detail" className={s.clip} initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? calm : transitions.collapse}>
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

        <div className={s.main}>
          <section className={s.index} aria-labelledby={`${uid}-up`}>
            <div className={s.panelHead}>
              <h4 id={`${uid}-up`} className={s.title}>Weeks in service</h4>
              <p className={s.muted}>13 weeks from {dayLabel(0)}</p>
            </div>
            <ul className={s.services}>
              <ElasticIndicator selector='[data-selected]' className={s.highlight} />
              {services.map((svc) => {
                const Icon = icons[svc.id]
                const on = svc.id === selected
                return (
                  <li key={svc.id} className={s.service} data-selected={on || undefined}>
                    {/* reuse-ok: a bare text trigger under the row selection mark; Button's pressed well would draw a second selection inside it */}
                    <button type="button" className={s.name} aria-pressed={on} aria-label={`${svc.name}, ${uptime(svc.id)}% in service`} onClick={() => select(svc.id)}>
                      <Icon size={iconSize.md} aria-hidden="true" />
                      <span>{svc.name}</span>
                    </button>
                    <span className={s.weeks} aria-hidden="true">
                      {weeks(svc.id).map((level, i) => <span key={i} className={s.week} data-level={level} style={{ '--i': i } as CSSProperties} />)}
                    </span>
                    <span className={s.pct}>{uptime(svc.id)}%</span>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className={s.detail} aria-labelledby={`${uid}-cal`}>
            <div className={s.panelHead}>
              <h4 id={`${uid}-cal`} className={s.title}>{service.name} by day</h4>
              <p className={s.muted}>Each column is one week, top to bottom</p>
            </div>
            <div className={s.calWrap}>
              <div
                className={s.calendar} role="group" tabIndex={0}
                aria-label={`${service.name}, ${uptime(service.id)}% in service over the last 90 days. Left and right move a week, up and down move a day.`}
                onKeyDown={onCalKey} onPointerMove={onCalMove} onPointerLeave={() => setDay(null)} onBlur={() => setDay(null)}
              >
                {calendar.map((d, i) => <span key={i} className={s.cell} data-level={d.level} data-active={day === i || undefined} style={{ '--i': i } as CSSProperties} />)}
              </div>
              <p className={s.readout} aria-hidden="true">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={day ?? 'none'} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? calm : transitions.press}>
                    {read && day !== null ? <><strong>{dayLabel(day)}{day === DAYS - 1 ? ' (today)' : ''}</strong> {read.minutes ? `${read.minutes} min · ${read.title}` : 'No problems'}</> : 'Point at a day or use the arrow keys to read it.'}
                  </motion.span>
                </AnimatePresence>
              </p>
            </div>

            <div className={s.panelHead}>
              <h4 id={`${uid}-rt`} className={s.title}>Waiting time</h4>
              <p className={s.muted}>Last 24 hours · {hoverTime}</p>
            </div>
            <dl className={s.legend}>
              <div><dt><span className={s.key} data-k="range" />Slowest 1 in 20</dt><dd><InlineCounter value={point.p95} label="slowest one in twenty, seconds" /> <span className={s.unit}>s</span></dd></div>
              <div><dt><span className={s.key} data-k="p50" />Typical</dt><dd><InlineCounter value={point.p50} label="typical wait, seconds" /> <span className={s.unit}>s</span></dd></div>
              <div><dt><span className={s.key} data-k="target" />Limit</dt><dd>{TARGET} <span className={s.unit}>s</span></dd></div>
            </dl>
            <div className={s.chart} tabIndex={0} role="group" aria-label={`${service.name} waiting time, last 24 hours. Latest slowest one in twenty ${data[POINTS - 1].p95} seconds, typical ${data[POINTS - 1].p50} seconds, limit ${TARGET}. Arrow keys inspect readings.`} onKeyDown={onChartKey} onPointerMove={onChartMove} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}>
              <svg viewBox="0 0 640 200" className={s.svg} aria-hidden="true">
                {[0, 100, 200, 300, 400].map((t) => (
                  <g key={t}>
                    <line x1={X0} x2={X1} y1={py(t)} y2={py(t)} className={s.gridLine} />
                    <text x={X0 - 8} y={py(t) + 4} textAnchor="end" className={s.axisText}>{t}</text>
                  </g>
                ))}
                {[[0, '17:30'], [12, '23:30'], [24, '05:30'], [36, '11:30']].map(([i, t]) => <text key={t} x={px(i as number)} y={Y1 + 20} className={s.axisText}>{t}</text>)}
                {data.map((d, i) => (
                  <motion.rect
                    key={i} x={px(i) + slot * 0.2} width={slot * 0.6} className={s.range} data-over={d.p95 > TARGET || undefined} data-active={shown === i && hover !== null ? true : undefined}
                    initial={false} animate={{ y: py(d.p95), height: Math.max(2, py(d.p50) - py(d.p95)) }} transition={morph}
                  />
                ))}
                {data.map((d, i) => <motion.line key={`m${i}`} x1={px(i) + slot * 0.1} x2={px(i) + slot * 0.9} className={s.median} initial={false} animate={{ y1: py(d.p50), y2: py(d.p50) }} transition={morph} />)}
                <line x1={X0} x2={X1} y1={py(TARGET)} y2={py(TARGET)} className={s.target} />
              </svg>
            </div>
          </section>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </motion.div>
  )
}
