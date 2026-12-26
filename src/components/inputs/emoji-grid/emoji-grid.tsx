'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Panel } from '../../kit/kit'
import SegmentedControl from '../segmented-control/segmented-control'

const groups: Record<string, [string, string][]> = {
  Faces: [['😀', 'grinning'], ['😄', 'smile'], ['😉', 'wink'], ['🥲', 'touched'], ['😎', 'cool'], ['🤔', 'thinking'], ['😴', 'sleeping'], ['🥳', 'party']],
  Hands: [['👍', 'thumbs up'], ['👎', 'thumbs down'], ['👏', 'clap'], ['🙌', 'raised hands'], ['🤝', 'handshake'], ['✌️', 'peace'], ['👋', 'wave'], ['💪', 'strong']],
  Objects: [['🚀', 'rocket'], ['🔥', 'fire'], ['✨', 'sparkles'], ['🎯', 'target'], ['📌', 'pin'], ['💡', 'idea'], ['✅', 'done'], ['🐛', 'bug']],
}

/** Searchable emoji grid with arrow key movement and a recently used row. */
export function EmojiGrid({ onSelect }: { onSelect?: (emoji: string) => void }) {
  const [group, setGroup] = useState('Faces')
  const [query, setQuery] = useState('')
  const [recent, setRecent] = useState<[string, string][]>([])
  const list = query ? Object.values(groups).flat().filter(([, n]) => n.includes(query.toLowerCase())) : groups[group]
  const pick = (e: [string, string]) => {
    setRecent((r) => [e, ...r.filter((x) => x[0] !== e[0])].slice(0, 6))
    onSelect?.(e[0])
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[e.key]
    if (!step) return
    e.preventDefault()
    const all = [...e.currentTarget.querySelectorAll('button')]
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]?.focus()
  }
  const cell = (entry: [string, string]) => (
    <motion.button key={entry[0]} layout type="button" className={kit.choice} aria-label={entry[1]} whileHover={{ scale: 1.15 }} whileTap={{ scale: 0.9 }} transition={transitions.press} onClick={() => pick(entry)} style={{ justifyContent: 'center' }}>
      <span aria-hidden="true">{entry[0]}</span>
    </motion.button>
  )
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 'var(--space-2)' }
  return (
    <Panel style={{ maxWidth: 'var(--width-popover)' }}>
      <input className={kit.input} type="search" aria-label="Search emoji" placeholder="Search emoji" value={query} onChange={(e) => setQuery(e.target.value)} />
      {!query && <SegmentedControl label="Category" fullWidth options={Object.keys(groups).map((g) => ({ value: g, label: g }))} value={group} onValueChange={setGroup} />}
      <div style={grid} onKeyDown={onKey} role="group" aria-label={query ? 'Search results' : group}>{list.map(cell)}</div>
      {list.length === 0 && <p className={kit.muted} role="status">No emoji match “{query}”.</p>}
      {recent.length > 0 && (<><p className={`${kit.muted} ${kit.small}`}>Recent</p><div style={grid} role="group" aria-label="Recently used">{recent.map(cell)}</div></>)}
    </Panel>
  )
}
