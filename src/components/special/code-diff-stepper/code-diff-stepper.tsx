'use client'
import { animate } from 'motion/react'
import { ChevronLeft, ChevronRight, ScrollText, Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { iconSize, duration, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp } from '../../../utilities/cx'
import { caretAt, clamp01, frameAt, lineDiff, linesAt, movingModel, snapshot, staticModel, toPTok, tokenize, type Model } from './code-diff-engine'
import s from './code-diff-stepper.module.css'

export interface CodeStep {
  /** The code as it reads at this revision. Tabs are shown as two spaces. */
  code: string
  /** Name of the revision, listed in the index beside the code. */
  title: string
  /** Optional sentence explaining what changed, shown above the code. */
  description?: string
  /** File name for this revision when it differs from the default. */
  filename?: string
}

export interface CodeDiffStepperProps {
  /** The revisions of the snippet, oldest first. */
  steps?: CodeStep[]
  /** Language hint for the light syntax colouring. */
  language?: string
  /** File name in the header band when a revision does not set one. */
  filename?: string
  /** Index of the revision on show, for controlled use. */
  value?: number
  /** Revision shown first when uncontrolled. */
  defaultValue?: number
  /** Called when a move toward another revision begins, or when a drag commits to one. */
  onValueChange?: (index: number) => void
  /** Plays through the revisions and loops. Stops as soon as someone steps, drags or pauses. */
  autoPlay?: boolean
  /** Whether autoplay starts on its own. Leave false in demos so the first render rests until the play control is pressed. Defaults to autoPlay for existing usage. */
  defaultPlaying?: boolean
  /** Seconds a revision stays before autoplay moves on. */
  interval?: number
  /** Scales how fast each move runs. */
  speed?: number
  /** Holds autoplay in place. Manual steps still animate. */
  paused?: boolean
  /** Colour of the caret, the changed line bands and the active index entry. */
  accent?: string
  /** Accessible name of the region. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

const LH = 1.7
const MOVE_SECONDS = duration.deliberate * 2 + duration.fast

const sample: CodeStep[] = [
  { title: 'Fade the house lights', description: 'The first cue only knows how to drop the house to black.', code: 'function fadeHouse() {\n  return lights.set("house", 0)\n}' },
  { title: 'Read the fade time from the cue', description: 'The stage manager now sets how long the fade takes.', code: 'function fadeHouse(cue) {\n  return lights.set("house", 0, cue.seconds)\n}' },
  { title: 'Warm the stage as the house goes dark', description: 'One extra line brings the stage up before the fade starts.', code: 'function fadeHouse(cue) {\n  lights.set("stage", 60)\n  return lights.set("house", 0, cue.seconds)\n}' },
  { title: 'Tell the prompt desk it is done', description: 'The cue now reports back so the desk can call the next one.', code: 'function fadeHouse(cue) {\n  lights.set("stage", 60)\n  lights.set("house", 0, cue.seconds)\n  return report("Cue " + cue.id + " done")\n}' },
]

const kindClass: Record<string, string> = { kw: s.kw, fn: s.fn, tag: s.tag, attr: s.attr, str: s.str, num: s.num2, com: s.com, plain: s.plain, punct: '' }

/** Walk through revisions of a snippet from an index in the margin. Words that stay glide to their new place, removed words lift away and new words are typed in. */
export function CodeDiffStepper({
  steps = sample,
  filename = 'house-fade.js',
  value,
  defaultValue = 1,
  onValueChange,
  autoPlay = true,
  defaultPlaying = autoPlay,
  interval = 3.2,
  speed = 1,
  paused = false,
  accent,
  label = 'Lighting cue revisions',
  className,
  style,
}: CodeDiffStepperProps) {
  const reduced = useReducedMotion()
  const count = steps.length
  const [inner, setInner] = useState(clamp(defaultValue, 0, count - 1))
  const index = clamp(value ?? inner, 0, count - 1)
  const parsed = useMemo(() => steps.map((st) => tokenize(st.code)), [steps])
  const meta = useMemo(() => parsed.map((t, i) => ({ ...lineDiff(i > 0 ? parsed[i - 1].lines : null, t.lines), lines: t.lines.length })), [parsed])
  const cols = useMemo(() => Math.max(...parsed.map((t) => t.cols)), [parsed])
  const [model, setModel] = useState<Model>(() => staticModel(parsed[clamp(value ?? defaultValue, 0, count - 1)], clamp(value ?? defaultValue, 0, count - 1)))
  const [playing, setPlaying] = useState(autoPlay && defaultPlaying && !reduced)
  const [hold, setHold] = useState(false)
  const [visible, setVisible] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [announce, setAnnounce] = useState('')

  const rootRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)
  const codeRef = useRef<HTMLDivElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  const toks = useRef(new Map<string, HTMLSpanElement>())
  const nums = useRef<Array<HTMLSpanElement | null>>([])
  const bands = useRef(new Map<number, HTMLSpanElement>())
  const written = useRef(new WeakMap<HTMLElement, string>())
  const modelRef = useRef(model)
  const sim = useRef({ p: 1, goal: null as number | null, drag: false, raf: 0, last: 0, target: clamp(value ?? defaultValue, 0, count - 1) })
  const live = useRef({ parsed, speed, reduced })
  const elapsed = useRef(0)

  const bandLines = meta[model.to]?.added ?? []

  const write = (el: HTMLElement | null, key: string, css: Partial<CSSStyleDeclaration>) => {
    if (!el) return
    const sig = key
    if (written.current.get(el) === sig) return
    written.current.set(el, sig)
    Object.assign(el.style, css)
  }

  const paint = useCallback(() => {
    const mdl = modelRef.current
    const p = sim.current.p
    for (const t of mdl.tokens) {
      const el = toks.current.get(t.id)
      if (!el) continue
      const f = frameAt(t, mdl, p)
      const transform = `translate(${f.x.toFixed(2)}ch, ${(f.y * LH).toFixed(3)}em)`
      const opacity = f.o.toFixed(2)
      const clipPath = f.shown >= 1 ? 'none' : `inset(0 ${((1 - f.shown) * 100).toFixed(1)}% 0 0)`
      write(el, `${transform}|${opacity}|${clipPath}`, { transform, opacity, clipPath })
    }
    const lines = mdl.moving ? linesAt(mdl, p) : mdl.lines1
    const height = `calc(var(--lh) * ${lines.toFixed(2)} * 1em)`
    write(rowsRef.current, height, { height })
    const e = mdl.moving ? clamp01((p - 0.15) / 0.6) : 1
    const lo = Math.min(mdl.lines0, mdl.lines1)
    nums.current.forEach((el, i) => {
      if (!el) return
      const o = i < lo ? 1 : mdl.lines1 > mdl.lines0 ? e : 1 - e
      write(el, `${i}:${o.toFixed(2)}`, { opacity: o.toFixed(2) })
    })
    const bandO = mdl.moving ? clamp01((p - 0.55) / 0.4) : 1
    bands.current.forEach((el) => write(el, `b${bandO.toFixed(2)}`, { opacity: bandO.toFixed(2) }))
    const caret = mdl.moving ? caretAt(mdl, p) : null
    const c = caretRef.current
    if (c) {
      if (caret) write(c, `${caret.x}|${caret.y}|${caret.o}`, { transform: `translate(${caret.x}ch, ${(caret.y * LH).toFixed(3)}em)`, opacity: String(caret.o) })
      else write(c, 'off', { opacity: '0' })
    }
  }, [])

  const commit = useCallback(
    (to: number) => {
      const sm = staticModel(live.current.parsed[to], to)
      modelRef.current = sm
      sim.current.p = 1
      sim.current.goal = null
      setModel(sm)
    },
    [],
  )

  const frame = useCallback(
    (now: number) => {
      const m = sim.current
      const dt = Math.min(0.05, Math.max(0.001, (now - m.last) / 1000))
      m.last = now
      if (document.hidden) {
        m.raf = 0
        return
      }
      if (m.drag || m.goal === null) {
        m.raf = 0
        return
      }
      const rate = (live.current.speed || 1) / MOVE_SECONDS
      m.p += Math.sign(m.goal - m.p) * dt * rate
      const done = m.goal === 1 ? m.p >= 1 : m.p <= 0
      if (done) {
        const mod = modelRef.current
        commit(m.goal === 1 ? mod.to : mod.from)
        m.raf = 0
        return
      }
      paint()
      m.raf = requestAnimationFrame(frame)
    },
    [commit, paint],
  )

  const wake = useCallback(() => {
    const m = sim.current
    if (m.raf || m.goal === null || m.drag) return
    m.last = performance.now()
    m.raf = requestAnimationFrame(frame)
  }, [frame])

  const startMove = useCallback(
    (to: number, run: boolean) => {
      const m = sim.current
      const cur = modelRef.current
      const prevTokens = cur.moving ? snapshot(cur, m.p) : toPTok(live.current.parsed[cur.to])
      const prevLines = cur.moving ? Math.round(linesAt(cur, m.p)) : cur.lines1
      const from = cur.moving ? (m.p > 0.5 ? cur.to : cur.from) : cur.to
      const next = movingModel(prevTokens, prevLines, live.current.parsed[to], from, to)
      modelRef.current = next
      m.p = 0
      m.goal = run ? 1 : null
      setModel(next)
    },
    [],
  )

  const move = useCallback(
    (to: number) => {
      const m = sim.current
      const cur = modelRef.current
      m.target = to
      if (live.current.reduced) {
        m.goal = null
        commit(to)
        return
      }
      if (cur.moving) {
        if (to === cur.to) {
          m.goal = 1
          wake()
          return
        }
        if (to === cur.from) {
          m.goal = 0
          wake()
          return
        }
      } else if (to === cur.to) return
      startMove(to, true)
    },
    [commit, startMove, wake],
  )

  useEffect(() => {
    live.current = { parsed, speed, reduced }
  })

  useLayoutEffect(() => {
    paint()
    wake()
  }, [model, paint, wake])

  useEffect(() => {
    if (index !== sim.current.target) move(index)
  }, [index, move])

  useEffect(() => {
    const node = rootRef.current
    const m = sim.current
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => setVisible(entries[entries.length - 1]?.isIntersecting ?? true))
    if (node) io?.observe(node)
    const onVisibility = () => {
      if (!document.hidden) wake()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      cancelAnimationFrame(m.raf)
      m.raf = 0
    }
  }, [wake])

  const request = useCallback(
    (to: number, user: boolean) => {
      const next = clamp(to, 0, count - 1)
      if (user) {
        setPlaying(false)
        const d = meta[next]
        setAnnounce(`${steps[next].title}. ${d.added.length} lines added, ${d.removed} lines removed`)
      }
      if (next === index) return
      if (value === undefined) setInner(next)
      onValueChange?.(next)
    },
    [count, index, meta, onValueChange, steps, value],
  )

  const nudge = (dir: number) => {
    if (reduced || !codeRef.current) return
    animate(codeRef.current, { x: [0, -8 * dir, 0] }, spring.snappy)
  }

  const step = (delta: number, user = true) => {
    const next = index + delta
    if (next < 0 || next >= count) {
      nudge(delta)
      return
    }
    request(next, user)
  }

  // Autoplay: the rule under the active index entry fills while a revision rests; the timer holds while the pointer is over the block.
  const running = playing && !paused && !hold && !reduced && visible && !model.moving && !dragging && count > 1
  useEffect(() => {
    elapsed.current = 0
  }, [index])
  useEffect(() => {
    if (!running) return
    const start = performance.now()
    const id = window.setTimeout(() => request(index + 1 >= count ? 0 : index + 1, false), Math.max(0, interval * 1000 - elapsed.current))
    return () => {
      window.clearTimeout(id)
      elapsed.current += performance.now() - start
    }
  }, [running, index, interval, count, request])

  const press = useRef<{ x: number; y: number; active: boolean; dir: number; samples: Array<{ t: number; x: number }> } | null>(null)

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    press.current = { x: e.clientX, y: e.clientY, active: false, dir: 0, samples: [{ t: performance.now(), x: e.clientX }] }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pr = press.current
    if (!pr) return
    const dx = e.clientX - pr.x
    const dy = e.clientY - pr.y
    if (!pr.active) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
      pr.active = true
      sim.current.drag = true
      setDragging(true)
      setPlaying(false)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    const now = performance.now()
    pr.samples.push({ t: now, x: e.clientX })
    while (pr.samples.length > 2 && now - pr.samples[0].t > 90) pr.samples.shift()
    const dir = dx < 0 ? 1 : -1
    const target = index + dir
    if (target < 0 || target >= count) {
      if (codeRef.current) codeRef.current.style.transform = `translateX(${(dx * 0.18).toFixed(1)}px)`
      return
    }
    if (codeRef.current) codeRef.current.style.transform = ''
    const cur = modelRef.current
    let started = false
    if (pr.dir !== dir || !cur.moving || cur.to !== target) {
      pr.dir = dir
      sim.current.target = index
      startMove(target, false)
      started = true
    }
    const width = areaRef.current?.offsetWidth || 1
    sim.current.p = clamp01(Math.abs(dx) / (width * 0.5))
    if (!started) paint()
  }

  const endPress = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pr = press.current
    press.current = null
    if (!pr?.active) return
    const m = sim.current
    m.drag = false
    setDragging(false)
    const el = codeRef.current
    if (el && el.style.transform) {
      const from = parseFloat(el.style.transform.replace(/[^\d.-]/g, '')) || 0
      el.style.transform = ''
      if (!reduced) animate(el, { x: [from, 0] }, spring.snappy)
    }
    const dx = e.clientX - pr.x
    const first = pr.samples[0]
    const last = pr.samples[pr.samples.length - 1]
    const flick = Math.abs((last.x - first.x) / Math.max(16, last.t - first.t)) > 0.5
    const dir = dx < 0 ? 1 : -1
    const target = index + dir
    const cur = modelRef.current
    if (cur.moving && cur.to === target && (m.p > 0.33 || (flick && Math.sign(last.x - first.x) === -dir))) {
      if (reduced) {
        request(target, true)
        return
      }
      m.goal = 1
      request(target, true)
      wake()
    } else if (cur.moving) {
      m.goal = 0
      wake()
    }
  }

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      step(1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      step(-1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      request(0, true)
    } else if (e.key === 'End') {
      e.preventDefault()
      request(count - 1, true)
    }
  }

  const initialP = model.moving ? 0 : 1
  const shownMeta = meta[index]
  const active = steps[index]
  const rows = Math.max(model.lines0, model.lines1)
  const initialLines = model.moving ? model.lines0 : model.lines1
  const rootStyle = { ...(accent ? { '--accent': accent } : null), '--rest': `${interval}s`, ...style } as CSSProperties

  return (
    <div ref={rootRef} data-house className={[s.root, className].filter(Boolean).join(' ')} style={rootStyle} role="region" aria-label={label} onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)} onPointerLeave={() => setHold(false)}>
      <div className={s.frame}>
        <div className={s.header}>
          <span className={s.file}>
            <ScrollText size={iconSize.md} aria-hidden="true" />
            <span className={s.fileName}>{active.filename ?? filename}</span>
          </span>
          <span className={s.counts} aria-label={`${shownMeta.added.length} lines added, ${shownMeta.removed} lines removed`}>
            <span className={s.added}>+{shownMeta.added.length}</span>
            <span className={s.removed}>&minus;{shownMeta.removed}</span>
          </span>
          <div className={s.controls}>
            {autoPlay && (
              <button type="button" className={s.icon} aria-label={playing ? 'Pause autoplay' : 'Play autoplay'} onClick={() => setPlaying((v) => !v)}>
                {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
              </button>
            )}
            <button type="button" className={s.icon} aria-label="Earlier revision" disabled={index === 0} onClick={() => step(-1)}>
              <ChevronLeft size={iconSize.md} aria-hidden="true" />
            </button>
            <button type="button" className={s.icon} aria-label="Later revision" disabled={index === count - 1} onClick={() => step(1)}>
              <ChevronRight size={iconSize.md} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className={s.body}>
          <ol className={s.index}>
            {steps.map((st, i) => (
              <li key={`${st.title}-${i}`}>
                <button type="button" className={s.entry} aria-current={i === index ? 'step' : undefined} onClick={() => request(i, true)}>
                  <span className={s.entryNum} aria-hidden="true">{i + 1}</span>
                  <span className={s.entryTitle}>{st.title}</span>
                  {i === index && <span key={index} className={s.fill} aria-hidden="true" data-run={running || (playing && !reduced && !paused && count > 1)} data-hold={!running} />}
                </button>
              </li>
            ))}
          </ol>
          <div className={s.stage}>
            <div className={s.note}>
              <p className={s.title}>{active.title}</p>
              {active.description && <p className={s.description}>{active.description}</p>}
            </div>
            <div
              ref={areaRef}
              className={s.area}
              data-drag={dragging}
              style={{ '--cols': cols, '--lh': LH } as CSSProperties}
              role="group"
              tabIndex={0}
              aria-label={`Revision ${index + 1} of ${count}: ${active.title}`}
              onKeyDown={onKeyDown}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endPress}
              onPointerCancel={endPress}
            >
              <div ref={rowsRef} className={s.rows} aria-hidden="true" style={{ height: `calc(var(--lh) * ${initialLines.toFixed(2)} * 1em)` }}>
                {bandLines.map((line) => (
                  <span key={`band-${model.to}-${line}`} ref={(el) => { if (el) bands.current.set(line, el); else bands.current.delete(line) }} className={s.band} style={{ transform: `translateY(${(line * LH).toFixed(3)}em)`, opacity: model.moving ? 0 : 1 }} />
                ))}
                {Array.from({ length: rows }, (_, i) => (
                  <span key={`n${i}`} ref={(el) => { nums.current[i] = el }} className={s.num} style={{ transform: `translateY(${(i * LH).toFixed(3)}em)` }}>{i + 1}</span>
                ))}
                <div ref={codeRef} className={s.code}>
                  {model.tokens.map((t) => {
                    const f = frameAt(t, model, initialP)
                    return (
                      <span
                        key={t.id}
                        ref={(el) => { if (el) toks.current.set(t.id, el); else toks.current.delete(t.id) }}
                        className={`${s.tok} ${kindClass[t.kind]}`}
                        style={{ transform: `translate(${f.x.toFixed(2)}ch, ${(f.y * LH).toFixed(3)}em)`, opacity: f.o, clipPath: f.shown >= 1 ? undefined : `inset(0 ${((1 - f.shown) * 100).toFixed(1)}% 0 0)` }}
                      >
                        {t.text}
                      </span>
                    )
                  })}
                  <span ref={caretRef} className={s.caret} />
                </div>
              </div>
              <pre className={s.sr}>{active.code}</pre>
            </div>
          </div>
        </div>
      </div>
      <span className={s.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}

/** Preview: a patch review fragment at rest. Step manually, drag across the code, or deliberately press play. */
export function CodeDiffStepperDemo() {
  return (
    <div className={s.demoShell}>
      <CodeDiffStepper autoPlay defaultPlaying={false} />
      <p className={s.sampleNote}>Sample revisions. Drag sideways, use arrow keys, or press play.</p>
    </div>
  )
}
