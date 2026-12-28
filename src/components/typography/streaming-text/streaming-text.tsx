'use client'
import { motion } from 'motion/react'
import { Ship } from 'lucide-react'
import { useState } from 'react'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useStream } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { cx } from '../../../utilities/cx'
import s from './streaming-text.module.css'

/** Text that streams in with a caret; screen readers hear the finished response once. */
export function StreamingText({ text = 'Streaming keeps people oriented while a longer answer is produced. The caret leaves when the response is complete.', replay = true, className }: {
  /** The full response. It is revealed a few characters at a time. */
  text?: string
  /** Shows a small Replay button that streams the response again. */
  replay?: boolean
  /** Class on the text block. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const stream = useStream(text, !reduced, 2)
  const shown = reduced ? text : stream.text
  return (
    <Stack>
      <p aria-hidden="true" className={cx(s.text, className)}>
        {shown}
        {!reduced && !stream.done && <motion.span className={s.caret} animate={{ opacity: [1, 0] }} transition={{ duration: duration.ambient / 2, repeat: Infinity }} />}
      </p>
      <span className={kit.srOnly} role="status">{reduced || stream.done ? text : ''}</span>
      {replay && !reduced && <Button className={s.replay} size="sm" variant="ghost" onClick={stream.restart}>Replay</Button>}
    </Stack>
  )
}

const crossing = [
  {
    id: 'last',
    chip: 'Last ferry',
    question: 'When does the last ferry leave?',
    answer: 'The last ferry leaves the harbour at 23:20, seven days a week. The boat before it is at 22:40, and both tie up overnight at the north pier, so the ramp stays lit until the last foot passenger is ashore.',
  },
  {
    id: 'bikes',
    chip: 'Bicycles',
    question: 'Can I bring a bicycle on board?',
    answer: 'Yes, bicycles travel free on every sailing. Crews ask you to use the racks on the lower deck and to board with the first whistle, so loading stays on time for the cars behind you.',
  },
  {
    id: 'weather',
    chip: 'Rough weather',
    question: 'What happens in rough weather?',
    answer: 'When the harbourmaster raises a gale warning, the small boats stay in and the larger vessels run the crossing instead. Boarding slows down, so the desk asks travellers to check the notice board before they set out.',
  },
]

/** The reference state: a ferry desk window. The answer to the chosen question streams into the card, and picking another question streams its answer instead. */
export function StreamingTextDemo() {
  const [asked, setAsked] = useState(crossing[0].id)
  const current = crossing.find((c) => c.id === asked) ?? crossing[0]
  return (
    <div data-house="" className={s.demo}>
      <section className={s.frame} aria-label="Harbour ferry desk">
        <header className={s.frameHead}>
          <span className={s.mark}><Ship size={iconSize.sm} aria-hidden="true" /></span>
          <span className={s.frameTitle}>Harbour ferry desk</span>
          <span className={s.frameMeta}>Notice board</span>
        </header>
        <div className={s.body}>
          <h2 className={s.question}>{current.question}</h2>
          <StreamingText key={current.id} text={current.answer} />
        </div>
        <footer className={s.foot}>
          <span className={s.footLabel}>Ask about</span>
          {crossing.map((c) => (
            <button key={c.id} type="button" className={s.chip} aria-pressed={asked === c.id} onClick={() => setAsked(c.id)}>{c.chip}</button>
          ))}
        </footer>
      </section>
      <p className={s.note}>Sample assistant. Replies are simulated, nothing is sent.</p>
    </div>
  )
}
