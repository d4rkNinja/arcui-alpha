'use client'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, CircleAlert, PenLine, RotateCcw, Sparkle, Square, Undo2 } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { PressPointer } from './collab-cursors-art'
import s from './collab-cursors.module.css'

/** One block of the shared document. */
export type DocBlock = { id: string; kind: 'title' | 'heading' | 'paragraph'; text: string }
/** An edit the agent plays: rewrite a block, insert a block after another, or fix one word. */
export type AgentEdit =
  | { type: 'rewrite'; id: string; text: string }
  | { type: 'insert'; after: string; block: DocBlock }
  | { type: 'fix'; id: string; from: string; to: string }
export type AgentCursorPhase = 'idle' | 'thinking' | 'editing' | 'review' | 'accepted' | 'reverted' | 'stopped' | 'empty' | 'error'

export type CollabCursorsProps = {
  /** The document as title, heading and paragraph blocks with stable ids. */
  blocks?: DocBlock[]
  /** A muted line under the title. */
  meta?: string
  /** Edits to play in order. Ignored when run is set. */
  edits?: AgentEdit[]
  /** Fetches edits from your assistant. The signal aborts on Stop. A rejection shows the error state with Retry. */
  run?: (signal: AbortSignal) => Promise<AgentEdit[]>
  /** The assistant's name, 24 by 24 currentColor mark and cursor color. */
  agent?: { name: string; mark?: ReactNode; color?: string }
  /** A person in the document, drawn as a second cursor. Null hides it. */
  collaborator?: { name: string; avatar?: string; color?: string } | null
  /** Start a run as soon as the document is on screen. */
  autoPlay?: boolean
  /** Replay the run: the collaborator accepts after a pause, then the document resets. */
  loop?: boolean
  /** Playback speed multiplier. */
  speed?: number
  /** Called with the edited draft when someone accepts. */
  onAccept?: (blocks: DocBlock[]) => void
  /** Called with the restored draft when someone undoes. */
  onUndo?: (blocks: DocBlock[]) => void
  /** Fires on every phase change. */
  onPhaseChange?: (phase: AgentCursorPhase) => void
  /** Adds "Simulated, nothing was saved" to the screen reader status. */
  simulated?: boolean
  /** Extra class on the root. */
  className?: string
}

const sampleBlocks: DocBlock[] = [
  { id: 'title', kind: 'title', text: 'Usage based billing launch' },
  { id: 'intro', kind: 'paragraph', text: 'Team plans move to metered billing on 18 November.' },
  { id: 'goals-h', kind: 'heading', text: 'Goals' },
  { id: 'goals', kind: 'paragraph', text: 'People should see what they use.' },
  { id: 'rollout', kind: 'paragraph', text: 'Start with 5% of workpsaces. Expand to all teams on 2 December.' },
]
const sampleEdits: AgentEdit[] = [
  { type: 'rewrite', id: 'goals', text: 'Show live usage and send alerts before a team reaches its budget.' },
  { type: 'insert', after: 'goals', block: { id: 'rollout-h', kind: 'heading', text: 'Rollout' } },
  { type: 'fix', id: 'rollout', from: 'workpsaces', to: 'workspaces' },
]
const sampleMeta = 'Priya Nair, target 18 November'
const chunkSizes = [4, 3, 5, 6, 3, 4, 5]

type Pt = { x: number; y: number }
type Rect = { x: number; y: number; w: number; h: number }

const aborted = () => new DOMException('Aborted', 'AbortError')
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(aborted())
    const onAbort = () => { window.clearTimeout(id); reject(aborted()) }
    const id = window.setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })

/** Space between a pointer and its name tag, and between two stacked tags. */
const tagGap = 12
const tagStack = 32
/** How long a still pointer keeps its name tag, in ms. */
const tagRest = 1800
/** A pointer above this line, in px from the top, is in the header. */
const parkLine = 48
const edge = 8

/**
 * A cursor in two parts: the pointer follows the caret and its name tag hangs below it, kept inside the card.
 * A second tag passes `below` and steps down when both would share a spot.
 */
