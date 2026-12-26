'use client'
import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { fade } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Panel, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const script = [{ cmd: 'npm install', out: ['added 212 packages'] }, { cmd: 'npm test', out: ['✓ 48 tests passed', 'Done in 3.1s'] }]
const commands: Record<string, string[]> = { help: ['Commands: help, date, whoami, clear'], whoami: ['demo-user'], date: ['Demo clock: 09:41'] }

/** A terminal that types a scripted session, then accepts your own commands. */
export function Terminal({ session = script }: { session?: { cmd: string; out: string[] }[] }) {
  const reduced = useReducedMotion()
  const full = session.flatMap((s) => [`$ ${s.cmd}`, ...s.out])
  const [line, setLine] = useState(0)
  const [chars, setChars] = useState(0)
  const [extra, setExtra] = useState<string[] | null>(null)
  const [input, setInput] = useState('')
  const playing = !extra && line < full.length
  useInterval(() => {
    if (!full[line].startsWith('$') || chars >= full[line].length) { setLine(line + 1); setChars(0) } else setChars(chars + 1)
  }, playing && !reduced ? 45 : null)
  const lines = extra ?? (reduced ? full : [...full.slice(0, line), ...(playing ? [full[line].slice(0, chars)] : [])])
  const run = (e: FormEvent) => {
    e.preventDefault()
    const cmd = input.trim()
    if (!cmd) return
    setExtra(cmd === 'clear' ? [] : [...lines, `$ ${cmd}`, ...(commands[cmd] ?? [`${cmd}: command not found`])])
    setInput('')
  }
  return (
    <Panel title="Terminal" actions={<Row><Button size="sm" variant="ghost" onClick={() => { setLine(full.length); setExtra(null) }}>Skip</Button><Button size="sm" variant="ghost" onClick={() => { setExtra(null); setLine(0); setChars(0) }}>Replay</Button></Row>}>
      <div className={kit.code} role="log" aria-label="Terminal output" tabIndex={0} style={{ minHeight: '9rem', maxHeight: 'var(--height-chart)' }}>
        {lines.map((l, i) => <motion.div key={i} {...fade} className={l.startsWith('$') ? kit.accent : undefined}>{l}</motion.div>)}
      </div>
      <form onSubmit={run}><input className={`${kit.input} ${kit.mono}`} aria-label="Command" placeholder="Type help and press Enter" value={input} onChange={(e) => setInput(e.target.value)} /></form>
    </Panel>
  )
}
