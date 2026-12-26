'use client'
import { motion } from 'motion/react'
import { Mic, Square, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { AnimatedList, kit, Panel, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Record, review and keep takes. The level meter is simulated unless you pass real levels. */
export function AudioRecorder({ getLevel, onSend }: { getLevel?: () => number; onSend?: (seconds: number) => void }) {
  const [recording, setRecording] = useState(false)
  const [levels, setLevels] = useState<number[]>([])
  const [takes, setTakes] = useState<{ id: number; seconds: number; sent: boolean }[]>([])
  const reduced = useReducedMotion()
  useInterval(() => setLevels((l) => [...l, getLevel?.() ?? 0.2 + 0.8 * Math.abs(Math.sin(l.length * 1.7) * Math.cos(l.length * 0.43))]), recording ? 120 : null)
  const seconds = Math.round(levels.length * 0.12)
  const stop = () => {
    setRecording(false)
    setTakes((t) => [...t, { id: t.length + 1, seconds: Math.max(1, seconds), sent: false }])
    setLevels([])
  }
  return (
    <Panel title="Voice note">
      <Row>
        <Button iconOnly variant={recording ? 'danger' : 'primary'} aria-label={recording ? 'Stop recording' : 'Start recording'} onClick={recording ? stop : () => setRecording(true)}>
          {recording ? <Square size={16} /> : <Mic size={16} />}
        </Button>
        <div aria-hidden="true" className={kit.grow} style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--space-1)', height: 'var(--space-12)', overflow: 'hidden' }}>
          {levels.slice(-40).map((v, i) => (
            <motion.span key={levels.length - 40 + i} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={transitions.press} style={{ width: 'var(--space-1)', flex: 'none', height: `${v * 100}%`, borderRadius: 'var(--radius-pill)', background: 'var(--accent)' }} />
          ))}
        </div>
        <span className={kit.num} role="timer" aria-label="Recording length">{seconds}s</span>
      </Row>
      <AnimatedList items={takes} getKey={(t) => t.id} label="Takes">
        {(t) => (
          <div className={kit.item}>
            <span className={kit.grow}>Take {t.id}, {t.seconds}s</span>
            <Button size="sm" variant="secondary" disabled={t.sent} onClick={() => { setTakes(takes.map((x) => (x.id === t.id ? { ...x, sent: true } : x))); onSend?.(t.seconds) }}>{t.sent ? 'Sent' : 'Send'}</Button>
            <Button size="sm" iconOnly variant="ghost" aria-label={`Delete take ${t.id}`} onClick={() => setTakes(takes.filter((x) => x.id !== t.id))}><Trash2 size={14} /></Button>
          </div>
        )}
      </AnimatedList>
    </Panel>
  )
}
