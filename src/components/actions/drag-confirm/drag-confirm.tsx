'use client'
import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react'
import { ArrowRight, Check } from 'lucide-react'
import { useRef } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useAsyncAction } from '../../../hooks/use-timers'
import { kit, Spinner, Swap } from '../../kit/kit'

/** Drag the thumb to the end to confirm. Enter or Space confirms for keyboard users. */
export function DragConfirm({ label = 'Slide to send payment', doneLabel = 'Payment sent', onConfirm }: { label?: string; doneLabel?: string; onConfirm?: () => Promise<unknown> }) {
  const action = useAsyncAction(onConfirm)
  const track = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const fill = useTransform(x, (v) => `calc(${v}px + var(--control-height-lg))`)
  const idle = action.state === 'idle' || action.state === 'error'
  const end = (_: unknown, info: PanInfo) => {
    const max = (track.current?.offsetWidth ?? 240) - 48
    if (idle && info.offset.x > max * 0.75) { animate(x, max, transitions.spring); void action.run() }
    else animate(x, 0, transitions.spring)
  }
  return (
    <div ref={track} style={{ position: 'relative', maxWidth: 'var(--width-popover)', height: 'var(--control-height-lg)', borderRadius: 'var(--radius-pill)', background: 'var(--surface-muted)', overflow: 'hidden' }}>
      <motion.div aria-hidden="true" style={{ position: 'absolute', insetBlock: 0, left: 0, width: fill, background: 'var(--accent-subtle)', borderRadius: 'inherit' }} />
      <span className={kit.secondary} style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }} role="status">
        <Swap id={action.state}>{action.state === 'done' ? doneLabel : action.state === 'error' ? 'Failed. Slide to retry' : action.state === 'pending' ? 'Working' : label}</Swap>
      </span>
      <motion.button type="button" aria-label={label} disabled={!idle} drag={idle ? 'x' : false} dragConstraints={track} dragElastic={0.05} dragMomentum={false} onDragEnd={end} onClick={(e) => { if (e.detail === 0 && idle) void action.run() }} style={{ x, position: 'absolute', left: 0, top: 0, width: 'var(--control-height-lg)', height: 'var(--control-height-lg)', borderRadius: '50%', border: 0, background: 'var(--accent)', color: 'var(--accent-foreground)', display: 'grid', placeItems: 'center', cursor: 'grab', touchAction: 'none' }}>
        {action.state === 'pending' ? <Spinner /> : action.state === 'done' ? <Check size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
      </motion.button>
    </div>
  )
}
