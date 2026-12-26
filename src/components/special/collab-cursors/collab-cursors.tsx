'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval, useStream } from '../../../hooks/use-timers'
import { kit, Panel, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const peers = [{ name: 'Assistant', color: 'var(--series-2)', path: [[10, 20], [55, 45], [40, 62]] }, { name: 'Ana', color: 'var(--series-4)', path: [[70, 15], [30, 30], [75, 70]] }]

/** A shared document where labelled cursors move and an edit streams in, pending review. */
export function CollabCursors({ paragraph = 'The launch moves to Thursday.', suggestion = 'The launch moves to Thursday at 10:00, after the final accessibility pass.' }: { paragraph?: string; suggestion?: string }) {
  const [t, setT] = useState(0)
  const [verdict, setVerdict] = useState<'pending' | 'accepted' | 'undone'>('pending')
  useInterval(() => setT(t + 1), t < 6 ? 1200 : null)
  const edit = useStream(suggestion, t >= 1, 2)
  return (
    <Panel title="Shared document">
      <div className={kit.tile} style={{ position: 'relative', minHeight: '10rem' }}>
        <p style={{ background: verdict === 'pending' && t >= 1 ? 'var(--accent-subtle)' : undefined }}>
          <Swap id={verdict}>{verdict === 'undone' ? paragraph : verdict === 'accepted' ? suggestion : t >= 1 ? edit.text || paragraph : paragraph}</Swap>
        </p>
        {peers.map((p) => {
          const [x, y] = p.path[t % p.path.length]
          return (
            <motion.span key={p.name} aria-hidden="true" animate={{ left: `${x}%`, top: `${y}%` }} transition={transitions.gesture} style={{ position: 'absolute', pointerEvents: 'none', display: 'flex', flexDirection: 'column' }}>
              <svg width="12" height="16" viewBox="0 0 12 16"><path d="M0 0l12 9H6l-3 7z" fill={p.color} /></svg>
              <span className={kit.pill} style={{ borderColor: p.color }}>{p.name}</span>
            </motion.span>
          )
        })}
      </div>
      <Row>
        <Button size="sm" disabled={verdict !== 'pending'} onClick={() => setVerdict('accepted')}>Accept edit</Button>
        <Button size="sm" variant="secondary" onClick={() => { setVerdict(verdict === 'pending' ? 'undone' : 'pending') }}>{verdict === 'pending' ? 'Reject' : 'Review again'}</Button>
      </Row>
    </Panel>
  )
}
