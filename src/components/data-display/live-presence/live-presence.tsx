'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { pop, transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { Initials, kit, Row, Swap } from '../../kit/kit'
import { Tooltip } from '../../overlays/tooltip/tooltip'

const everyone = ['Ana Ruiz', 'Marc Bell', 'Ines Okafor', 'Theo Park', 'Lena Weiss', 'Sam Idris', 'Kai Mori']

/** Avatars of who is here now. Joins and leaves animate and the stack reflows. */
export function LivePresence({ people, limit = 4, simulate = true }: { people?: string[]; limit?: number; simulate?: boolean }) {
  const [sim, setSim] = useState(everyone.slice(0, 3))
  useInterval(() => setSim((s) => (s.length >= everyone.length ? everyone.slice(0, 2) : everyone.slice(0, s.length + 1))), simulate && !people ? 2600 : null)
  const here = people ?? sim
  const extra = here.length - limit
  return (
    <Row>
      <ul className={kit.row} style={{ listStyle: 'none', margin: 0, padding: 0, gap: 0 }} aria-label="People here">
        <AnimatePresence initial={false}>
          {here.slice(0, limit).map((name, i) => (
            <motion.li key={name} layout {...pop} transition={transitions.layout} style={{ marginInlineStart: i ? 'calc(var(--space-2) * -1)' : 0 }}>
              <Tooltip content={name}>
                <span tabIndex={0} role="img" aria-label={name} style={{ display: 'inline-block', borderRadius: '50%', outline: 'calc(var(--border-width) * 2) solid var(--surface)', background: 'var(--surface)' }}>
                  <Initials name={name} />
                </span>
              </Tooltip>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <span className={kit.muted} role="status"><Swap id={here.length}>{extra > 0 ? `+${extra} more, ` : ''}{here.length} online</Swap></span>
    </Row>
  )
}
