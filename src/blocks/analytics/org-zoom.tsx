'use client'
import { animate } from 'motion/react'
import { Maximize2, Minus, Play, Plus, Square } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { clamp } from '../../utilities/cx'
import { InlineCounter, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Progress } from '../../components/feedback/progress/progress'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { Breadcrumb } from '../../components/navigation/breadcrumb/breadcrumb'
import { STUDIO, TEAM_HEAD, dueLabel, layoutCompany, projectCount, taskCount, type Rect, type ZoomCompany, type ZoomProject, type ZoomStatus } from './org-zoom-data'
import s from './org-zoom.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export type { ZoomCompany, ZoomTeam, ZoomProject, ZoomTask } from './org-zoom-data'

export interface OrgZoomProps {
  /** Organisation to draw: teams hold projects, projects hold tasks and people. The default is labelled sample data. */
  data?: ZoomCompany
  /** Heading above the map. */
  title?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

interface Focus { team: number | null; project: number | null }
interface Camera { x: number; y: number; k: number }
const COMPANY: Focus = { team: null, project: null }
const EDGE = 12
const MIN_ZOOM = 1
const STATUS: { key: ZoomStatus; label: string }[] = [
  { key: 'done', label: 'Done' },
  { key: 'review', label: 'In review' },
  { key: 'doing', label: 'In progress' },
  { key: 'todo', label: 'To do' },
  { key: 'blocked', label: 'Blocked' },
]
const STATUS_LABEL = Object.fromEntries(STATUS.map((x) => [x.key, x.label])) as Record<ZoomStatus, string>

/** How much a project tile says, decided by its size on screen rather than by the zoom number. */
function tierOf(w: number, h: number) {
  if (w >= 250 && h >= 180) return 'tasks'
  if (w >= 140 && h >= 92) return 'summary'
  // Phone maps give tiles about 28 to 40 pixels of height, which still holds a name. A tile without one says nothing.
  if (w >= 72 && h >= 24) return 'name'
  return 'mark'
}

function Tile({ project, data, box, inset, view }: { project: ZoomProject; data: ZoomCompany; box: Rect; inset: { x: number; y: number }; /** Width of the visible map, so content never runs past it. */ view: number }) {
  const tier = tierOf(box.w, box.h)
  const room = tier === 'tasks' ? Math.max(1, Math.floor((box.h - inset.y - 92) / 36)) : 0
  const width = Math.min(box.w, inset.x + view)
  const slim = tier === 'name' && box.h < 36
  const shown = project.tasks.length > room ? project.tasks.slice(0, Math.max(1, room - 1)) : project.tasks
  return (
    <span key={tier} className={s.content} data-tier={tier} style={{ width: tier === 'tasks' ? width : undefined, paddingInlineStart: inset.x ? inset.x + EDGE : undefined, paddingTop: inset.y || undefined }}>
      {tier !== 'mark' && (
        <span className={s.tileHead}>
          <span className={s.tileName}>{project.name}</span>
          {(tier === 'tasks' || tier === 'summary') && <span className={s.percent}>{project.progress}%</span>}
        </span>
      )}
      {tier === 'tasks' ? (
        <span className={s.tasks}>
          {shown.map((task) => (
            <span key={task.id} className={s.task}>
              <i className={s.dot} data-s={task.status} />
              <span className={s.taskTitle}>{task.title}</span>
              {Math.min(box.w, view) >= 420 && <span className={s.taskMeta}>{data.people[task.person]?.split(' ')[0]}</span>}
              <span className={s.taskMeta} data-s={task.status}>{task.status === 'blocked' ? 'Blocked' : task.status === 'done' ? 'Done' : dueLabel(task.due, data.since)}</span>
            </span>
          ))}
          {shown.length < project.tasks.length && <span className={s.more}>{project.tasks.length - shown.length} more</span>}
        </span>
      ) : (
        !slim && <span className={s.mosaic}>{project.tasks.map((t) => <i key={t.id} data-s={t.status} />)}</span>
      )}
      {!slim && <span className={s.track}><span style={{ transform: `scaleX(${project.progress / 100})` }} /></span>}
    </span>
  )
}

/** A zoomable map of an organisation. Tiles say more as they grow: progress, then names, then tasks and owners. A readout follows whatever fills the view. */
/** Rebuilds when records arrive or go away, so nothing seeded from the placeholder data survives. */
export function OrgZoom(props: OrgZoomProps) {
  return <CompanyMap key={props.data?.teams.length === 0 ? 'blank' : 'data'} {...props} />
}

function CompanyMap({ status = 'ready', onRetry, data: input = STUDIO, title = 'Company map' }: OrgZoomProps) {
  const blank = input.teams.length === 0
  const data = blank ? STUDIO : input
  const uid = useId()
  const reduced = useReducedMotion()
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 640, h: 440 })
  const [camera, setCamera] = useState<Camera>({ x: EDGE, y: EDGE, k: 1 })
  const live = useRef(camera)
  const [focus, setFocus] = useState<Focus>(COMPANY)
  const focusRef = useRef(focus)
  const [cursor, setCursor] = useState<string | null>(null)
  const [touring, setTouring] = useState(false)
  const [announce, setAnnounce] = useState('')
  const flight = useRef<{ stop: () => void } | null>(null)
  const tourStep = useRef(0)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef({ moved: 0, pinch: 0 })

  const compactStage = size.w < 540
  const layout = useMemo(() => layoutCompany(data, size.w - EDGE * 2, size.h - EDGE * 2), [data, size])
  const home: Camera = { x: EDGE, y: EDGE, k: 1 }
  const maxZoom = Math.max(12, ...layout.map((t) => size.w / Math.max(1, t.projects[0]?.w ?? size.w)))

  const place = (next: Camera) => { live.current = next; setCamera(next) }
  const stop = () => { flight.current?.stop(); flight.current = null }

  /** Zooms along a straight path to the target, with the zoom level eased geometrically so the speed feels even. */
  const fly = (to: Camera, instant = false) => {
    stop()
    const from = live.current
    if (instant || reduced) return place(to)
    const centre = (c: Camera) => ({ x: (size.w / 2 - c.x) / c.k, y: (size.h / 2 - c.y) / c.k })
    const a = centre(from)
    const b = centre(to)
    flight.current = animate(0, 1, {
      ...transitions.chart,
      onUpdate: (t) => {
        const k = from.k * (to.k / from.k) ** t
        const w = Math.abs(to.k - from.k) < 0.001 ? t : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k)
        place({ k, x: size.w / 2 - (a.x + (b.x - a.x) * w) * k, y: size.h / 2 - (a.y + (b.y - a.y) * w) * k })
      },
      onComplete: () => place(to),
    })
  }

  const rectOf = (f: Focus): Rect | null => (f.team === null ? null : f.project === null ? layout[f.team]?.rect : layout[f.team]?.projects[f.project])
  const cameraFor = (f: Focus): Camera => {
    const r = rectOf(f)
    if (!r) return home
    const k = clamp(Math.min((size.w - EDGE * 2) / r.w, (size.h - EDGE * 2) / r.h), MIN_ZOOM, maxZoom)
    return { k, x: size.w / 2 - (r.x + r.w / 2) * k, y: size.h / 2 - (r.y + r.h / 2) * k }
  }
  /** Whatever fills most of the view, for when the camera was moved by hand. */
  const focusAt = (c: Camera): Focus => {
    if (c.k <= 1.15) return COMPANY
    const px = (size.w / 2 - c.x) / c.k
    const py = (size.h / 2 - c.y) / c.k
    const inside = (r: Rect) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
    const fills = (r: Rect) => r.w * c.k > size.w * 0.6 || r.h * c.k > size.h * 0.6
    const team = layout.findIndex((t) => inside(t.rect))
    if (team < 0) return COMPANY
    const project = layout[team].projects.findIndex((r) => inside(r) && fills(r))
    if (project >= 0) return { team, project }
    return fills(layout[team].rect) ? { team, project: null } : COMPANY
  }
  const settle = (f: Focus) => {
    const prior = focusRef.current
    if (prior.team === f.team && prior.project === f.project) return
    focusRef.current = f
    setFocus(f)
    setCursor(null)
  }
  const nameOf = (f: Focus) => (f.team === null ? data.name : f.project === null ? data.teams[f.team].name : data.teams[f.team].projects[f.project].name)
  const flyTo = (f: Focus, fromTour = false) => {
    if (!fromTour) setTouring(false)
    settle(f)
    setAnnounce(`Now viewing ${nameOf(f)}`)
    fly(cameraFor(f))
  }
  const flyOut = () => {
    if (focus.project !== null) flyTo({ team: focus.team, project: null })
    else flyTo(COMPANY)
  }
  /** Keeps at least a third of the view covered by the map. */
  const bounded = (c: Camera): Camera => {
    const keep = (v: number, view: number) => clamp(v, view * 0.67 - view * c.k, view * 0.33)
    return { k: c.k, x: keep(c.x, size.w), y: keep(c.y, size.h) }
  }
  const zoomAt = (px: number, py: number, factor: number, instant: boolean) => {
    const c = live.current
    const k = clamp(c.k * factor, MIN_ZOOM, maxZoom)
    const next = k === MIN_ZOOM ? home : bounded({ k, x: px - (px - c.x) * (k / c.k), y: py - (py - c.y) * (k / c.k) })
    setTouring(false)
    settle(focusAt(next))
    fly(next, instant)
  }

  useLayoutEffect(() => {
    const node = stage.current
    if (!node) return
    const measure = () => {
      const w = node.clientWidth
      const h = node.clientHeight
      if (w > 40 && h > 40) setSize((prior) => (prior.w === w && prior.h === h ? prior : { w, h }))
    }
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(node)
    return () => ro?.disconnect()
  }, [])

  // A new size means a new layout: stay on the same subject.
  useLayoutEffect(() => {
    stop()
    place(cameraFor(focusRef.current))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout])
  useEffect(() => () => flight.current?.stop(), [])

  // Zoom on wheel and pinch, but let the page scroll once the whole map is already in view.
  useEffect(() => {
    const node = stage.current
    if (!node) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && e.deltaY > 0 && live.current.k <= MIN_ZOOM) return
      e.preventDefault()
      const box = node.getBoundingClientRect()
      zoomAt(e.clientX - box.left, e.clientY - box.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), true)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  })

  useInterval(() => {
    const i = tourStep.current
    if (i >= data.teams.length) { setTouring(false); flyTo(COMPANY, true); return }
    tourStep.current = i + 1
    flyTo({ team: i, project: null }, true)
  }, touring ? 2800 : null)
  const toggleTour = () => {
    if (touring) return setTouring(false)
    setTouring(true)
    tourStep.current = 1
    flyTo({ team: 0, project: null }, true)
  }

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.pointerType === 'mouse' && e.button !== 0)) return
    stop()
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    gesture.current = { moved: 0, pinch: 0 }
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
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) {
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      g.moved += Math.abs(dx) + Math.abs(dy)
      if (g.moved < 6 || live.current.k <= MIN_ZOOM) return
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) { e.currentTarget.setPointerCapture(e.pointerId); setTouring(false) }
      const next = bounded({ k: live.current.k, x: live.current.x + dx, y: live.current.y + dy })
      place(next)
      settle(focusAt(next))
    } else {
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
  }
  const press = (team: number, project: number | null) => {
    if (gesture.current.moved >= 6) return
    if (project === null || focus.team !== team) flyTo({ team, project: null })
    else flyTo({ team, project })
  }

  // Keyboard: a cursor walks the items of the current level.
  const items = (): { key: string; rect: Rect; to: Focus }[] => {
    if (focus.project !== null) return []
    if (focus.team !== null) return layout[focus.team].projects.map((rect, j) => ({ key: `p${focus.team}.${j}`, rect, to: { team: focus.team, project: j } }))
    return layout.map((t, i) => ({ key: `t${i}`, rect: t.rect, to: { team: i, project: null } }))
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key
    const list = items()
    const at = list.findIndex((i) => i.key === cursor)
    if (k.startsWith('Arrow')) {
      if (!list.length) return
      e.preventDefault()
      if (at < 0) return setCursor(list[0].key)
      const c = list[at].rect
      const scored = list.map((o) => {
        const dx = o.rect.x + o.rect.w / 2 - (c.x + c.w / 2)
        const dy = o.rect.y + o.rect.h / 2 - (c.y + c.h / 2)
        const along = k === 'ArrowRight' ? dx : k === 'ArrowLeft' ? -dx : k === 'ArrowDown' ? dy : -dy
        const across = k === 'ArrowRight' || k === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx)
        return { key: o.key, score: along > 1 ? along + across * 2 : Infinity }
      }).sort((a, b) => a.score - b.score)[0]
      if (scored.score !== Infinity) setCursor(scored.key)
      return
    }
    if (k === 'Enter' || k === ' ') { if (at >= 0) flyTo(list[at].to) }
    else if (k === 'Escape' || k === 'Backspace') { if (focus.team === null) return setCursor(null); flyOut() }
    else if (k === '+' || k === '=') zoomAt(size.w / 2, size.h / 2, 1.5, false)
    else if (k === '-' || k === '_') zoomAt(size.w / 2, size.h / 2, 1 / 1.5, false)
    else if (k === '0' || k === 'Home') flyTo(COMPANY)
    else return
    e.preventDefault()
  }

  const roll = useMemo(() => {
    const team = focus.team !== null ? data.teams[focus.team] : null
    const project = team && focus.project !== null ? team.projects[focus.project] : null
    const projects = project ? [project] : team ? team.projects : data.teams.flatMap((t) => t.projects)
    const tasks = projects.flatMap((p) => p.tasks)
    const open = tasks.filter((t) => t.status !== 'done')
    return {
      level: project ? 'Project' : team ? 'Team' : 'Company',
      name: project?.name ?? team?.name ?? data.name,
      progress: project?.progress ?? team?.progress ?? data.progress,
      counts: STATUS.map((x) => ({ ...x, count: tasks.filter((t) => t.status === x.key).length })),
      next: open.length ? dueLabel(Math.min(...open.map((t) => t.due)), data.since) : 'Nothing open',
      people: [...new Set(projects.flatMap((p) => p.people))].map((i) => ({ name: data.people[i] })),
      projects: projects.length,
      tasks: tasks.length,
      attention: projects.filter((p) => p.tasks.some((t) => t.status === 'blocked')).length,
    }
  }, [data, focus])

  const crumbs = [{ label: data.name, f: COMPANY }, ...(focus.team !== null ? [{ label: data.teams[focus.team].name, f: { team: focus.team, project: null } }] : []), ...(focus.team !== null && focus.project !== null ? [{ label: data.teams[focus.team].projects[focus.project].name, f: focus }] : [])]
  const screen = (r: Rect): Rect => ({ x: r.x * camera.k + camera.x, y: r.y * camera.k + camera.y, w: r.w * camera.k, h: r.h * camera.k })
  /** The project being read grows to show all its tasks, even where its slot on the map is short and wide. */
  const reading = (r: Rect, project: ZoomProject): Rect => {
    const amount = clamp((r.w / (size.w - EDGE * 2) - 0.5) * 2.5, 0, 1)
    const need = Math.min(size.h - EDGE * 2, 112 + project.tasks.length * 36)
    if (!amount || r.h >= need) return r
    const h = r.h + (need - r.h) * amount
    return { x: r.x, y: r.y - (h - r.h) / 2, w: r.w, h }
  }
  const visible = (r: Rect) => r.x < size.w && r.y < size.h && r.x + r.w > 0 && r.y + r.h > 0
  const summary = `${data.name} map: ${data.teams.length} teams, ${projectCount(data)} projects and ${taskCount(data)} tasks. Arrow keys move between items, Enter zooms in, Escape goes up a level, plus and minus zoom, 0 shows everything.`

  return (
    <section className={s.root} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
        <p className={s.sub}>{blank ? 'No teams yet. Sample data.' : <>{data.teams.length} teams, {projectCount(data)} projects, {taskCount(data)} tasks. Sample data.</>}</p>
      </header>

      <BlockState status={status} onRetry={onRetry} blank={blank} subject="the company map" emptyTitle="No teams yet" emptyDescription="Tiles appear once a team has a project.">
      <div className={s.body}>
        <div className={s.map}>
          <div className={s.bar}>
            <div className={s.crumbs}>
              <Breadcrumb ariaLabel="Zoom level" items={crumbs.map((c) => ({ label: c.label, onClick: () => flyTo(c.f) }))} />
            </div>
          </div>

          <div
            ref={stage}
            className={s.stage}
            role="application"
            aria-roledescription="zoomable map"
            aria-label={summary}
            tabIndex={0}
            data-zoomed={camera.k > 1.01 || undefined}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={onKey}
          >
            {data.teams.map((team, ti) => {
              if (!layout[ti]) return null
              const box = screen(layout[ti].rect)
              if (!visible(box)) return null
              const head = TEAM_HEAD * camera.k
              const stick = clamp(-box.x, 0, Math.max(0, box.w - 200))
              return (
                <div key={team.id} className={s.team} data-cursor={cursor === `t${ti}` || undefined} style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }}>
                  {/* reuse-ok: team header on the zoomable canvas, placed and sized by the camera. */}
                  <button type="button" tabIndex={-1} className={s.teamHead} style={{ height: Math.min(head, TEAM_HEAD * 1.5), paddingInlineStart: stick || undefined }} onClick={() => press(ti, null)}>
                    <span className={s.teamName}>{team.name}</span>
                    {box.w > 120 ? <span className={s.teamPercent}>{team.progress}%<span className={s.srOnly}> done</span></span> : <span className={s.srOnly}>{team.progress}% done</span>}
                  </button>
                </div>
              )
            })}
            {data.teams.map((team, ti) => team.projects.map((project, pj) => {
              if (!layout[ti]?.projects[pj]) return null
              const open = focus.team === ti && focus.project === pj
              const box = open ? reading(screen(layout[ti].projects[pj]), project) : screen(layout[ti].projects[pj])
              if (!visible(box)) return null
              const tier = tierOf(box.w, box.h)
              const inset = tier === 'tasks' ? { x: clamp(-box.x + EDGE, 0, Math.max(0, box.w - size.w + EDGE * 2)), y: clamp(-box.y + EDGE, 0, Math.max(0, box.h - size.h + EDGE * 2)) } : { x: 0, y: 0 }
              return (
                // reuse-ok: project tile on the zoomable canvas; the whole tile is one hit area.
                <button
                  key={project.id}
                  type="button"
                  tabIndex={-1}
                  className={s.tile}
                  data-tier={tier}
                  data-open={open || undefined}
                  data-cursor={cursor === `p${ti}.${pj}` || undefined}
                  style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }}
                  onClick={() => press(ti, pj)}
                >
                  <span className={s.srOnly}>{`${project.name}, ${project.progress}% done, ${project.tasks.length} tasks${tier === 'tasks' ? `: ${project.tasks.map((t) => `${t.title} ${STATUS_LABEL[t.status]}`).join(', ')}` : ''}`}</span>
                  <span aria-hidden="true"><Tile project={project} data={data} box={box} inset={inset} view={size.w - EDGE * 2} /></span>
                </button>
              )
            }))}

          </div>

          <div className={s.controls}>
            <Button type="button" variant="ghost" size="sm" aria-pressed={touring} onClick={toggleTour}>
              {touring ? <Square size={iconSize.sm} aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
              {touring ? 'Stop tour' : 'Tour'}
            </Button>
            <div className={s.zoom}>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Zoom out" disabled={camera.k <= MIN_ZOOM} onClick={() => zoomAt(size.w / 2, size.h / 2, 1 / 1.6, false)}><Minus size={iconSize.sm} aria-hidden="true" /></Button>
              <span className={s.level} aria-label="Zoom level">{camera.k < 10 ? camera.k.toFixed(1) : Math.round(camera.k)}×</span>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Zoom in" disabled={camera.k >= maxZoom} onClick={() => zoomAt(size.w / 2, size.h / 2, 1.6, false)}><Plus size={iconSize.sm} aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Show everything" disabled={camera.k <= MIN_ZOOM} onClick={() => flyTo(COMPANY)}><Maximize2 size={iconSize.sm} aria-hidden="true" /></Button>
            </div>
          </div>
        </div>

        <aside className={s.readout} aria-label={`${roll.level} summary`} data-compact={compactStage || undefined}>
          <div>
            <p className={s.quiet}>{roll.level}</p>
            <h4 className={s.name}><Swap id={roll.name}>{roll.name}</Swap></h4>
          </div>
          <div className={s.done}>
            <span className={s.big}><InlineCounter value={roll.progress} suffix="%" /> <span className={s.quiet}>done</span></span>
            <Progress size="sm" value={roll.progress} aria-label={`${roll.name} progress`} />
          </div>
          <dl className={s.counts}>
            {roll.counts.map((c) => (
              <div key={c.key}>
                <dt><i className={s.dot} data-s={c.key} aria-hidden="true" />{c.label}</dt>
                <dd data-bad={(c.key === 'blocked' && c.count > 0) || undefined}><InlineCounter value={c.count} /></dd>
              </div>
            ))}
            <div>
              <dt>Next due</dt>
              <dd><Swap id={roll.next}>{roll.next}</Swap></dd>
            </div>
          </dl>
          <div className={s.people}>
            <AvatarGroup key={roll.name} members={roll.people} max={5} size="sm" label={`People on ${roll.name}`} />
            <p className={s.quiet}>{roll.level === 'Project' ? `${roll.tasks} tasks` : `${roll.projects} projects, ${roll.attention} with a blocker`}</p>
          </div>
        </aside>
      </div>
      </BlockState>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