function Cursor({ x, y, on, tone, below, children }: { x: MotionValue<number>; y: MotionValue<number>; on: boolean; tone: 'agent' | 'collab'; below?: { x: MotionValue<number>; y: MotionValue<number> }; children: ReactNode }) {
  const reduced = useReducedMotion()
  const tag = useRef<HTMLSpanElement>(null)
  const fade = { duration: reduced ? 0 : duration.standard, ease: easing.standard }
  const vars = { '--c': tone === 'agent' ? 'var(--agent)' : 'var(--collab)' } as CSSProperties
  const none = useMotionValue(-1000)
  // A name is worth reading while its pointer moves. At rest it steps back, so it never sits on the line below.
  const [resting, setResting] = useState(false)
  const rest = useTimeout()
  const stir = useCallback(() => {
    setResting(false)
    rest(() => setResting(true), tagRest)
  }, [rest])
  useEffect(() => { if (on) rest(() => setResting(true), tagRest) }, [on, rest])
  useMotionValueEvent(x, 'change', stir)
  useMotionValueEvent(y, 'change', stir)
  // While a pointer is still up by its avatar, the avatar already names it and a tag would cover the status line.
  const [parked, setParked] = useState(tone === 'agent')
  useMotionValueEvent(y, 'change', (v) => setParked(v < parkLine))
  const tagX = useTransform(x, (v) => {
    const room = (tag.current?.parentElement?.clientWidth ?? Infinity) - (tag.current?.offsetWidth ?? 0) - edge
    return Math.max(edge, Math.min(v + tagGap, room))
  })
  const tagY = useTransform([x, y, below?.x ?? none, below?.y ?? none], ([cx, cy, ox, oy]: number[]) => (Math.abs(cy - oy) < tagStack && Math.abs(cx - ox) < tagStack * 4 ? oy + tagGap + tagStack : cy + tagGap))
  return (
    <>
      <motion.div aria-hidden="true" className={s.cursor} style={{ x, y, ...vars }} initial={false} animate={{ opacity: on ? 1 : 0 }} transition={fade}>
        <PressPointer className={s.arrow} />
      </motion.div>
      <motion.span ref={tag} aria-hidden="true" className={s.tag} data-rest={(on && resting) || undefined} style={{ x: tagX, y: tagY, ...vars }} initial={false} animate={{ opacity: on && !resting && !parked ? 1 : 0 }} transition={fade}>{children}</motion.span>
    </>
  )
}

