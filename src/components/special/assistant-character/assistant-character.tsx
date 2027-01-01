'use client'
import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { sproutArt } from './assistant-character-art'
import s from './assistant-character.module.css'

export type MascotStatus = 'idle' | 'listening' | 'thinking' | 'writing' | 'done' | 'error'
/** Kept for existing imports. */
export type Mood = MascotStatus
const order: MascotStatus[] = ['idle', 'listening', 'thinking', 'writing', 'done', 'error']

export type AssistantCharacterProps = {
  /** What the helper is doing. Leave unset to play through every state on a loop. */
  status?: MascotStatus
  /** Alias of status, kept for existing usage. */
  mood?: MascotStatus
  /** Width and height in px. Below 56 a compact drawing takes over. */
  size?: number
  /** Body color from the theme. */
  tone?: 'accent' | 'ink' | 'soft'
  /** Any CSS color for the body. Overrides tone. */
  color?: string
  /** Any CSS color for the eyes and brows. */
  eyeColor?: string
  /** Eyes follow the pointer over the character (true), anywhere on the page ("page") or never (false). */
  followPointer?: boolean | 'page'
  /** Show the state extras: sound ripples, thought dots and sparkles. */
  companion?: boolean
  /** Show the soft shadow and the line it writes. Drawn only at 56px and up. */
  ground?: boolean
  /** Freeze on the current frame. */
  paused?: boolean
  /** Used in the accessible label, for example "Sprout, thinking". */
  name?: string
  /** Overrides the whole accessible label. */
  label?: string
  /** Announce status changes in a polite live region. */
  announce?: boolean
  /** Called when the self playing loop moves to the next state. */
  onStatusChange?: (status: MascotStatus) => void
  /** Class on the root span. Set --mascot-body, --mascot-eye, --mascot-shade or --mascot-ground to restyle. */
  className?: string
  /** Inline style on the root span. */
  style?: CSSProperties
}

const clamp = (v: number) => Math.max(-1, Math.min(1, v))

