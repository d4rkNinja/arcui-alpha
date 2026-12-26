'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Moon, Volume2, Wifi, BellOff } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { pop, transitions } from '../../../design-system/motion/presets'
import { kit, Panel, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Slider } from '../../inputs/slider/slider'

const toggles: [string, ReactNode, string[]][] = [
  ['Network', <Wifi size={18} />, ['Office', 'Guest', 'Hotspot']],
  ['Focus', <Moon size={18} />, ['30 minutes', '1 hour', 'Until tomorrow']],
  ['Mute alerts', <BellOff size={18} />, ['Mentions only', 'Everything']],
]

/** Tiles that toggle in place or open into their options. */
export function QuickSettings() {
  const [on, setOn] = useState<Record<string, boolean>>({ Network: true })
  const [detail, setDetail] = useState<string | null>(null)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [volume, setVolume] = useState(60)
  const current = toggles.find((t) => t[0] === detail)
  return (
    <Panel title="Quick settings" style={{ maxWidth: 'var(--width-panel)' }}>
      <AnimatePresence mode="popLayout" initial={false}>
        {current ? (
          <motion.div key="detail" className={kit.stack} {...pop}>
            <Row between><span className={kit.heading}>{current[0]}</span><Button size="sm" variant="ghost" onClick={() => setDetail(null)}>Back</Button></Row>
            {current[2].map((o) => (
              <button key={o} type="button" className={kit.choice} aria-pressed={picked[current[0]] === o} onClick={() => { setPicked({ ...picked, [current[0]]: o }); setOn({ ...on, [current[0]]: true }) }}>{o}</button>
            ))}
          </motion.div>
        ) : (
          <motion.div key="grid" className={kit.grid} style={{ ['--grid-min' as string]: '8rem' }} {...pop}>
            {toggles.map(([name, icon]) => (
              <div key={name} className={kit.stack}>
                <motion.button type="button" className={kit.choice} aria-pressed={!!on[name]} onClick={() => setOn({ ...on, [name]: !on[name] })} whileTap={{ scale: 0.96 }} transition={transitions.press}>
                  <span aria-hidden="true">{icon}</span>
                  <span>{name}<span className={`${kit.muted} ${kit.small}`} style={{ display: 'block' }}><Swap id={String(!!on[name]) + picked[name]}>{on[name] ? picked[name] ?? 'On' : 'Off'}</Swap></span></span>
                </motion.button>
                <Button size="sm" variant="ghost" aria-label={`${name} options`} onClick={() => setDetail(name)}>Options</Button>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <Slider label="Volume" value={volume} onValueChange={setVolume} start={<Volume2 size={16} aria-hidden="true" />} format={(v) => `${v}%`} />
    </Panel>
  )
}
