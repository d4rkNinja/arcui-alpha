'use client'
import { motion } from 'motion/react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { Collapse, kit, Mark, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Thumbs up or down on a reply, with optional reasons before sending. */
export function AnswerRating({ reasons = ['Inaccurate', 'Too long', 'Missed the point', 'Unsafe'], onSubmit }: { reasons?: string[]; onSubmit?: (r: { vote: string; reasons: string[] }) => void }) {
  const [vote, setVote] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [sent, setSent] = useState(false)
  const choose = (v: string) => { setVote(vote === v ? '' : v); setSent(false); setPicked([]) }
  return (
    <Stack>
      <Row>
        {([['up', ThumbsUp, 'Good answer'], ['down', ThumbsDown, 'Bad answer']] as const).map(([v, Icon, label]) => (
          <Button key={v} iconOnly variant={vote === v ? 'primary' : 'secondary'} aria-label={label} aria-pressed={vote === v} onClick={() => choose(v)}>
            <motion.span animate={{ scale: vote === v ? 1.2 : 1, rotate: vote === v ? (v === 'up' ? -12 : 12) : 0 }} transition={transitions.gesture} style={{ display: 'inline-flex' }}><Icon size={16} /></motion.span>
          </Button>
        ))}
        {sent && <Row><Mark /><span role="status">Thanks for the feedback</span></Row>}
      </Row>
      <Collapse open={!!vote && !sent}>
        <Stack>
          {vote === 'down' && <Row wrap role="group" aria-label="Reasons">{reasons.map((r) => <Button key={r} size="sm" variant={picked.includes(r) ? 'primary' : 'secondary'} aria-pressed={picked.includes(r)} onClick={() => setPicked(picked.includes(r) ? picked.filter((x) => x !== r) : [...picked, r])}>{r}</Button>)}</Row>}
          <input className={kit.input} aria-label="Optional note" placeholder={vote === 'up' ? 'What was useful?' : 'What should it have said?'} />
          <Row><Button size="sm" onClick={() => { setSent(true); onSubmit?.({ vote, reasons: picked }) }}>Send feedback</Button></Row>
        </Stack>
      </Collapse>
    </Stack>
  )
}
