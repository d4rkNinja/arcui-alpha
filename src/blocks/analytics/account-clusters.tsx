'use client'
import { animate, motion } from 'motion/react'
import { Clock, Hand, Heart, Minus, Plus, TrendingUp, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { clamp, cx, money, seeded } from '../../utilities/cx'
import styles from './account-clusters.module.css'

type GroupDim = 'plan' | 'region' | 'health' | 'industry'
type Dim = 'all' | GroupDim
type Metric = 'mrr' | 'accounts'

interface HealthDef {
  id: 'healthy' | 'expanding' | 'watch' | 'risk'
  label: string
  /** Sample monthly recurring revenue at 2,400 accounts. */
  mrr: number
  /** Sample account count at 2,400 accounts. */
  accounts: number
  icon: LucideIcon
}
const HEALTH: HealthDef[] = [
  { id: 'healthy', label: 'Healthy', mrr: 3_970_000, accounts: 1687, icon: TrendingUp },
  { id: 'expanding', label: 'Expanding', mrr: 870_000, accounts: 207, icon: Heart },
  { id: 'watch', label: 'Watch', mrr: 684_000, accounts: 257, icon: Clock },
  { id: 'risk', label: 'At risk', mrr: 526_000, accounts: 249, icon: TriangleAlert },
]
/** Legend order from the reference. */
const LEGEND = [1, 0, 2, 3]
const NAMES: Record<GroupDim, string[]> = {
  plan: ['Free', 'Team', 'Business', 'Enterprise'],
  region: ['North America', 'Europe', 'Asia Pacific', 'Latin America'],
  health: HEALTH.map((h) => h.label),
  industry: ['Software', 'Finance', 'Retail', 'Health care', 'Media', 'Logistics'],
}
const TABS: { value: Dim; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'plan', label: 'Plan' },
  { value: 'region', label: 'Region' },
  { value: 'health', label: 'Health' },
  { value: 'industry', label: 'Industry' },
]
const TAU = Math.PI * 2
const SQUASH = 0.65

interface Account {
  health: number
  plan: number
  region: number
  industry: number
  mrr: number
  rad: number
  j1: number
  j2: number
}

function makeAccounts(count: number): Account[] {
  const rand = seeded(24)
  const gauss = () => (rand() + rand() + rand() - 1.5) / 0.5
  const scale = count / 2400
  const counts = HEALTH.map((h) => Math.round(h.accounts * scale))
  counts[0] += count - counts.reduce((a, b) => a + b, 0)
  const list: Account[] = []
  HEALTH.forEach((h, health) => {
    const raw = Array.from({ length: counts[health] }, () => Math.exp(gauss() * 0.85))
    const total = raw.reduce((a, b) => a + b, 0)
    raw.forEach((r) => {
      const p = rand()
      const q = rand()
      list.push({
        health,
        plan: p < 0.5 ? 0 : p < 0.8 ? 1 : p < 0.94 ? 2 : 3,
        region: q < 0.4 ? 0 : q < 0.7 ? 1 : q < 0.9 ? 2 : 3,
        industry: Math.floor(rand() * NAMES.industry.length),
        mrr: (r / total) * h.mrr * scale,
        rad: 0,
        j1: gauss(),
        j2: gauss(),
      })
    })
  })
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  const max = Math.max(...list.map((a) => a.mrr))
  list.forEach((a) => {
    a.rad = 0.9 + 8.4 * Math.pow(a.mrr / max, 0.75)
  })
  return list
}

interface Layout {
  /** Target x, y per account. */
  pos: Float32Array
  /** Center of each account's group, the start of the intro. */
  centers: Float32Array
  /** 0 to 1 delay per account, so outer dots follow inner ones. */
  delay: Float32Array
  labels: { x: number; y: number; text: string }[]
}

