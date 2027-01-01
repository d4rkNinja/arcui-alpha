import { animate, motion, useMotionValue } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/actions/button/button'
import { Slider } from '../components/inputs/slider/slider'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { spring } from '../design-system/tokens/tokens'
import { transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { Reveal, WordReveal } from './reveal'
import s from './landing.module.css'

type Spec = { stiffness: number; damping: number; mass: number }

/** Motion takes a visual duration and a bounce. The physical form is the same spring written as stiffness and damping. */
const physical = ({ visualDuration, bounce }: { visualDuration: number; bounce: number }): Spec => {
  const root = (2 * Math.PI) / (visualDuration * 1.2)
  return { stiffness: Math.round(root * root), damping: Math.round(2 * (1 - bounce) * root * 10) / 10, mass: 1 }
}
const asSpec = (value: (typeof spring)[keyof typeof spring]): Spec =>
  'stiffness' in value ? { stiffness: value.stiffness, damping: value.damping, mass: 'mass' in value ? value.mass : 1 } : physical(value as { visualDuration: number; bounce: number })

const presetNames = ['snappy', 'smooth', 'playful', 'glide', 'collapse'] as const
const presets = Object.fromEntries(presetNames.map((n) => [n, asSpec(spring[n])])) as Record<(typeof presetNames)[number], Spec>

/** Integrates x'' = (-k(x-1) - c x') / m from rest toward 1 and reports the curve, overshoot and settle time. */
function simulate({ stiffness, damping, mass }: Spec) {
  const dt = 1 / 240
  let x = 0, v = 0, t = 0, peak = 0, settle = 0
  const points: [number, number][] = []
  while (t < 1.6) {
    const a = (-stiffness * (x - 1) - damping * v) / mass
    v += a * dt
    x += v * dt
    t += dt
    peak = Math.max(peak, x)
    if (Math.abs(x - 1) > 0.01 || Math.abs(v) > 0.05) settle = t
    if (points.length === 0 || Math.round(t / dt) % 4 === 0) points.push([t, x])
  }
  return { points, overshoot: Math.max(0, (peak - 1) * 100), settle: settle >= 1.59 ? null : settle }
}

const W = 320, H = 120, TOP = 14, BASE = 96, MAXX = 1.6
const toPath = (points: [number, number][]) => {
  const top = Math.max(1.25, ...points.map((p) => p[1]))
  return points.map(([t, x], i) => `${i ? 'L' : 'M'}${((t / MAXX) * W).toFixed(1)} ${(BASE - (x / top) * (BASE - TOP)).toFixed(1)}`).join('')
}
const levelY = (points: [number, number][]) => BASE - (1 / Math.max(1.25, ...points.map((p) => p[1]))) * (BASE - TOP)

const principles = [
  ['Ask if it should move', 'No animation on keyboard shortcuts or things used hundreds of times a day. Every animation names a purpose.'],
  ['Arrive soft, settle sharp', 'Surfaces enter a few pixels low with a small blur and sharpen as they land. They leave faster than they came.'],
  ['Springs for anything interruptible', 'A spring keeps its velocity when the target changes, so a reversal mid-move still feels continuous.'],
  ['Reduced motion is a branch', 'Every preset has a version that fades or jumps. The OS setting and the theme switch both turn it on.'],
] as const

export function MotionSection() {
  const reduced = useReducedMotion()
  const [spec, setSpec] = useState<Spec>(presets.smooth)
  const [name, setName] = useState<string>('smooth')
  const [end, setEnd] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const sim = useMemo(() => simulate(spec), [spec])

  // Re-run the move after the person stops changing a value.
  useEffect(() => {
    const node = track.current
    if (!node) return
    const max = Math.max(0, node.clientWidth - 40)
    const target = end ? max : 0
    if (reduced) { x.set(target); return }
    const controls = animate(x, target, { type: 'spring', ...spec })
    return () => controls.stop()
  }, [end, spec, reduced, x])
  useEffect(() => {
    if (reduced) return
    const id = window.setTimeout(() => setEnd((v) => !v), 350)
    return () => window.clearTimeout(id)
    // Only parameter changes trigger a replay.
  }, [spec.stiffness, spec.damping, spec.mass, reduced])

  const set = (patch: Partial<Spec>) => { setName('custom'); setSpec((prev) => ({ ...prev, ...patch })) }
  const options = [...presetNames.map((n) => ({ value: n, label: n })), ...(name === 'custom' ? [{ value: 'custom', label: 'custom' }] : [])]

  return (
    <section id="motion" className={s.section} aria-labelledby="motion-title">
      <header className={s.head}>
        <h2 id="motion-title" className={s.h2} tabIndex={-1}><WordReveal text="Motion that explains, tuned in the open" /></h2>
        <Reveal as="p" className={s.sub} index={1}>The springs below are the ones the library uses. Pick one, then change stiffness, damping and mass to see how the curve and the movement respond.</Reveal>
      </header>
      <Reveal className={s.tuner} index={1}>
        <div className={s.tunerColumn}>
          <div className={s.tunerStage}>
            <div ref={track} className={s.track}>
              <motion.span className={s.ball} style={{ x }} aria-hidden />
            </div>
            <Button size="sm" variant="secondary" onClick={() => setEnd((v) => !v)}>Move</Button>
          </div>
          <svg className={s.curve} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Step response. Overshoot ${sim.overshoot.toFixed(0)} percent. ${sim.settle ? `Settles in ${(sim.settle * 1000).toFixed(0)} milliseconds.` : 'Does not settle within 1.6 seconds.'}`} preserveAspectRatio="none">
            <line x1="0" x2={W} y1={levelY(sim.points)} y2={levelY(sim.points)} className={s.curveTarget} vectorEffect="non-scaling-stroke" />
            {/* Every simulation has the same number of samples, so the curve can morph from one spring to the next. */}
            <motion.path initial={false} animate={{ d: toPath(sim.points) }} transition={reduced ? { duration: 0 } : transitions.layout} className={s.curveLine} fill="none" vectorEffect="non-scaling-stroke" />
          </svg>
          <dl className={s.readout}>
            <div><dt>Overshoot</dt><dd>{sim.overshoot.toFixed(0)}%</dd></div>
            <div><dt>Settles in</dt><dd>{sim.settle ? `${(sim.settle * 1000).toFixed(0)} ms` : 'over 1.6 s'}</dd></div>
          </dl>
        </div>
        <div className={s.tunerColumn}>
          <SegmentedControl label="Spring preset" options={options} value={name} onValueChange={(v) => { if (v in presets) { setName(v); setSpec(presets[v as keyof typeof presets]) } }} overflow="scroll" />
          <div className={s.sliders}>
            <Slider label="Stiffness" min={50} max={2000} step={10} value={spec.stiffness} onValueChange={(v) => set({ stiffness: v })} />
            <Slider label="Damping" min={4} max={120} step={1} value={Math.round(spec.damping)} onValueChange={(v) => set({ damping: v })} />
            <Slider label="Mass" min={0.3} max={3} step={0.1} value={spec.mass} onValueChange={(v) => set({ mass: Math.round(v * 10) / 10 })} format={(v) => v.toFixed(1)} />
          </div>
        </div>
      </Reveal>
      <ol className={s.principles}>
        {principles.map(([title, text], i) => (
          <Reveal as="li" key={title} index={i}>
            <h3 className={s.h4}>{title}</h3>
            <p>{text}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}