/** A shared document where a labelled assistant cursor edits beside a colleague, then hands its changes over for review. */
export function CollabCursors({
  blocks, meta, edits, run, agent = { name: 'Assistant' }, collaborator = { name: 'Priya Nair' }, autoPlay = true, loop, speed = 1, onAccept, onUndo, onPhaseChange, simulated, className,
}: CollabCursorsProps) {
  const reduced = useReducedMotion()
  const isSample = !blocks && !edits && !run
  const initialKey = JSON.stringify(blocks ?? sampleBlocks)
  const initial = useMemo(() => JSON.parse(initialKey) as DocBlock[], [initialKey])
  const looping = loop ?? isSample
  const isSimulated = simulated ?? isSample
  const metaText = meta ?? (blocks ? undefined : sampleMeta)

  const cfg = useRef({ reduced, speed, run, edits: edits ?? sampleEdits, initial, onAccept, onUndo, simulated: isSimulated, agent: agent.name, who: collaborator?.name ?? '' })
  useEffect(() => { cfg.current = { reduced, speed, run, edits: edits ?? sampleEdits, initial, onAccept, onUndo, simulated: isSimulated, agent: agent.name, who: collaborator?.name ?? '' } })

  const [doc, setDocState] = useState<DocBlock[]>(initial)
  const docRef = useRef<DocBlock[]>(initial)
  const setDoc = (next: DocBlock[]) => { docRef.current = next; setDocState(next) }
  const baseRef = useRef<DocBlock[]>(initial)
  const [phase, setPhaseState] = useState<AgentCursorPhase>('idle')
  const phaseRef = useRef<AgentCursorPhase>('idle')
  const setPhase = (p: AgentCursorPhase) => { phaseRef.current = p; setPhaseState(p) }
  const [label, setLabel] = useState('')
  const [live, setLive] = useState('')
  const [applied, setApplied] = useState(0)
  const [changed, setChanged] = useState<string[]>([])
  const changedRef = useRef<string[]>([])
  const [stream, setStream] = useState<{ id: string; chunks: string[] } | null>(null)
  const [faded, setFaded] = useState<string | null>(null)
  const [flag, setFlag] = useState<{ id: string; word: string } | null>(null)
  const [fresh, setFresh] = useState<{ id: string; word: string } | null>(null)
  const [sel, setSel] = useState<Rect[]>([])
  const [agentOn, setAgentOn] = useState(false)
  const [visible, setVisible] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const avatarRef = useRef<HTMLLIElement>(null)
  const acceptRef = useRef<HTMLButtonElement>(null)
  const blockEls = useRef(new Map<string, HTMLElement>())
  const wordEl = useRef<HTMLElement | null>(null)
  const ctrlRef = useRef<AbortController | null>(null)
  const autoRef = useRef<AbortController | null>(null)
  const held = useRef(false)
  const tick = useRef(0)
  const agentAnchor = useRef<string | null>(null)
  const collabAnchor = useRef<string>('intro')

  const ax = useMotionValue(0)
  const ay = useMotionValue(0)
  const ex = useMotionValue(0)
  const ey = useMotionValue(0)

  useEffect(() => { onPhaseChange?.(phase) }, [phase, onPhaseChange])

  /* Geometry, always relative to the card. */
  const lineRects = useCallback((el: Element): Rect[] => {
    const root = rootRef.current
    if (!root) return []
    const o = root.getBoundingClientRect()
    const out: Rect[] = []
    try {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent?.trim()) continue
        const r = document.createRange()
        r.selectNodeContents(n)
        for (const q of Array.from(r.getClientRects())) if (q.width > 1) out.push({ x: q.left - o.left, y: q.top - o.top, w: q.width, h: q.height })
      }
    } catch { /* no layout available */ }
    const lines: Rect[] = []
    for (const q of out) {
      const l = lines.find((c) => Math.abs(c.y - q.y) < q.h / 2)
      if (l) { const right = Math.max(l.x + l.w, q.x + q.w); l.x = Math.min(l.x, q.x); l.w = right - l.x } else lines.push({ ...q })
    }
    if (!lines.length) { const b = el.getBoundingClientRect(); return [{ x: b.left - o.left, y: b.top - o.top, w: b.width, h: Math.max(b.height, 20) }] }
    return lines
  }, [])
  const endOf = useCallback((id: string): Pt | null => {
    const el = blockEls.current.get(id)
    if (!el) return null
    const l = lineRects(el).at(-1)
    return l ? { x: l.x + l.w + 2, y: l.y + l.h * 0.7 } : null
  }, [lineRects])
  const place = useCallback((mx: MotionValue<number>, my: MotionValue<number>, p: Pt) => { mx.set(p.x); my.set(p.y) }, [])
  const glide = (mx: MotionValue<number>, my: MotionValue<number>, to: Pt, signal: AbortSignal) => {
    if (cfg.current.reduced) { place(mx, my, to); return Promise.resolve() }
    const dist = Math.hypot(to.x - mx.get(), to.y - my.get())
    const d = Math.min(duration.considered * 2.15, duration.considered + dist / 1600) / cfg.current.speed
    const a = animate(mx, to.x, { duration: d, ease: [...easing.inOut] })
    const b = animate(my, to.y, { duration: d, ease: [...easing.enter] })
    signal.addEventListener('abort', () => { a.stop(); b.stop() }, { once: true })
    return sleep(d * 1000, signal)
  }

  const markChanged = (id: string) => {
    if (!changedRef.current.includes(id)) { changedRef.current = [...changedRef.current, id]; setChanged(changedRef.current) }
  }
  const resetView = () => {
    setStream(null); setFaded(null); setFlag(null); setFresh(null); setSel([])
    changedRef.current = []; setChanged([]); setApplied(0)
  }

  const pointer = (): Pt | null => {
    const r = avatarRef.current?.getBoundingClientRect()
    const o = rootRef.current?.getBoundingClientRect()
    return r && o ? { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 } : null
  }

  /* The scripted run. */
  const play = async (signal: AbortSignal) => {
    const wait = (ms: number) => sleep(cfg.current.reduced ? Math.min(ms, 40) : ms / cfg.current.speed, signal)
    const announce = (text: string) => setLive(cfg.current.simulated ? `${text}. Simulated, nothing was saved.` : text)
    const say = (text: string) => { setLabel(text); announce(text) }
    const toAgent = (p: Pt) => glide(ax, ay, p, signal)
    const follow = (id: string) => { const p = endOf(id); if (p) place(ax, ay, p) }
    const colleagueNear = (id: string) => {
      const idx = docRef.current.findIndex((b) => b.id === id)
      const before = docRef.current.slice(0, Math.max(idx, 0)).reverse().find((b) => b.kind === 'paragraph')
      const anchor = before?.id ?? 'intro'
      const p = endOf(anchor)
      if (!p || !cfg.current.who) return
      collabAnchor.current = anchor
      const target = { x: p.x + 12, y: p.y + 10 }
      void glide(ex, ey, target, signal).catch(() => undefined)
    }
    const streamInto = async (id: string, text: string) => {
      const words = text.split(' ')
      const chunks: string[] = []
      let i = 0
      let k = 0
      setSel([]); setFaded(null)
      try {
        while (i < words.length) {
          const n = chunkSizes[k++ % chunkSizes.length]
          const last = i + n >= words.length
          chunks.push(words.slice(i, i + n).join(' ') + (last ? '' : ' '))
          i += n
          setStream({ id, chunks: [...chunks] })
          await wait(34)
          follow(id)
        }
      } finally {
        if (signal.reason === 'stop' || !signal.aborted) { setDoc(docRef.current.map((b) => (b.id === id ? { ...b, text } : b))); setStream(null) }
      }
    }

    try {
      baseRef.current = docRef.current
      setPhase('thinking'); setAgentOn(false); say('Reading the document')
      const start = pointer()
      if (start) place(ax, ay, start)
      setAgentOn(true)
      const first = endOf('intro')
      if (first && cfg.current.who) { place(ex, ey, { x: first.x + 12, y: first.y + 10 }); collabAnchor.current = 'intro' }
      await wait(700)
      let list = cfg.current.edits
      if (cfg.current.run) list = await cfg.current.run(signal)
      if (!list.length) { setAgentOn(false); setPhase('empty'); say('No changes needed'); return }
      setPhase('editing')

      let done = 0
      for (const e of list) {
        const target = e.type === 'insert' ? e.after : e.id
        colleagueNear(target)
        if (e.type === 'rewrite') {
          say('Rewriting a paragraph')
          const el = blockEls.current.get(e.id)
          if (!el) continue
          const lines = lineRects(el)
          await toAgent({ x: lines[0].x, y: lines[0].y + lines[0].h * 0.7 })
          setSel(lines)
          const lastLine = lines[lines.length - 1]
          await Promise.all([toAgent({ x: lastLine.x + lastLine.w, y: lastLine.y + lastLine.h * 0.7 }), wait(lines.length * 140)])
          markChanged(e.id)
          setFaded(e.id)
          await wait(110)
          await streamInto(e.id, e.text)
          agentAnchor.current = e.id
        } else if (e.type === 'insert') {
          say(e.block.kind === 'heading' ? 'Adding a heading' : 'Adding a paragraph')
          const end = endOf(e.after)
          if (end) await toAgent(end)
          const at = docRef.current.findIndex((b) => b.id === e.after)
          const next = [...docRef.current]
          next.splice(at + 1, 0, { ...e.block, text: '' })
          setDoc(next)
          markChanged(e.block.id)
          await wait(300)
          const p = endOf(e.block.id)
          if (p) await toAgent({ x: p.x - 2, y: p.y })
          await streamInto(e.block.id, e.block.text)
          agentAnchor.current = e.block.id
        } else {
          say('Fixing a typo')
          setFlag({ id: e.id, word: e.from })
          await wait(80)
          const w = wordEl.current
          const o = rootRef.current?.getBoundingClientRect()
          if (w && o) {
            const r = w.getBoundingClientRect()
            await toAgent({ x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height * 0.8 })
            await wait(520)
            setSel([{ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }])
            await wait(240)
          }
          setDoc(docRef.current.map((b) => (b.id === e.id ? { ...b, text: b.text.replace(e.from, e.to) } : b)))
          setFlag(null); setSel([]); setFresh({ id: e.id, word: e.to })
          markChanged(e.id)
          await wait(40)
          const nw = wordEl.current
          if (nw && o) { const r = nw.getBoundingClientRect(); place(ax, ay, { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height * 0.8 }) }
          agentAnchor.current = e.id
        }
        done += 1
        setApplied(done)
        await wait(260)
      }
      setPhase('review')
      const text = `${done} ${done === 1 ? 'edit' : 'edits'} waiting for review`
      setLabel(text)
      announce(text)
    } catch (err) {
      if (signal.aborted) return
      setAgentOn(false); setPhase('error')
      const msg = err instanceof Error && err.message ? err.message : `${cfg.current.agent} did not answer`
      setLabel(msg)
      setLive(`Error. ${msg}`)
    }
  }

  const start = () => {
    ctrlRef.current?.abort('restart')
    autoRef.current?.abort('restart')
    const ctrl = new AbortController()
    ctrlRef.current = ctrl
    setDoc(cfg.current.initial)
    baseRef.current = cfg.current.initial
    resetView()
    setStream(null)
    void play(ctrl.signal)
  }

  const stop = () => {
    ctrlRef.current?.abort('stop')
    setAgentOn(false)
    setPhase('stopped')
    setLabel('Stopped')
    setLive('Stopped')
    setStream(null); setFaded(null); setSel([]); setFlag(null)
  }
  const accept = () => {
    ctrlRef.current?.abort('restart')
    autoRef.current?.abort('restart')
    baseRef.current = docRef.current
    changedRef.current = []; setChanged([]); setFresh(null)
    setAgentOn(false)
    setPhase('accepted'); setLabel('Edits kept')
    setLive(cfg.current.simulated ? 'Edits kept. Simulated, nothing was saved.' : 'Edits kept')
    cfg.current.onAccept?.(docRef.current)
  }
  const undo = () => {
    ctrlRef.current?.abort('restart')
    autoRef.current?.abort('restart')
    const base = cfg.current.initial
    setDoc(base)
    resetView()
    setAgentOn(false)
    setPhase('reverted'); setLabel('Edits discarded')
    setLive(cfg.current.simulated ? 'Edits discarded. Simulated, nothing was saved.' : 'Edits discarded')
    cfg.current.onUndo?.(base)
  }
  const autoAccept = async () => {
    const btn = acceptRef.current
    const o = rootRef.current?.getBoundingClientRect()
    if (!btn || !o) return
    autoRef.current?.abort('restart')
    const ctrl = new AbortController()
    autoRef.current = ctrl
    const b = btn.getBoundingClientRect()
    try {
      if (cfg.current.who) await glide(ex, ey, { x: b.left - o.left + b.width * 0.6, y: b.top - o.top + b.height * 0.5 }, ctrl.signal)
      await sleep(cfg.current.reduced ? 0 : 240, ctrl.signal)
    } catch { return }
    if (phaseRef.current === 'review') accept()
  }

  /* Visibility: playback pauses off screen. */
  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 })
    io.observe(node)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!autoPlay || !visible) return
    start()
    return () => { ctrlRef.current?.abort('restart'); autoRef.current?.abort('restart') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, visible, initialKey])

  useEffect(() => () => { ctrlRef.current?.abort('unmount'); autoRef.current?.abort('unmount') }, [])

  /* Looping demo: the collaborator accepts after a pause, then the document resets. Holds while hovered or focused. */
  useEffect(() => { tick.current = 0 }, [phase])
  const active = looping && !reduced && visible && (phase === 'review' || phase === 'accepted')
  useInterval(() => {
    if (held.current) { tick.current = 0; return }
    tick.current += 200
    const need = (phase === 'review' ? 2800 : 2400) / speed
    if (tick.current < need) return
    tick.current = -1e9
    if (phase === 'review') void autoAccept()
    else start()
  }, active ? 200 : null)

  /* Resting cursors re-anchor when the card resizes or the document changes under them. */
  useLayoutEffect(() => {
    const node = rootRef.current
    if (!node) return
    const anchor = () => {
      if (phaseRef.current === 'thinking' || phaseRef.current === 'editing') return
      const p = endOf(collabAnchor.current)
      if (p && collaborator) place(ex, ey, { x: p.x + 12, y: p.y + 10 })
      const a = agentAnchor.current ? endOf(agentAnchor.current) : null
      if (a && phaseRef.current === 'review') place(ax, ay, a)
    }
    anchor()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(anchor)
    ro.observe(node)
    return () => ro.disconnect()
  }, [endOf, place, ex, ey, ax, ay, collaborator])

  const busy = phase === 'thinking' || phase === 'editing'
  const showBar = (phase === 'review' || phase === 'stopped') && applied > 0
  const color = agent.color
  const rootStyle = { ...(color ? { '--agent': color } : null), ...(collaborator?.color ? { '--collab': collaborator.color } : null) } as CSSProperties
  const collabFirst = collaborator?.name.split(' ')[0] ?? ''
  const collabSrc = collaborator ? collaborator.avatar ?? v2Avatar(collaborator.name) : ''
  const statusText = label || 'Shared document'
  const tone = phase === 'error' ? 'danger' : phase === 'accepted' ? 'success' : undefined
  const markNode = agent.mark ?? <Sparkle size={iconSize.sm} aria-hidden="true" />
  const dur = reduced ? 0 : duration.standard

  const renderText = (b: DocBlock): ReactNode => {
    if (stream?.id === b.id) return stream.chunks.map((c, i) => <span key={i} className={s.chunk}>{c}</span>)
    const mark = flag?.id === b.id ? { word: flag.word, cls: s.typo } : fresh?.id === b.id ? { word: fresh.word, cls: s.fresh } : null
    const at = mark ? b.text.indexOf(mark.word) : -1
    if (mark && at >= 0) return <>{b.text.slice(0, at)}<span ref={(el) => { wordEl.current = el }} className={mark.cls}>{mark.word}</span>{b.text.slice(at + mark.word.length)}</>
    return b.text
  }

  return (
    <div
      ref={rootRef}
      className={cx(s.root, className)}
      data-house=""
      style={rootStyle}
      onPointerEnter={() => { held.current = true }}
      onPointerLeave={() => { held.current = false }}
      onFocusCapture={() => { held.current = true }}
      onBlurCapture={() => { held.current = false }}
    >
      <header className={s.head}>
        <ul className={s.faces} aria-label="Editors">
          <li ref={avatarRef} className={s.agentAvatar} aria-label={agent.name} data-busy={busy || undefined}>{markNode}</li>
          {collaborator && (
            <li className={s.face}><img className={s.collabAvatar} src={collabSrc} alt={collaborator.name} width={32} height={32} /></li>
          )}
        </ul>
        <div className={s.status} data-tone={tone}>
          {phase === 'error' && <CircleAlert size={iconSize.sm} aria-hidden="true" />}
          {phase === 'accepted' && <Check size={iconSize.sm} aria-hidden="true" />}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={statusText} className={s.statusText} initial={{ opacity: 0, y: reduced ? 0 : 10 }} animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : duration.fast, delay: reduced ? 0 : duration.instant, ease: [...easing.enter] } }} exit={{ opacity: 0, y: reduced ? 0 : -10, transition: { duration: reduced ? 0 : duration.instant } }}>{statusText}</motion.span>
          </AnimatePresence>
        </div>
        {busy ? (
          <Button size="sm" variant="ghost" onClick={stop}><Square size={iconSize.xs} aria-hidden="true" />Stop</Button>
        ) : phase === 'idle' && !autoPlay ? (
          <Button size="sm" variant="soft" onClick={start}><PenLine size={iconSize.sm} aria-hidden="true" />Ask {agent.name}</Button>
        ) : phase !== 'idle' ? (
          <Button size="sm" variant="ghost" onClick={start}><RotateCcw size={iconSize.sm} aria-hidden="true" />{phase === 'error' ? 'Retry' : 'Run again'}</Button>
        ) : null}
      </header>

      <div className={s.doc} aria-busy={busy}>
        <AnimatePresence initial={false}>
          {doc.map((b) => (
            <motion.div
              key={b.id}
              className={s.block}
              data-kind={b.kind}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1, transition: { height: { type: 'spring', visualDuration: reduced ? 0 : duration.spring, bounce: 0 }, opacity: { duration: dur, delay: reduced ? 0 : duration.fast } } }}
              exit={{ height: 0, opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}
            >
              {b.kind === 'title' ? (
                <>
                  <span ref={(el) => { if (el) blockEls.current.set(b.id, el); else blockEls.current.delete(b.id) }} className={s.text}>{renderText(b)}</span>
                  {metaText && <p className={s.meta}>{metaText}</p>}
                </>
              ) : (
                <span ref={(el) => { if (el) blockEls.current.set(b.id, el); else blockEls.current.delete(b.id) }} className={s.text} data-faded={faded === b.id}>
                  <span className={changed.includes(b.id) ? s.changed : undefined}>{renderText(b)}</span>
                </span>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className={s.layer} aria-hidden="true">
        {sel.map((r, i) => (
          <motion.div key={`${i}-${r.x}-${r.y}`} className={s.sel} style={{ left: r.x, top: r.y, width: r.w, height: r.h }} initial={{ scaleX: reduced ? 1 : 0 }} animate={{ scaleX: 1 }} transition={{ duration: reduced ? 0 : duration.standard, delay: reduced ? 0 : (i * duration.standard) / speed, ease: [...easing.inOut] }} />
        ))}
      </div>

      {collaborator && (
        <Cursor x={ex} y={ey} on tone="collab" below={{ x: ax, y: ay }}>{collabFirst}</Cursor>
      )}
      <Cursor x={ax} y={ay} on={agentOn} tone="agent">{agent.name}</Cursor>

      <div className={s.dock}>
        <AnimatePresence initial={false}>
          {showBar && (
            <motion.div className={s.bar} role="group" aria-label="Review edits" initial={{ opacity: 0, y: reduced ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : 8, transition: { duration: reduced ? 0 : duration.exit } }} transition={reduced ? { duration: 0 } : transitions.spring}>
              <span className={s.count}>{applied} {applied === 1 ? 'edit' : 'edits'}<span className={s.by}> by {agent.name}</span></span>
              <Button size="sm" variant="ghost" onClick={undo}><Undo2 size={iconSize.sm} aria-hidden="true" />Discard</Button>
              <Button size="sm" ref={acceptRef} onClick={accept}><Check size={iconSize.sm} aria-hidden="true" />Keep edits</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={s.sr} role="status" aria-live="polite">{live}</div>
    </div>
  )
}

export { CollabCursors as AgentCursor }

/** The preview: the sample run with a switch to try a dropped connection. */
export function CollabCursorsDemo(props: CollabCursorsProps) {
  const [mode, setMode] = useState('success')
  const fail = useCallback(
    (signal: AbortSignal) => new Promise<AgentEdit[]>((_, reject) => {
      const id = window.setTimeout(() => reject(new Error('Connection lost. Try again.')), 900)
      signal.addEventListener('abort', () => window.clearTimeout(id), { once: true })
    }),
    [],
  )
  return (
    <div className={s.demo} data-house="">
      <CollabCursors key={mode} {...props} run={mode === 'error' ? fail : props.run} loop={false} />
      <SegmentedControl label="Scenario" value={mode} onValueChange={setMode} options={[{ value: 'success', label: 'Success' }, { value: 'error', label: 'Connection error' }]} />
      <p className={s.sampleNote}>Simulated editing. Nothing is saved.</p>
    </div>
  )
}