function layoutFor(accounts: Account[], order: number[], dim: Dim, w: number, h: number): Layout {
  const n = accounts.length
  const names = dim === 'all' ? ['All'] : NAMES[dim]
  const groupOf = (a: Account) => (dim === 'all' ? 0 : a[dim])
  const g = names.length
  const cols = dim === 'all' ? 1 : clamp(Math.round(Math.sqrt((g * w) / h)), 1, g)
  const rows = Math.ceil(g / cols)
  const cw = w / cols
  const ch = h / rows
  const labelRoom = dim === 'all' ? 0 : 22
  const radius = dim === 'all' ? Math.min(w * 0.42, h * 0.62) : Math.min(cw * 0.42, ((ch - labelRoom) * 0.46) / SQUASH)
  const centerOf = (k: number) => ({ x: (k % cols) * cw + cw / 2, y: Math.floor(k / cols) * ch + (ch - labelRoom) / 2 + (dim === 'all' ? 0 : 4) })
  const size = new Array<number>(g).fill(0)
  accounts.forEach((a) => {
    size[groupOf(a)] += 1
  })
  const seen = new Array<number>(g).fill(0)
  const layout: Layout = { pos: new Float32Array(n * 2), centers: new Float32Array(n * 2), delay: new Float32Array(n), labels: [] }
  order.forEach((i) => {
    const a = accounts[i]
    const k = groupOf(a)
    const rank = seen[k]
    seen[k] += 1
    const frac = rank / Math.max(1, size[k])
    const r = Math.max(0.03, 0.1 + 0.9 * Math.pow(frac, 1.45) + a.j1 * 0.02)
    const theta = (rank % 2) * Math.PI + 3.4 * r + a.j2 * (0.12 + 0.35 * r)
    const c = centerOf(k)
    layout.pos[i * 2] = c.x + radius * r * Math.cos(theta)
    layout.pos[i * 2 + 1] = c.y + radius * r * SQUASH * Math.sin(theta)
    layout.centers[i * 2] = c.x
    layout.centers[i * 2 + 1] = c.y
    layout.delay[i] = frac
  })
  if (dim !== 'all') {
    names.forEach((name, k) => {
      const c = centerOf(k)
      layout.labels.push({ x: c.x, y: c.y + radius * SQUASH + 16, text: `${name} ${size[k].toLocaleString('en-US')}` })
    })
  }
  return layout
}

const moneyProps = (v: number) => (v >= 1e6 ? { value: Number((v / 1e6).toFixed(2)), prefix: '$', suffix: 'M', decimals: 2 } : { value: Math.round(v / 1e3), prefix: '$', suffix: 'K', decimals: 0 })

interface View {
  k: number
  x: number
  y: number
}
const HOME: View = { k: 1, x: 0, y: 0 }

export interface AccountClustersProps {
  /** Number of sample accounts. The reference shows 2,400. */
  count?: number
  /** Grouping tab shown first. */
  defaultGroup?: Dim
  /** Class on the root. */
  className?: string
}

