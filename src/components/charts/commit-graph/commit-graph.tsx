'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions, draw } from '../../../design-system/motion/presets'
import { kit, Panel, Swap } from '../../kit/kit'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

const commits = [{ id: 'a1', lane: 0, msg: 'Initial scaffold' }, { id: 'b2', lane: 0, msg: 'Add tokens' }, { id: 'c3', lane: 1, msg: 'feat: charts' }, { id: 'd4', lane: 1, msg: 'feat: tooltips' }, { id: 'e5', lane: 0, msg: 'fix: focus order' }]

/** See how merge, rebase and squash reshape the same branch. */
export function CommitGraph() {
  const [mode, setMode] = useState('branch')
  const [hover, setHover] = useState('')
  const shown = mode === 'squash' ? [commits[0], commits[1], commits[4], { id: 'f6', lane: 0, msg: 'feat: charts and tooltips (squashed)' }] : mode === 'rebase' ? [commits[0], commits[1], commits[4], { ...commits[2], lane: 0 }, { ...commits[3], lane: 0 }] : mode === 'merge' ? [...commits, { id: 'm7', lane: 0, msg: 'Merge branch charts' }] : commits
  const pos = shown.map((c, i) => ({ ...c, x: 20 + i * 52, y: 30 + c.lane * 40 }))
  const links = pos.slice(1).map((c, i) => {
    const parent = c.lane === 1 ? pos[i] : [...pos.slice(0, i + 1)].reverse().find((p) => p.lane === 0)!
    return { from: parent, to: c }
  })
  if (mode === 'merge') links.push({ from: pos[3], to: pos[pos.length - 1] })
  return (
    <Panel title="Branch history">
      <SegmentedControl label="Strategy" value={mode} onValueChange={setMode} options={['branch', 'merge', 'rebase', 'squash'].map((v) => ({ value: v, label: v }))} />
      <svg viewBox="0 0 320 100" width="100%" role="group" aria-label="Commit graph">
        {links.map(({ from, to }) => <motion.path key={`${mode}-${from.id}-${to.id}`} fill="none" stroke={to.lane || from.lane ? 'var(--series-2)' : 'var(--series-1)'} strokeWidth="2" d={`M${from.x} ${from.y} C ${from.x + 26} ${from.y}, ${to.x - 26} ${to.y}, ${to.x} ${to.y}`} {...draw} />)}
        {pos.map((c) => <motion.circle key={c.id} tabIndex={0} role="img" aria-label={`${c.id}: ${c.msg}`} r="6" fill="var(--surface)" stroke={c.lane ? 'var(--series-2)' : 'var(--series-1)'} strokeWidth="3" initial={false} animate={{ cx: c.x, cy: c.y }} transition={transitions.layout} onPointerEnter={() => setHover(c.id)} onFocus={() => setHover(c.id)} />)}
      </svg>
      <p role="status" className={kit.mono}><Swap id={hover}>{shown.find((c) => c.id === hover)?.msg ?? 'Hover or focus a commit'}</Swap></p>
    </Panel>
  )
}
