'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Stack } from '../../kit/kit'

const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']

/** On-screen keycaps that depress for clicks and for matching physical keys. */
export function VirtualKeyboard({ onChange }: { onChange?: (text: string) => void }) {
  const [text, setText] = useState('')
  const [down, setDown] = useState('')
  const set = (next: string) => { setText(next); onChange?.(next) }
  const onKey = (e: KeyboardEvent) => setDown(e.key.toLowerCase())
  const cap = (k: string, label: string, run: () => void, grow = 1) => (
    <motion.button key={label} type="button" aria-label={label} className={kit.choice} onClick={run} animate={{ y: down === k ? 3 : 0, scale: down === k ? 0.94 : 1 }} whileTap={{ y: 3, scale: 0.94 }} transition={transitions.press} style={{ flex: grow, justifyContent: 'center', padding: 0, minHeight: 'var(--control-height-md)', boxShadow: down === k ? 'none' : '0 var(--space-1) 0 var(--border)' }}>
      {label}
    </motion.button>
  )
  return (
    <Stack>
      <input className={kit.input} aria-label="Typed text" value={text} onChange={(e) => set(e.target.value)} onKeyDown={onKey} onKeyUp={() => setDown('')} placeholder="Type here or use the keys" />
      {rows.map((r) => <div key={r} style={{ display: 'flex', gap: 'var(--space-1)' }}>{[...r].map((c) => cap(c, c, () => set(text + c)))}</div>)}
      <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
        {cap(' ', 'space', () => set(text + ' '), 4)}
        {cap('backspace', 'delete', () => set(text.slice(0, -1)))}
      </div>
    </Stack>
  )
}
