'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Mic, X } from 'lucide-react'
import { useState } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { pop, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useStream } from '../../../hooks/use-timers'
import { kit, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** A composer whose mic becomes a recording pill; words stream in and can be inserted or discarded. The transcript is simulated. */
export function VoiceInput({ transcript = 'Summarise the open issues for this sprint', onInsert }: { transcript?: string; onInsert?: (text: string) => void }) {
  const [value, setValue] = useState('')
  const [recording, setRecording] = useState(false)
  const reduced = useReducedMotion()
  const stream = useStream(transcript, recording, 2, 80)
  const finish = (keep: boolean) => {
    if (keep) { const next = [value, stream.text].filter(Boolean).join(' '); setValue(next); onInsert?.(next) }
    setRecording(false)
    stream.restart()
  }
  return (
    <div className={kit.panel} style={{ gap: 'var(--space-2)', padding: 'var(--space-3)' }}>
      <textarea className={kit.input} aria-label="Message" placeholder="Type or dictate" value={recording ? [value, stream.text].filter(Boolean).join(' ') : value} readOnly={recording} onChange={(e) => setValue(e.target.value)} />
      <Row className={kit.between}>
        <AnimatePresence mode="popLayout" initial={false}>
          {recording ? (
            <motion.div key="rec" className={kit.row} {...pop} style={{ padding: 'var(--space-1) var(--space-2)', borderRadius: 'var(--radius-pill)', background: 'var(--accent-subtle)' }}>
              <Button size="sm" iconOnly variant="ghost" aria-label="Discard dictation" onClick={() => finish(false)}><X size={14} /></Button>
              <span aria-hidden="true" className={kit.row} style={{ gap: 'var(--space-1)', height: 'var(--space-8)' }}>
                {Array.from({ length: 12 }, (_, i) => <motion.span key={i} style={{ width: '2px', height: '100%', background: 'var(--accent)' }} animate={{ scaleY: reduced ? 0.5 : [0.2, 0.4 + ((i * 7) % 6) / 10, 0.2] }} transition={{ duration: duration.ambient / 2, repeat: reduced ? 0 : Infinity, delay: i * 0.05 }} />)}
              </span>
              <span role="status">Listening</span>
              <Button size="sm" iconOnly aria-label="Insert dictation" onClick={() => finish(true)}><Check size={14} /></Button>
            </motion.div>
          ) : (
            <motion.span key="mic" {...pop} transition={transitions.press}><Button iconOnly variant="secondary" aria-label="Start dictation" onClick={() => setRecording(true)}><Mic size={16} /></Button></motion.span>
          )}
        </AnimatePresence>
      </Row>
    </div>
  )
}