/** A small sprout that shows what the assistant is doing: it breathes, listens, thinks, writes, blooms and wilts. */
export function AssistantCharacter({
  status: statusProp, mood, size = 96, tone = 'accent', color, eyeColor, followPointer = true, companion = true, ground = true, paused = false, name = 'Sprout', label, announce = false, onStatusChange, className, style,
}: AssistantCharacterProps) {
  const reduced = useReducedMotion()
  const given = statusProp ?? mood
  const [auto, setAuto] = useState<MascotStatus>('idle')
  const status = given ?? auto
  const [visible, setVisible] = useState(true)
  const rootRef = useRef<HTMLSpanElement>(null)
  const gazeRef = useRef<SVGGElement>(null)
  const compact = size < 56
  const showGround = ground && !compact
  const still = paused || !visible

  useInterval(() => {
    const next = order[(order.indexOf(auto) + 1) % order.length]
    setAuto(next)
    onStatusChange?.(next)
  }, given === undefined && !still && !reduced ? 3200 : null)

  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])

  /* Pointer following: mouse only, never under reduced motion. Written straight to the eyes, without a render. */
  useEffect(() => {
    if (!followPointer || reduced || paused) return
    const node = rootRef.current
    const eyes = gazeRef.current
    if (!node || !eyes) return
    const aim = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = node.getBoundingClientRect()
      const reach = followPointer === 'page' ? Math.max(window.innerWidth, 400) / 2 : Math.max(r.width, 80)
      eyes.style.translate = `${(clamp((e.clientX - r.left - r.width / 2) / reach) * 5).toFixed(2)}px ${(clamp((e.clientY - r.top - r.height / 2) / reach) * 4).toFixed(2)}px`
    }
    const rest = () => { eyes.style.translate = '' }
    const target: Window | HTMLElement = followPointer === 'page' ? window : node
    const leaver: Document | HTMLElement = followPointer === 'page' ? document : node
    target.addEventListener('pointermove', aim as EventListener)
    leaver.addEventListener('pointerleave', rest)
    return () => { target.removeEventListener('pointermove', aim as EventListener); leaver.removeEventListener('pointerleave', rest); rest() }
  }, [followPointer, reduced, paused])

  const rootStyle = {
    width: size,
    height: size,
    ...(color ? { '--mascot-body': color, '--mascot-shade': sproutArt.shadeMix, '--mascot-eye': eyeColor ?? sproutArt.eyeMix } : eyeColor ? { '--mascot-eye': eyeColor } : null),
    ...style,
  } as CSSProperties
  const [left, right] = sproutArt.eyes

  return (
    <span ref={rootRef} data-house="" className={cx(s.root, className)} data-tone={tone} data-status={status} data-paused={still || undefined} data-compact={compact || undefined} style={rootStyle} role="img" aria-label={label ?? `${name}, ${status}`}>
      <svg className={s.svg} viewBox={compact ? '14 14 92 100' : '0 0 120 120'} aria-hidden="true" focusable="false">
        {showGround && <g transform="translate(60 113)"><ellipse className={s.shadow} rx="34" ry="3.5" /></g>}
        {companion && !compact && (
          <g className={s.ripples}>
            <path d="M11 66Q5 76 11 86" /><path d="M4 60Q-6 76 4 92" />
            <path d="M109 66Q115 76 109 86" /><path d="M116 60Q126 76 116 92" />
          </g>
        )}
        <g transform="translate(60 110)">
          <g className={s.lean}>
            <g className={s.breathe}>
              <g transform="translate(-60 -110)">
                <g transform="translate(60 37)">
                  <g className={s.shoot}>
                    <path className={s.stem} d={sproutArt.stem} />
                    <g transform="translate(0 -12)">
                      <g className={s.leaves}>
                        <g className={s.leafLeft}><path d={sproutArt.leaf} transform="scale(-1 1)" /></g>
                        <g className={s.leafRight}><path d={sproutArt.leaf} /></g>
                      </g>
                      <g className={s.bloom}>
                        {sproutArt.petals.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="6" />)}
                        <circle className={s.heart} r="4.5" />
                      </g>
                    </g>
                  </g>
                </g>
                <path className={s.body} d={sproutArt.body} />
                <path className={s.under} d={sproutArt.shade} />
                <g ref={gazeRef} className={s.gaze}>
                  <g className={s.look}>
                    <g transform="translate(0 73)">
                      <g className={s.blink}>
                        <rect className={s.eye} x={left - 4.5} y="-10" width="9" height="20" rx="4.5" />
                        <rect className={s.eye} x={right - 4.5} y="-10" width="9" height="20" rx="4.5" />
                      </g>
                    </g>
                    <g className={s.happy}>
                      <path d={`M${left - 7} 76Q${left} 65 ${left + 7} 76`} />
                      <path d={`M${right - 7} 76Q${right} 65 ${right + 7} 76`} />
                    </g>
                    <g className={s.brows}>
                      <path d={`M${left - 8} 61L${left + 5} 56`} />
                      <path d={`M${right + 8} 61L${right - 5} 56`} />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>
        {companion && (
          <>
            <g className={s.dots}><circle cx="90" cy="36" r="3" /><circle cx="100" cy="27" r="4" /><circle cx="112" cy="16" r="5" /></g>
            <g className={s.sparks}>
              <g transform="translate(20 36)"><path d={sproutArt.star} /></g>
              <g transform="translate(103 30)"><path d={sproutArt.star} /></g>
            </g>
          </>
        )}
        {showGround && <path className={s.ink} d="M34 118H86" pathLength={1} />}
      </svg>
      {announce && <span className={s.sr} role="status" aria-live="polite">{`${name} is ${status}`}</span>}
    </span>
  )
}

const notes: Record<MascotStatus, { label: string; note: string }> = {
  idle: { label: 'Idle', note: 'Ready when you are' },
  listening: { label: 'Listening', note: 'Listening to your question' },
  thinking: { label: 'Thinking', note: 'Looking through 3 documents' },
  writing: { label: 'Writing', note: 'Writing a reply' },
  done: { label: 'Done', note: 'Reply ready' },
  error: { label: 'Error', note: 'The reply did not go through' },
}

/** The preview: the character large, the same state at reply header size, and one row of states. The loop stops when you pick one. */
export function AssistantCharacterDemo(props: AssistantCharacterProps) {
  const reduced = useReducedMotion()
  const [status, setStatus] = useState<MascotStatus>('idle')
  const [playing, setPlaying] = useState(true)
  useInterval(() => setStatus((cur) => order[(order.indexOf(cur) + 1) % order.length]), playing && !reduced ? 3200 : null)
  const shown = props.status ?? status
  return (
    <div className={s.demo} data-house="">
      <div className={s.stage}>
        <AssistantCharacter size={192} followPointer="page" {...props} status={shown} />
        <p className={s.note} role="status">
          <AssistantCharacter size={28} status={shown} followPointer={false} label="Reply avatar" />
          <span>{notes[shown].note}</span>
        </p>
      </div>
      <div className={s.controls}>
        <SegmentedControl overflow="scroll" label="Assistant state" value={shown} onValueChange={(v) => { setStatus(v as MascotStatus); setPlaying(false) }} options={order.map((value) => ({ value, label: notes[value].label }))} />
        <Button variant="ghost" size="sm" iconOnly aria-label={playing ? 'Pause the state loop' : 'Play the state loop'} onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause size={iconSize.sm} aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
        </Button>
      </div>
    </div>
  )
}
