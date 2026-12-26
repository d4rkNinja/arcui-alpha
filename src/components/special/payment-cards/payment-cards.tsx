'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { money } from '../../../utilities/cx'
import { AnimatedList, kit, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type PayCard = { id: string; name: string; last4: string; balance: number; activity: { label: string; amount: number }[] }
const sample: PayCard[] = [
  { id: 'ops', name: 'Operations', last4: '4821', balance: 12480, activity: [{ label: 'Hosting', amount: -420 }, { label: 'Refund', amount: 60 }] },
  { id: 'travel', name: 'Travel', last4: '0937', balance: 3120, activity: [{ label: 'Rail tickets', amount: -188 }, { label: 'Hotel', amount: -540 }] },
  { id: 'team', name: 'Team', last4: '7714', balance: 860, activity: [{ label: 'Lunch', amount: -74 }] },
]

/** A stacked deck of payment cards. Choosing one raises it and shows its activity. */
export function PaymentCards({ cards = sample }: { cards?: PayCard[] }) {
  const [active, setActive] = useState<string | null>(null)
  const card = cards.find((c) => c.id === active)
  return (
    <Stack>
      <div role="group" aria-label="Cards" style={{ display: 'flex', flexDirection: 'column' }}>
        {cards.map((c, i) => (
          <motion.button key={c.id} type="button" className={kit.panel} aria-pressed={active === c.id} onClick={() => setActive(active === c.id ? null : c.id)} animate={{ y: active === c.id ? -8 : 0 }} whileHover={{ y: -6 }} transition={transitions.layout} style={{ position: 'relative', zIndex: i, marginTop: i ? 'calc(var(--space-6) * -1)' : 0, borderColor: active === c.id ? 'var(--accent)' : undefined, textAlign: 'start', cursor: 'pointer' }}>
            <Row between>
              <span>{c.name}</span>
              <span className={kit.mono}>•••• {c.last4}</span>
            </Row>
            <span className={kit.title}>{money(c.balance)}</span>
          </motion.button>
        ))}
      </div>
      {card ? (
        <AnimatedList items={card.activity} getKey={(a) => card.id + a.label} label={`${card.name} activity`}>
          {(a) => (
            <div className={kit.item}>
              <span className={kit.grow}>{a.label}</span>
              <span className={`${kit.num} ${a.amount > 0 ? kit.success : ''}`}>{money(a.amount)}</span>
            </div>
          )}
        </AnimatedList>
      ) : (
        <p className={kit.muted}>Choose a card to see activity.</p>
      )}
      {card && <Button variant="secondary" size="sm" onClick={() => setActive(null)}>Close card</Button>}
    </Stack>
  )
}
