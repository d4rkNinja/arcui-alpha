'use client'
import { animate, type AnimationPlaybackControls } from 'motion/react'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { HEALTH, arrange, moneyText, packCircles, type Account, type Cluster, type Disc } from './account-clusters-data'
import styles from './account-clusters.module.css'

/** Screen space kept above each disc for its name and revenue. */
const LABEL = 44
const PAD = 20
const MAX_ZOOM = 10

export interface MapHandle {
  zoom: (factor: number) => void
  reset: () => void
}

export interface AccountMapProps {
  accounts: Account[]
  clusters: Cluster[]
  /** Which health states are drawn at full strength, by index. */
  shown: boolean[]
  focus: number | null
  selected: number | null
  label: string
  describedBy: string
  onFocusCluster: (index: number | null) => void
  onSelect: (id: number | null) => void
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

interface Camera { k: number; x: number; y: number }

export const AccountMap = forwardRef<MapHandle, AccountMapProps>(function AccountMap(
  { accounts, clusters, shown, focus, selected, label, describedBy, onFocusCluster, onSelect, onKeyDown }, handle,
) {
  const reduced = useReducedMotion()
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const labels = useRef<Array<HTMLButtonElement | null>>([])
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [theme, setTheme] = useState(0)
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  // x, y, r per account. `now` is what is on screen; `from` and `to` are the ends of a regroup.
  const now = useRef(new Float32Array(0))
  const camera = useRef<Camera>({ k: 1, x: 0, y: 0 })
  const colors = useRef<{ tones: string[]; ink: string }>({ tones: [], ink: '' })
  const moveAnim = useRef<AnimationPlaybackControls | null>(null)
  const camAnim = useRef<AnimationPlaybackControls | null>(null)
  const frame = useRef(0)

  const layout = useMemo(() => {
    if (!size.w) return null
    const packs = clusters.map((c) => packCircles(c.ids.map((id) => Math.sqrt(accounts[id].mrr) / 11 + 0.7), 0.7))
    const { discs, scale } = arrange(packs.map((p) => p.r), size.w, size.h, clusters.length > 1 ? LABEL : 0, PAD)
    const to = new Float32Array(accounts.length * 3)
    const home = new Int16Array(accounts.length)
    clusters.forEach((c, gi) => {
      c.ids.forEach((id, i) => {
        const dot = packs[gi].dots[i]
        to.set([discs[gi].x + dot.x * scale, discs[gi].y + dot.y * scale, dot.r * scale], id * 3)
        home[id] = gi
      })
    })
    return { discs, to, home }
  }, [accounts, clusters, size])

  const live = useRef({ layout, shown, focus, selected, hover: hover?.id ?? null })
  live.current = { layout, shown, focus, selected, hover: hover?.id ?? null }

  const draw = useCallback(() => {
    frame.current = 0
    const node = canvas.current
    const ctx = node?.getContext('2d')
    const { layout: plan, shown: on, focus: focused, selected: picked, hover: over } = live.current
    if (!node || !ctx || !plan) return
    const dpr = node.width / Math.max(1, node.clientWidth)
    const { k, x, y } = camera.current
    const points = now.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, node.clientWidth, node.clientHeight)
    // One path per colour and strength, so thousands of dots cost eight fills.
    const paths = Array.from({ length: HEALTH.length * 2 }, () => new Path2D())
    for (const account of accounts) {
      const i = account.id * 3
      const dim = !on[account.health] || (focused !== null && plan.home[account.id] !== focused)
      const r = Math.max(0.9, points[i + 2] * k)
      const px = points[i] * k + x
      const py = points[i + 1] * k + y
      const path = paths[account.health * 2 + (dim ? 1 : 0)]
      path.moveTo(px + r, py)
      path.arc(px, py, r, 0, Math.PI * 2)
    }
    paths.forEach((path, index) => {
      const tone = colors.current.tones[index >> 1]
      const dim = index % 2 === 1
      ctx.fillStyle = tone
      ctx.strokeStyle = tone
      ctx.globalAlpha = dim ? 0.1 : 0.42
      ctx.fill(path)
      ctx.globalAlpha = dim ? 0.14 : 0.95
      ctx.lineWidth = 1
      ctx.stroke(path)
    })
    ctx.globalAlpha = 1
    for (const [id, width] of [[over, 1.5], [picked, 2.5]] as const) {
      if (id === null) continue
      const i = id * 3
      ctx.beginPath()
      ctx.arc(points[i] * k + x, points[i + 1] * k + y, Math.max(3, points[i + 2] * k) + width + 1, 0, Math.PI * 2)
      ctx.strokeStyle = colors.current.ink
      ctx.lineWidth = width
      ctx.stroke()
    }
    plan.discs.forEach((disc, gi) => {
      const el = labels.current[gi]
      if (!el) return
      const half = el.offsetWidth / 2
      const cx = disc.x * k + x
      const top = (disc.y - disc.r) * k + y
      const inside = cx > -disc.r * k && cx < node.clientWidth + disc.r * k
      const left = inside ? Math.min(node.clientWidth - half - 2, Math.max(half + 2, cx)) : cx
      el.style.transform = `translate(${left - half}px, ${Math.max(2, top - el.offsetHeight - 2)}px)`
    })
  }, [accounts])

  const request = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw)
  }, [draw])

  useEffect(() => () => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    moveAnim.current?.stop()
    camAnim.current?.stop()
  }, [])

  useEffect(() => {
    const node = stage.current
    if (!node) return
    const measure = () => setSize((s) => (node.clientWidth === s.w && node.clientHeight === s.h ? s : { w: node.clientWidth, h: node.clientHeight }))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const watch = new MutationObserver(() => setTheme((t) => t + 1))
    watch.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['data-theme', 'data-accent', 'data-brand', 'class'] })
    return () => watch.disconnect()
  }, [])

  // Canvas cannot resolve var(), so read each token through the stage.
  useLayoutEffect(() => {
    const node = stage.current
    if (!node) return
    const probe = document.createElement('i')
    node.appendChild(probe)
    const read = (token: string) => {
      probe.style.color = `var(${token})`
      return getComputedStyle(probe).color
    }
    colors.current = { tones: HEALTH.map((h) => read(h.token)), ink: read('--foreground') }
    probe.remove()
    request()
  }, [theme, request])

  useLayoutEffect(() => {
    const node = canvas.current
    if (!node || !size.w) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    node.width = Math.round(size.w * dpr)
    node.height = Math.round(size.h * dpr)
    request()
  }, [size, request])

  // Regroup: every dot travels from where it is to where it belongs.
  const lastSize = useRef('')
  useLayoutEffect(() => {
    if (!layout) return
    moveAnim.current?.stop()
    const from = now.current.slice()
    const resized = lastSize.current !== `${size.w}x${size.h}`
    lastSize.current = `${size.w}x${size.h}`
    if (from.length !== layout.to.length || resized || reduced) {
      now.current = layout.to.slice()
      draw()
      return
    }
    moveAnim.current = animate(0, 1, {
      ...transitions.layout,
      onUpdate: (t) => {
        for (let i = 0; i < from.length; i += 1) now.current[i] = from[i] + (layout.to[i] - from[i]) * t
        request()
      },
    })
  }, [layout, size, reduced, draw, request])

  const fly = useCallback((target: Camera) => {
    camAnim.current?.stop()
    if (reduced) {
      camera.current = target
      request()
      return
    }
    const from = { ...camera.current }
    camAnim.current = animate(0, 1, {
      ...transitions.layout,
      onUpdate: (t) => {
        camera.current = { k: from.k + (target.k - from.k) * t, x: from.x + (target.x - from.x) * t, y: from.y + (target.y - from.y) * t }
        request()
      },
    })
  }, [reduced, request])

  const frameOf = useCallback((disc: Disc | undefined): Camera => {
    if (!disc) return { k: 1, x: 0, y: 0 }
    const head = clusters.length > 1 ? LABEL : 0
    const k = Math.max(1, Math.min(MAX_ZOOM, (size.w - PAD * 2) / (disc.r * 2), (size.h - head - PAD * 2) / (disc.r * 2)))
    return { k, x: size.w / 2 - disc.x * k, y: (size.h + head) / 2 - disc.y * k }
  }, [clusters.length, size])

  useEffect(() => {
    fly(frameOf(focus === null ? undefined : layout?.discs[focus]))
  }, [focus, layout, fly, frameOf])

  useEffect(() => request(), [shown, focus, selected, hover, request])

  const zoomAt = useCallback((factor: number, px = size.w / 2, py = size.h / 2) => {
    const { k, x, y } = camera.current
    const next = Math.max(1, Math.min(MAX_ZOOM, k * factor))
    const ratio = next / k
    camAnim.current?.stop()
    camera.current = next === 1 ? { k: 1, x: 0, y: 0 } : { k: next, x: px - (px - x) * ratio, y: py - (py - y) * ratio }
    request()
  }, [request, size])

  useImperativeHandle(handle, () => ({
    zoom: (factor) => {
      const { k, x, y } = camera.current
      const next = Math.max(1, Math.min(MAX_ZOOM, k * factor))
      const ratio = next / k
      fly(next === 1 ? { k: 1, x: 0, y: 0 } : { k: next, x: size.w / 2 - (size.w / 2 - x) * ratio, y: size.h / 2 - (size.h / 2 - y) * ratio })
    },
    reset: () => fly({ k: 1, x: 0, y: 0 }),
  }), [fly, size])

  // Pinch and ctrl or command scroll zoom. A plain scroll still moves the page.
  useEffect(() => {
    const node = stage.current
    if (!node) return
    const wheel = (event: globalThis.WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const box = node.getBoundingClientRect()
      zoomAt(Math.exp(-event.deltaY * 0.008), event.clientX - box.left, event.clientY - box.top)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [zoomAt])

  const local = (event: ReactPointerEvent | WheelEvent) => {
    const box = stage.current!.getBoundingClientRect()
    return { px: event.clientX - box.left, py: event.clientY - box.top }
  }
  const dotAt = (px: number, py: number) => {
    const { k, x, y } = camera.current
    const points = now.current
    let found: number | null = null
    let best = Infinity
    for (const account of accounts) {
      const i = account.id * 3
      if (!shown[account.health] || (focus !== null && layout?.home[account.id] !== focus)) continue
      const d = Math.hypot(points[i] * k + x - px, points[i + 1] * k + y - py) - Math.max(2, points[i + 2] * k)
      if (d < 5 && d < best) {
        best = d
        found = account.id
      }
    }
    return found
  }
  const discAt = (px: number, py: number) => {
    const { k, x, y } = camera.current
    const hit = layout?.discs.findIndex((d) => Math.hypot(d.x * k + x - px, d.y * k + y - py) <= d.r * k) ?? -1
    return hit < 0 ? null : hit
  }

  const press = useRef<{ px: number; py: number; cam: Camera; moved: boolean } | null>(null)
  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    camAnim.current?.stop()
    press.current = { ...local(event), cam: { ...camera.current }, moved: false }
  }
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const { px, py } = local(event)
    const start = press.current
    if (start && (start.moved || Math.hypot(px - start.px, py - start.py) > 4)) {
      if (!start.moved) {
        start.moved = true
        event.currentTarget.setPointerCapture(event.pointerId)
        setDragging(true)
        setHover(null)
      }
      camera.current = { k: start.cam.k, x: start.cam.x + px - start.px, y: start.cam.y + py - start.py }
      request()
      return
    }
    if (event.pointerType === 'touch') return
    const id = dotAt(px, py)
    setHover((was) => (id === null ? null : was?.id === id ? was : { id, x: px, y: py }))
  }
  const up = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = press.current
    press.current = null
    setDragging(false)
    if (!start || start.moved) return
    const { px, py } = local(event)
    const id = dotAt(px, py)
    // Small dots are hard to aim at, so a tap on a crowded cluster opens it first.
    const disc = discAt(px, py)
    if (id !== null && (focus !== null || clusters.length === 1 || now.current[id * 3 + 2] * camera.current.k >= 6)) onSelect(id)
    else if (disc !== null && clusters.length > 1 && focus !== disc) onFocusCluster(disc)
    else onSelect(null)
  }

  const tip = hover ? accounts[hover.id] : null

  return (
    <div
      ref={stage}
      className={styles.stage}
      role="group"
      tabIndex={0}
      aria-label={label}
      aria-describedby={describedBy}
      onKeyDown={onKeyDown}
    >
      <canvas
        ref={canvas}
        className={styles.canvas}
        aria-hidden="true"
        data-dragging={dragging || undefined}
        data-target={hover ? true : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { press.current = null; setDragging(false) }}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={() => { if (focus !== null) onFocusCluster(null) }}
      />
      {clusters.length > 1 && clusters.map((c, gi) => (
        // reuse-ok: a chart label that travels with its cluster; Button chrome would hide the dots behind it.
        <button
          key={c.key}
          ref={(node) => { labels.current[gi] = node }}
          type="button"
          className={styles.clusterLabel}
          data-away={focus !== null && focus !== gi || undefined}
          aria-pressed={focus === gi}
          onClick={() => onFocusCluster(focus === gi ? null : gi)}
        >
          <span>{c.name}</span>
          <span>{moneyText(c.ids.reduce((sum, id) => sum + (shown[accounts[id].health] ? accounts[id].mrr : 0), 0))}</span>
        </button>
      ))}
      {tip && hover && (
        <div className={styles.tip} aria-hidden="true" data-flip={hover.x > size.w / 2 || undefined} style={{ left: hover.x, top: hover.y }}>
          <strong>{tip.name}</strong>
          <span>{moneyText(tip.mrr)} a month, {HEALTH[tip.health].label.toLowerCase()}</span>
        </div>
      )}
    </div>
  )
})
