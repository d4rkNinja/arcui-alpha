'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useInterval, useStream } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Panel, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'
const order: Phase[] = ['listening', 'thinking', 'speaking']
const lines: Record<Phase, string> = { idle: 'Start a session to talk.', listening: 'What is left before the release?', thinking: '', speaking: 'Two checks are open: the changelog and the accessibility pass.' }

/** A voice mode surface with listening, thinking and speaking states and a live transcript. */
export function VoiceSession({ autoAdvance = true }: { autoAdvance?: boolean }) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [muted, setMuted] = useState(false)
  const reduced = useReducedMotion()
  const transcript = useStream(lines[phase], phase !== 'idle')
  useInterval(() => setPhase((p) => order[(order.indexOf(p) + 1) % order.length]), autoAdvance && phase !== 'idle' && !muted ? 3200 : null)
  const amp = phase === 'speaking' ? 1.18 : phase === 'listening' ? 1.1 : 1.03
  return (
    <Panel title="Voice" className={kit.center}>
      <div aria-hidden="true" style={{ display: 'grid', placeItems: 'center', height: 'var(--space-24)', alignSelf: 'center' }}>
        <motion.span style={{ width: 'var(--space-16)', height: 'var(--space-16)', borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 0 var(--space-2) var(--accent-subtle)' }} animate={reduced || phase === 'idle' || muted ? { scale: 1 } : { scale: [1, amp, 1], borderRadius: phase === 'thinking' ? ['50%', '40%', '50%'] : '50%' }} transition={{ duration: duration.ambient, ease: easing.inOut, repeat: reduced || phase === 'idle' || muted ? 0 : Infinity }} />
      </div>
      <p className={kit.heading} role="status" style={{ textAlign: 'center' }}><Swap id={muted ? 'muted' : phase}>{muted ? 'Muted' : phase[0].toUpperCase() + phase.slice(1)}</Swap></p>
      <p className={kit.secondary} aria-live="polite" style={{ textAlign: 'center', minHeight: 'var(--space-10)' }}>{transcript.text}</p>
      <Row className={kit.center}>
        {phase === 'idle' ? <Button onClick={() => setPhase('listening')}>Start session</Button> : (
          <>
            <Button variant="secondary" aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? 'Unmute' : 'Mute'}</Button>
            <Button variant="danger" onClick={() => { setPhase('idle'); setMuted(false) }}>End</Button>
          </>
        )}
      </Row>
    </Panel>
  )
}
