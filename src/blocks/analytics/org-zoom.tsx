'use client'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent } from 'motion/react'
import { ChevronRight, Maximize2, Minus, Play, Plus, Square } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { fade, transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { clamp } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Swap } from '../../components/kit/kit'
import { InlineCounter } from '../../components/kit/kit'
import { STUDIO, dueLabel, layoutCompany, projectCount, taskCount, type Rect, type ZoomCompany } from './org-zoom-data'
import s from './org-zoom.module.css'

export type { ZoomCompany, ZoomTeam, ZoomProject, ZoomTask } from './org-zoom-data'

export interface OrgZoomProps {
  /** Company to draw: teams hold projects, projects hold tasks and people. Defaults to a sample studio. */
  data?: ZoomCompany
  /** Card heading. */
  title?: string
}

interface Focus { team: number | null; project: number | null }
const COMPANY: Focus = { team: null, project: null }
const INSET = { x: 20, top: 52, bottom: 56 }
const STATUS_LABEL = { done: 'Done', todo: 'To do', review: 'In review', doing: 'In progress', blocked: 'Blocked' } as const

/** A zoomable map of a company. Fly from teams into projects, tasks and people; the detail fades in as each level gets large enough. */
export function OrgZoom({ data = STUDIO, title = 'Studio map' }: OrgZoomProps) {
  const reduced = useReducedMotion()
  const reducedRef = useRef(reduced)
  useEffect(() => { reducedRef.current = reduced }, [reduced])
  const layout = useMemo(() => layoutCompany(data), [data])
  const [focus, setFocus] = useState<Focus>(COMPANY)
  const [cursor, setCursor] = useState<string | null>(null)
  const [zoomText, setZoomText] = useState('1.0')
  const [touring, setTouring] = useState(false)
  const [status, setStatus] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const size = useRef({ w: 0, h: 0 })
  const fitK = useRef(1)
  const focusRef = useRef<Focus>(COMPANY)
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const mk = useMotionValue(1)
  const flights = useRef<Array<{ stop: () => void }>>([])
  const tourStep = useRef(0)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef({ moved: 0, pinch: 0, captured: false })

  const rectFor = (f: Focus): Rect =>
    f.team !== null && f.project !== null ? layout.teams[f.team].projects[f.project]
      : f.team !== null ? layout.teams[f.team].rect
        : { x: 0, y: 0, w: layout.w, h: layout.h }
  const targetFor = (r: Rect) => {
    const { w, h } = size.current
    const availH = h - INSET.top - INSET.bottom
    const k = Math.min((w - INSET.x * 2) / r.w, availH / r.h)
    return { k, x: w / 2 - (r.x + r.w / 2) * k, y: INSET.top + availH / 2 - (r.y + r.h / 2) * k }
  }
  const stopFlights = () => { flights.current.forEach((f) => f.stop()); flights.current = [] }
  const go = (t: { x: number; y: number; k: number }, instant = false) => {
    stopFlights()
    if (instant || reducedRef.current) { mx.set(t.x); my.set(t.y); mk.set(t.k); return }
    const tr = { duration: duration.considered * 2, ease: easing.inOut }
    flights.current = [animate(mx, t.x, tr), animate(my, t.y, tr), animate(mk, t.k, tr)]
  }
  const zoomAt = (px: number, py: number, factor: number, instant: boolean) => {
    const k0 = mk.get()
    const k1 = clamp(k0 * factor, fitK.current * 0.6, fitK.current * 40)
    const r = k1 / k0
    go({ k: k1, x: px - (px - mx.get()) * r, y: py - (py - my.get()) * r }, instant)
  }

  useMotionValueEvent(mk, 'change', (k) => {
    world.current?.style.setProperty('--k', String(k))
    stage.current?.setAttribute('data-zoomed', String(k > fitK.current * 1.05))
    setZoomText((k / fitK.current).toFixed(1))
  })

  // Measure the stage, keep the camera on the current focus when it resizes.
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => {
      const box = el.getBoundingClientRect()
      if (box.width < 10 || box.height < 10) return
      size.current = { w: box.width, h: box.height }
      fitK.current = targetFor({ x: 0, y: 0, w: layout.w, h: layout.h }).k
      go(targetFor(rectFor(focusRef.current)), true)
    }
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout])

  // The wheel always zooms over the stage, so it needs a non-passive listener.
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setTouring(false)
      const box = el.getBoundingClientRect()
      zoomAt(e.clientX - box.left, e.clientY - box.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), true)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const nameOf = (f: Focus) => (f.team !== null && f.project !== null ? data.teams[f.team].projects[f.project].name : f.team !== null ? data.teams[f.team].name : data.name)
  const flyTo = (f: Focus, fromTour = false) => {
    if (!fromTour) setTouring(false)
    focusRef.current = f
    setFocus(f)
    setCursor(null)
    setStatus(`Showing ${nameOf(f)}`)
    go(targetFor(rectFor(f)))
  }
  const flyOut = () => {
    if (focus.project !== null) flyTo({ team: focus.team, project: null })
    else if (focus.team !== null) flyTo(COMPANY)
    else setCursor(null)
  }
  const flyIn = (ti: number, pj: number | null) => {
    if (pj === null) return flyTo({ team: ti, project: null })
    flyTo(focus.team === ti ? { team: ti, project: pj } : { team: ti, project: null })
  }
  const stepZoom = (factor: number) => { setTouring(false); zoomAt(size.current.w / 2, size.current.h / 2, factor, false) }

  // Guided tour: visit each team in turn, then fly back out.
  const startTour = () => {
    setTouring(true)
    tourStep.current = 1
    flyTo({ team: 0, project: null }, true)
  }
  useInterval(() => {
    const i = tourStep.current
    if (i >= data.teams.length) { setTouring(false); flyTo(COMPANY, true); return }
    tourStep.current = i + 1
    flyTo({ team: i, project: null }, true)
  }, touring ? (reduced ? 3600 : 3200) : null)

  // Pointer: drag to pan, two fingers to pinch, click to fly in.
  const isUi = (e: { target: EventTarget }) => !!(e.target as HTMLElement).closest('[data-ui]')
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isUi(e)) return
    stopFlights()
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    gesture.current.moved = 0
    gesture.current.captured = false
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current.pinch = Math.hypot(a.x - b.x, a.y - b.y)
    }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const box = e.currentTarget.getBoundingClientRect()
    const g = gesture.current
    if (pointers.current.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y
      g.moved += Math.abs(dx) + Math.abs(dy)
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (g.moved < 4) return
      if (!g.captured) { e.currentTarget.setPointerCapture(e.pointerId); g.captured = true; stage.current?.setAttribute('data-dragging', 'true'); setTouring(false) }
      mx.set(mx.get() + dx)
      my.set(my.get() + dy)
    } else {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (g.pinch > 0 && dist > 0) zoomAt((a.x + b.x) / 2 - box.left, (a.y + b.y) / 2 - box.top, dist / g.pinch, true)
      g.pinch = dist
      g.moved += 8
    }
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    gesture.current.pinch = 0
    stage.current?.removeAttribute('data-dragging')
  }

  // Keyboard: move a cursor between neighbours, fly in and out, zoom.
  const items = (): Array<{ key: string; rect?: Rect }> => {
    if (focus.team !== null && focus.project !== null) return data.teams[focus.team].projects[focus.project].tasks.map((_, j) => ({ key: `k${j}` }))
    if (focus.team !== null) return layout.teams[focus.team].projects.map((rect, j) => ({ key: `p${focus.team}.${j}`, rect }))
    return layout.teams.map((t, i) => ({ key: `t${i}`, rect: t.rect }))
  }
  const moveCursor = (dir: 'left' | 'right' | 'up' | 'down') => {
    const list = items()
    if (!list.length) return
    const at = list.findIndex((i) => i.key === cursor)
    if (at < 0) return setCursor(list[0].key)
    if (!list[at].rect) {
      const next = dir === 'left' || dir === 'up' ? at - 1 : at + 1
      return setCursor(list[clamp(next, 0, list.length - 1)].key)
    }
    const c = list[at].rect as Rect
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2
    let best = null as string | null
    let bestScore = Infinity
    list.forEach((o, i) => {
      if (i === at || !o.rect) return
      const dx = o.rect.x + o.rect.w / 2 - cx, dy = o.rect.y + o.rect.h / 2 - cy
      const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy
      const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx)
      if (along < 1) return
      const score = along + across * 2
      if (score < bestScore) { bestScore = score; best = o.key }
    })
    if (best) setCursor(best)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isUi(e)) return
    const k = e.key
    if (k === 'ArrowLeft') moveCursor('left')
    else if (k === 'ArrowRight') moveCursor('right')
    else if (k === 'ArrowUp') moveCursor('up')
    else if (k === 'ArrowDown') moveCursor('down')
    else if (k === 'Enter' || k === ' ') {
      const m = cursor?.match(/^([tp])(\d+)(?:\.(\d+))?$/)
      if (m && m[1] === 't') flyIn(Number(m[2]), null)
      else if (m) flyIn(Number(m[2]), Number(m[3]))
    } else if (k === 'Escape' || k === 'Backspace') { setTouring(false); flyOut() }
    else if (k === '+' || k === '=') stepZoom(1.4)
    else if (k === '-' || k === '_') stepZoom(1 / 1.4)
    else if (k === '0' || k === 'Home') flyTo(COMPANY)
    else return
    e.preventDefault()
  }

  // Rollups for the side panel.
  const roll = useMemo(() => {
    const team = focus.team !== null ? data.teams[focus.team] : null
    const project = team && focus.project !== null ? team.projects[focus.project] : null
    const projects = project ? [project] : team ? team.projects : data.teams.flatMap((t) => t.projects)
    const tasks = projects.flatMap((p) => p.tasks)
    const open = tasks.filter((t) => t.status !== 'done')
    const blocked = tasks.filter((t) => t.status === 'blocked').length
    return {
      level: project ? 'Project' : team ? 'Team' : 'Company',
      name: project?.name ?? team?.name ?? data.name,
      progress: project?.progress ?? team?.progress ?? data.progress,
      open: open.length,
      blocked,
      next: open.length ? dueLabel(Math.min(...open.map((t) => t.due))) : 'None',
      people: [...new Set(projects.flatMap((p) => p.people))],
      attention: projects.filter((p) => p.tasks.some((t) => t.status === 'blocked')).length,
      projects: projects.length,
      tasks: tasks.length,
    }
  }, [data, focus])

  const crumbs = [{ name: data.name, f: COMPANY }, ...(focus.team !== null ? [{ name: data.teams[focus.team].name, f: { team: focus.team, project: null } }] : []), ...(focus.team !== null && focus.project !== null ? [{ name: data.teams[focus.team].projects[focus.project].name, f: focus }] : [])]
  const summary = `${data.name}: ${data.teams.length} teams, ${projectCount(data)} projects and ${taskCount(data)} tasks. Arrow keys move between items, Enter flies in, Escape flies out, plus and minus zoom, 0 fits everything.`

  return (
    <section className={s.card} aria-labelledby="org-zoom-title">
      <header className={s.head}>
        <h3 id="org-zoom-title" className={s.title}>{title}</h3>
        <p className={s.desc}>{data.teams.length} teams, {projectCount(data)} projects and {taskCount(data)} tasks.</p>
      </header>
      <div className={s.main}>
        <div
          ref={stage}
          className={s.stage}
          role="application"
          aria-roledescription="zoomable map"
          aria-label={summary}
          tabIndex={0}
          data-zoomed="false"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={onKey}
        >
          <motion.div ref={world} className={s.world} style={{ x: mx, y: my, scale: mk, originX: 0, originY: 0 }}>
            {data.teams.map((team, ti) => {
              const r = layout.teams[ti].rect
              return (
                <div key={team.id} className={s.team} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
                  <button type="button" tabIndex={-1} className={s.teamHead} data-cursor={cursor === `t${ti}`} onClick={() => { if (gesture.current.moved < 4) flyIn(ti, null) }}>
                    <span className={s.headInner}><span>{team.name}</span><span>{team.progress}%</span></span>
                  </button>
                </div>
              )
            })}
            {data.teams.map((team, ti) => team.projects.map((p, pj) => {
              const r = layout.teams[ti].projects[pj]
              const focused = focus.team === ti && focus.project === pj
              return (
                <button key={p.id} type="button" tabIndex={-1} className={s.proj} data-cursor={cursor === `p${ti}.${pj}`} aria-label={`${p.name}, ${p.tasks.length} tasks, ${p.progress}% complete`} style={{ left: r.x, top: r.y, width: r.w, height: r.h }} onClick={() => { if (gesture.current.moved < 4) flyIn(ti, pj) }}>
                  <span className={s.mini} aria-hidden="true">
                    <span className={s.bar} style={{ width: `${40 + ((pj * 17 + ti * 11) % 50)}%` }} />
                    <span className={s.chips}>{p.tasks.map((t, j) => <i key={t.id} data-s={t.status} style={(j + pj + ti) % 4 === 1 ? { gridColumn: 'span 2' } : undefined} />)}</span>
                    <span className={s.faces}>{p.people.slice(0, 4).map((n) => <img key={n} src={v2Avatar(data.people[n])} alt="" />)}</span>
                  </span>
                  <span className={s.detail} aria-hidden="true">
                    <span className={s.detailTitle}><span>{p.name}</span><span>{p.progress}%</span></span>
                    <span className={s.rows}>
                      {p.tasks.map((t, j) => (
                        <span key={t.id} className={s.row} data-cursor={focused && cursor === `k${j}`} title={STATUS_LABEL[t.status]}>
                          <i className={s.dot} data-s={t.status} />
                          <span>{t.title}</span>
                          <span>{t.status === 'done' ? 'Done' : dueLabel(t.due)}</span>
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
              )
            }))}
          </motion.div>

          <nav className={s.crumbs} aria-label="Zoom level" data-ui>
            <ol>
              <AnimatePresence initial={false}>
                {crumbs.map((c, i) => {
                  const last = i === crumbs.length - 1
                  return (
                    <motion.li key={c.name} {...(reduced ? {} : fade)}>
                      {last ? <span className={s.pill} aria-current="location">{c.name}</span> : <button type="button" className={s.pill} onClick={() => flyTo(c.f)}>{c.name}</button>}
                      {!last && <ChevronRight size={14} aria-hidden="true" />}
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ol>
          </nav>
          <button type="button" className={`${s.pill} ${s.tour}`} data-ui aria-pressed={touring} onClick={() => (touring ? setTouring(false) : startTour())}>
            {touring ? <Square size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            {touring ? 'Stop tour' : 'Take the tour'}
          </button>
          <p className={s.hint}>Scroll to zoom · Drag to pan</p>
          <div className={s.zoom} data-ui role="group" aria-label="Zoom">
            <button type="button" aria-label="Zoom out" onClick={() => stepZoom(1 / 1.5)}><Minus size={16} aria-hidden="true" /></button>
            <span className={s.readout}>{zoomText}×</span>
            <button type="button" aria-label="Zoom in" onClick={() => stepZoom(1.5)}><Plus size={16} aria-hidden="true" /></button>
            <button type="button" aria-label="Fit everything" onClick={() => flyTo(COMPANY)}><Maximize2 size={16} aria-hidden="true" /></button>
          </div>
        </div>

        <aside className={s.side} aria-label={`${roll.level} summary`}>
          <div className={s.stats}>
            <div className={s.nameCell}>
              <p className={s.k}>{roll.level}</p>
              <p className={s.v}><Swap id={roll.name}>{roll.name}</Swap></p>
            </div>
            <div>
              <p className={s.k}>Open tasks</p>
              <p className={s.v}><InlineCounter value={roll.open} /></p>
            </div>
            <div>
              <p className={s.k}>Blocked</p>
              <p className={`${s.v} ${roll.blocked ? s.bad : ''}`}><InlineCounter value={roll.blocked} /></p>
            </div>
            <div>
              <p className={s.k}>Next due</p>
              <p className={s.v}><Swap id={roll.next}>{roll.next}</Swap></p>
            </div>
          </div>
          <div className={s.progress}>
            <p className={s.k}>Progress</p>
            <p className={s.big}><InlineCounter value={roll.progress} suffix="%" /></p>
            <div className={s.track} role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={roll.progress}>
              <motion.div className={s.fill} initial={false} animate={{ scaleX: roll.progress / 100 }} transition={reduced ? transitions.instant : transitions.spring} />
            </div>
          </div>
          <div className={s.people}>
            <p className={s.k}>People</p>
            <p className={s.v}><InlineCounter value={roll.people.length} /></p>
            <div className={s.stack} role="img" aria-label={`People: ${roll.people.map((n) => data.people[n]).join(', ')}`}>
              {roll.people.slice(0, 6).map((n) => <img key={n} src={v2Avatar(data.people[n])} alt="" />)}
              {roll.people.length > 6 && <span className={s.more}>+{roll.people.length - 6}</span>}
            </div>
          </div>
          <p className={s.foot}>{roll.level === 'Project' ? `${roll.tasks} tasks, ${roll.blocked} blocked` : `${roll.projects} projects, ${roll.attention} need attention`}</p>
        </aside>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
