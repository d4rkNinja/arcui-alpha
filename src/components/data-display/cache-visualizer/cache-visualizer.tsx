'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { money } from '../../../utilities/cx'
import { AnimatedList, kit, Panel, Pill, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Shows why a shared prompt prefix is cheaper the second time. Illustrative prices. */
export function CacheVisualizer({ prefixTokens = 12000, pricePerMillion = 3, cachedDiscount = 0.9 }: { prefixTokens?: number; pricePerMillion?: number; cachedDiscount?: number }) {
  const [requests, setRequests] = useState([1])
  const full = (prefixTokens * pricePerMillion) / 1e6
  const saved = (requests.length - 1) * full * cachedDiscount
  return (
    <Panel title="Prompt caching" description={<Swap id={saved}>Saved {money(saved, 'USD', 3)} so far</Swap>} actions={<Button size="sm" onClick={() => setRequests([...requests, requests.length + 1])} disabled={requests.length >= 6}>Send request</Button>}>
      <AnimatedList items={requests} getKey={(r) => r} label="Requests">
        {(r) => (
          <div className={kit.item}>
            <span className={kit.num}>#{r}</span>
            <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={transitions.chart} style={{ flex: 3, height: 'var(--space-3)', transformOrigin: 'left', borderRadius: 'var(--space-1)', background: r === 1 ? 'var(--series-3)' : 'var(--series-4)' }} />
            <span aria-hidden="true" style={{ flex: 1, height: 'var(--space-3)', borderRadius: 'var(--space-1)', background: 'var(--series-1)' }} />
            <Pill tone={r === 1 ? 'warning' : 'success'}>{r === 1 ? 'Written' : 'Read'}</Pill>
          </div>
        )}
      </AnimatedList>
      <Button size="sm" variant="ghost" onClick={() => setRequests([1])}>Reset</Button>
    </Panel>
  )
}
