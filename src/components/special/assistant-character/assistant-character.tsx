'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { transitions, shake } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Row, Stack, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type Mood = 'idle' | 'listening' | 'thinking' | 'writing' | 'done' | 'error'
const moods: Mood[] = ['idle', 'listening', 'thinking', 'writing', 'done', 'error']

/** A small character whose eyes and posture show what the assistant is doing. */
export function AssistantCharacter({ mood }: { mood?: Mood }) {
  const [inner, setInner] = useState<Mood>('idle')
  const m = mood ?? inner
  const reduced = useReducedMotion()
  const eye = { idle: { h: 14, y: 0 }, listening: { h: 18, y: 2 }, thinking: { h: 12, y: -6 }, writing: { h: 8, y: 6 }, done: { h: 4, y: 0 }, error: { h: 10, y: 2 } }[m]
  return (
    <Stack className={kit.center}>
      <motion.svg viewBox="0 0 100 90" width="120" role="img" aria-label={`Assistant is ${m}`} {...(m === 'error' && !reduced ? shake : {})}>
        <motion.g animate={reduced ? {} : { scale: [1, 1.03, 1] }} transition={{ duration: duration.ambient * 2, repeat: Infinity }}>
          <motion.rect x="12" y="14" width="76" height="66" rx="32" fill="var(--accent-subtle)" stroke="var(--accent)" animate={{ rotate: m === 'listening' ? -8 : 0 }} transition={transitions.gesture} />
          {[36, 58].map((x) => <motion.rect key={x} x={x} width="7" rx="3.5" fill="var(--foreground)" initial={false} animate={{ height: eye.h, y: 40 + eye.y }} transition={transitions.press} />)}
        </motion.g>
        {m === 'thinking' && <motion.circle r="4" fill="var(--accent)" animate={reduced ? { cx: 80, cy: 10 } : { cx: [20, 50, 80, 50, 20], cy: [20, 4, 20, 4, 20] }} transition={{ duration: duration.ambient, repeat: Infinity }} />}
      </motion.svg>
      <span role="status" className={kit.muted}><Swap id={m}>{m[0].toUpperCase() + m.slice(1)}</Swap></span>
      {!mood && <Row wrap>{moods.map((x) => <Button key={x} size="sm" variant={x === m ? 'primary' : 'secondary'} onClick={() => setInner(x)}>{x}</Button>)}</Row>}
    </Stack>
  )
}