/** A canvas galaxy of sample accounts in spiral arms, sized by MRR and colored by health. Group, pan and zoom it. Sample data. */
export function AccountClusters({ count = 2400, defaultGroup = 'all', className }: AccountClustersProps) {
  const reduced = useReducedMotion()
  const accounts = useMemo(() => makeAccounts(count), [count])
  const order = useMemo(() => accounts.map((_, i) => i).sort((a, b) => accounts[b].mrr - accounts[a].mrr), [accounts])
  const [dim, setDim] = useState<Dim>(defaultGroup)
  const [sel, setSel] = useState<number | null>(null)
  const [metric, setMetric] = useState<Metric>('mrr')
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [tip, setTip] = useState<{ x: number; y: number; id: number } | null>(null)
  const selDim: GroupDim = dim === 'all' ? 'health' : dim

  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const probes = useRef<(HTMLSpanElement | null)[]>([])
  const labelProbe = useRef<HTMLSpanElement>(null)
  const cur = useRef<Float32Array | null>(null)
  const layoutRef = useRef<Layout | null>(null)
  const prevDim = useRef<Dim | null>(null)
  const view = useRef<View>({ ...HOME })
  const live = useRef({ dim, sel, selDim, size })
  const frame = useRef(0)
  const tween = useRef<{ stop(): void } | null>(null)
  const glideRef = useRef<{ stop(): void } | null>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const drawRef = useRef<() => void>(() => undefined)
  const canDraw = typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent)

  const schedule = useCallback(() => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      drawRef.current()
    })
  }, [])

  const matches = useCallback((a: Account) => live.current.sel === null || a[live.current.selDim] === live.current.sel, [])

  const draw = useCallback(() => {
    const el = canvas.current
    const positions = cur.current
    const { w, h } = live.current.size
    if (!el || !positions || !w || !h || !canDraw) return
    const ctx = el.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr)
      el.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const colors = HEALTH.map((_, i) => (probes.current[i] ? getComputedStyle(probes.current[i] as Element).color : ''))
    const v = view.current
    for (const i of order) {
      const a = accounts[i]
      const sx = positions[i * 2] * v.k + v.x
      const sy = positions[i * 2 + 1] * v.k + v.y
      const rad = a.rad * v.k
      if (sx < -rad || sy < -rad || sx > w + rad || sy > h + rad) continue
      const fade = matches(a) ? 1 : 0.1
      ctx.beginPath()
      ctx.arc(sx, sy, rad, 0, TAU)
      ctx.fillStyle = colors[a.health]
      ctx.strokeStyle = colors[a.health]
      if (rad > 2.4) {
        ctx.globalAlpha = 0.3 * fade
        ctx.fill()
        ctx.globalAlpha = fade
        ctx.lineWidth = 1
        ctx.stroke()
      } else {
        ctx.globalAlpha = fade
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
    const lay = layoutRef.current
    if (lay && lay.labels.length && labelProbe.current) {
      const style = getComputedStyle(labelProbe.current)
      ctx.font = style.font
      ctx.fillStyle = style.color
      ctx.textAlign = 'center'
      for (const l of lay.labels) ctx.fillText(l.text, l.x * v.k + v.x, l.y * v.k + v.y)
    }
  }, [accounts, canDraw, matches, order])

  useEffect(() => {
    drawRef.current = draw
    schedule()
  }, [draw, schedule])

  useEffect(() => {
    live.current = { dim, sel, selDim, size }
    schedule()
  }, [dim, sel, selDim, size, schedule])

  useEffect(() => {
    const node = stage.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => {
      const box = node.getBoundingClientRect()
      setSize((s) => (Math.round(box.width) === s.w && Math.round(box.height) === s.h ? s : { w: Math.round(box.width), h: Math.round(box.height) }))
    })
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return
    const watch = new MutationObserver(schedule)
    watch.observe(document.documentElement, { attributes: true })
    return () => watch.disconnect()
  }, [schedule])

  // Move the dots to the layout of the current grouping.
  useEffect(() => {
    if (!size.w || !size.h) return
    const next = layoutFor(accounts, order, dim, size.w, size.h)
    layoutRef.current = next
    tween.current?.stop()
    const first = cur.current === null
    const changed = prevDim.current !== dim
    prevDim.current = dim
    const now = cur.current ?? Float32Array.from(next.centers)
    cur.current = now
    if (reduced || (!first && !changed)) {
      now.set(next.pos)
      schedule()
      return
    }
    const from = first ? Float32Array.from(next.centers) : Float32Array.from(now)
    tween.current = animate(0, 1, {
      duration: duration.considered * 3,
      ease: easing.enter,
      onUpdate: (p) => {
        for (let i = 0; i < accounts.length; i += 1) {
          const q = clamp((p - next.delay[i] * 0.4) / 0.6, 0, 1)
          now[i * 2] = from[i * 2] + (next.pos[i * 2] - from[i * 2]) * q
          now[i * 2 + 1] = from[i * 2 + 1] + (next.pos[i * 2 + 1] - from[i * 2 + 1]) * q
        }
        schedule()
      },
    })
    return () => tween.current?.stop()
  }, [accounts, order, dim, size.w, size.h, reduced, schedule])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      glideRef.current?.stop()
      tween.current?.stop()
    },
    [],
  )

  const glide = useCallback(
    (to: View) => {
      glideRef.current?.stop()
      const from = { ...view.current }
      if (reduced) {
        view.current = to
        schedule()
        return
      }
      glideRef.current = animate(0, 1, {
        duration: duration.considered,
        ease: easing.enter,
        onUpdate: (p) => {
          view.current = { k: from.k + (to.k - from.k) * p, x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p }
          schedule()
        },
      })
    },
    [reduced, schedule],
  )
  const zoomTarget = (factor: number, mx: number, my: number): View => {
    const v = view.current
    const k = clamp(v.k * factor, 0.6, 12)
    const r = k / v.k
    return { k, x: mx - (mx - v.x) * r, y: my - (my - v.y) * r }
  }
  const zoomBy = (factor: number) => glide(zoomTarget(factor, size.w / 2, size.h / 2))

  // Scroll to zoom needs a non-passive listener so the page does not scroll too.
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      glideRef.current?.stop()
      const box = el.getBoundingClientRect()
      view.current = zoomTarget(Math.exp(-event.deltaY * 0.0015), event.clientX - box.left, event.clientY - box.top)
      schedule()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  const point = (event: { clientX: number; clientY: number }) => {
    const box = (canvas.current as HTMLCanvasElement).getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const nearest = (mx: number, my: number) => {
    const positions = cur.current
    if (!positions) return -1
    const v = view.current
    let best = -1
    let bestGap = 3
    for (const i of order) {
      const a = accounts[i]
      if (!matches(a)) continue
      const gap = Math.hypot(positions[i * 2] * v.k + v.x - mx, positions[i * 2 + 1] * v.k + v.y - my) - a.rad * v.k
      if (gap <= bestGap) {
        bestGap = gap
        best = i
      }
    }
    return best
  }
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    glideRef.current?.stop()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY }
    setTip(null)
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drag.current) {
      view.current = { ...view.current, x: view.current.x + event.clientX - drag.current.x, y: view.current.y + event.clientY - drag.current.y }
      drag.current = { x: event.clientX, y: event.clientY }
      schedule()
      return
    }
    const p = point(event)
    const id = nearest(p.x, p.y)
    setTip((t) => (id < 0 ? (t ? null : t) : { x: p.x, y: p.y, id }))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const step = 48
    const v = view.current
    const moves: Record<string, View> = {
      ArrowLeft: { ...v, x: v.x + step },
      ArrowRight: { ...v, x: v.x - step },
      ArrowUp: { ...v, y: v.y + step },
      ArrowDown: { ...v, y: v.y - step },
    }
    if (moves[event.key]) glide(moves[event.key])
    else if (event.key === '+' || event.key === '=') zoomBy(1.5)
    else if (event.key === '-') zoomBy(1 / 1.5)
    else if (event.key === '0') glide(HOME)
    else return
    event.preventDefault()
  }

  const changeDim = (next: string) => {
    setDim(next as Dim)
    setSel(null)
    setTip(null)
  }

  const groups = NAMES[selDim].map((name, gi) => {
    const members = accounts.filter((a) => a[selDim] === gi)
    return { name, gi, accounts: members.length, mrr: members.reduce((s, a) => s + a.mrr, 0) }
  })
  const scope = accounts.filter((a) => sel === null || a[selDim] === sel)
  const sum = (test: (a: Account) => boolean) => scope.filter(test).reduce((s, a) => s + a.mrr, 0)
  const totalMrr = sum(() => true)
  const peak = Math.max(1, ...groups.map((g) => (metric === 'mrr' ? g.mrr : g.accounts)))
  const tipAccount = tip ? accounts[tip.id] : null
  const scopeName = sel === null ? 'All accounts' : NAMES[selDim][sel]

  return (
    <section className={cx(styles.root, className)} aria-label="Customer galaxy">
      <header className={styles.head}>
        <h3 className={styles.title}>Customer galaxy</h3>
        <p className={styles.desc}>{count.toLocaleString('en-US')} accounts, sized by MRR and colored by health. Sample data.</p>
        <SegmentedControl className={styles.tabs} label="Group accounts by" value={dim} onValueChange={changeDim} options={TABS} />
        <ul className={styles.legend} aria-label="Health colors">
          {LEGEND.map((i) => (
            <li key={HEALTH[i].id} data-health={HEALTH[i].id}>
              <i className={styles.bubble} aria-hidden="true" />
              {HEALTH[i].label}
            </li>
          ))}
          <li className={styles.divider} aria-hidden="true" />
          <li className={styles.sizeKey}>
            <i className={styles.sizeSmall} aria-hidden="true" />
            <i className={styles.bubble} aria-hidden="true" />
            Size is MRR
          </li>
        </ul>
      </header>

      <div ref={stage} className={styles.stage}>
        <canvas
          ref={canvas}
          className={styles.canvas}
          role="img"
          tabIndex={0}
          aria-label={`Galaxy of ${count.toLocaleString('en-US')} sample accounts grouped by ${dim}. Arrow keys pan, plus and minus zoom, zero resets.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => {
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
          onPointerLeave={() => setTip(null)}
          onDoubleClick={(event) => {
            const p = point(event)
            glide(view.current.k > 1.5 ? HOME : zoomTarget(2.5, p.x, p.y))
          }}
          onKeyDown={onKeyDown}
        />
        {tip && tipAccount && (
          <div className={styles.tip} aria-hidden="true" data-flip={tip.x > size.w / 2 || undefined} style={{ left: tip.x, top: tip.y }}>
            <strong>{money(tipAccount.mrr)} per month</strong>
            <span>
              {HEALTH[tipAccount.health].label}, {NAMES.plan[tipAccount.plan]}, {NAMES.industry[tipAccount.industry]}
            </span>
          </div>
        )}
        <p className={styles.hint}>Drag to pan, scroll to zoom, double-click to focus.</p>
        <div className={styles.controls} role="group" aria-label="View controls">
          <button type="button" className={styles.ctl} aria-label="Zoom out" onClick={() => zoomBy(1 / 1.5)}>
            <Minus size={16} aria-hidden="true" />
          </button>
          <button type="button" className={styles.ctl} aria-label="Zoom in" onClick={() => zoomBy(1.5)}>
            <Plus size={16} aria-hidden="true" />
          </button>
          <button type="button" className={styles.ctl} aria-label="Reset view" onClick={() => glide(HOME)}>
            <Hand size={16} aria-hidden="true" />
          </button>
        </div>
        <span className={styles.probe} aria-hidden="true">
          {HEALTH.map((h, i) => (
            <span
              key={h.id}
              data-health={h.id}
              className={styles.probeColor}
              ref={(node) => {
                probes.current[i] = node
              }}
            />
          ))}
          <span ref={labelProbe} className={styles.probeLabel} />
        </span>
      </div>

      <div className={styles.below}>
        <div className={styles.summary}>
          <p className={styles.group}>{scopeName}</p>
          <p className={styles.label}>Monthly recurring revenue</p>
          <p className={styles.big}>
            <InlineCounter label="Monthly recurring revenue" {...moneyProps(totalMrr)} />
          </p>
          <dl className={styles.stats}>
            <div>
              <dt>Accounts</dt>
              <dd>
                <InlineCounter value={scope.length} />
              </dd>
            </div>
            <div data-health="expanding">
              <dt>
                <i className={styles.bubble} aria-hidden="true" />
                Expanding
              </dt>
              <dd>
                <InlineCounter {...moneyProps(sum((a) => a.health === 1))} />
              </dd>
            </div>
            <div data-health="risk">
              <dt>
                <i className={styles.bubble} aria-hidden="true" />
                At risk
              </dt>
              <dd>
                <InlineCounter {...moneyProps(sum((a) => a.health === 3))} />
              </dd>
            </div>
          </dl>
        </div>

        <div>
          <div className={styles.byHead}>
            <h4 className={styles.byTitle}>By {selDim}</h4>
            <SegmentedControl
              label="Measure"
              value={metric}
              onValueChange={(v) => setMetric(v as Metric)}
              options={[
                { value: 'mrr', label: 'MRR' },
                { value: 'accounts', label: 'Accounts' },
              ]}
            />
          </div>
          <ul className={styles.rows}>
            {groups.map((g) => {
              const Icon = selDim === 'health' ? HEALTH[g.gi].icon : null
              const value = metric === 'mrr' ? g.mrr : g.accounts
              return (
                <li key={g.name}>
                  <button type="button" className={styles.row} data-health={selDim === 'health' ? HEALTH[g.gi].id : undefined} aria-pressed={sel === g.gi} onClick={() => setSel(sel === g.gi ? null : g.gi)}>
                    <span className={styles.rowName}>
                      {Icon && <Icon size={16} aria-hidden="true" />}
                      {g.name}
                    </span>
                    <span className={styles.rowValue}>{metric === 'mrr' ? <InlineCounter {...moneyProps(g.mrr)} /> : <InlineCounter value={g.accounts} />}</span>
                    <span className={styles.track} aria-hidden="true">
                      <motion.span className={styles.fill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: value / peak }} transition={reduced ? { duration: 0 } : transitions.spring} style={{ display: 'block' }} />
                    </span>
                    <span className={styles.rowSub}>{metric === 'mrr' ? <InlineCounter value={g.accounts} suffix={'\u00a0accounts'} /> : <InlineCounter {...moneyProps(g.mrr)} />}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      <span className={styles.srOnly} role="status">
        {scopeName}: {scope.length.toLocaleString('en-US')} accounts, {money(totalMrr)} monthly recurring revenue
      </span>
    </section>
  )
}
