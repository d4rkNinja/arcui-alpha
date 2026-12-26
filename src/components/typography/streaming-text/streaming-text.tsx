'use client'
import { motion } from 'motion/react'
import { duration } from '../../../design-system/tokens/tokens'
import { useStream } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Text that streams in with a caret; screen readers hear the finished response once. */
export function StreamingText({ text = 'Streaming keeps people oriented while a longer answer is produced. The caret leaves when the response is complete.', replay = true }: { text?: string; replay?: boolean }) {
  const reduced = useReducedMotion()
  const stream = useStream(text, !reduced, 2)
  const shown = reduced ? text : stream.text
  return (
    <Stack>
      <p aria-hidden="true">{shown}{!reduced && !stream.done && <motion.span animate={{ opacity: [1, 0] }} transition={{ duration: duration.ambient / 2, repeat: Infinity }} style={{ display: 'inline-block', width: '0.5ch', height: '1em', background: 'var(--accent)', verticalAlign: 'text-bottom' }} />}</p>
      <span className={kit.srOnly} role="status">{reduced || stream.done ? text : ''}</span>
      {replay && !reduced && <Button size="sm" variant="ghost" onClick={stream.restart}>Replay</Button>}
    </Stack>
  )
}
