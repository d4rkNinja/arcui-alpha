'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Grid, Pill, Row, Stack } from '../../components/kit/kit'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Slider } from '../../components/inputs/slider/slider'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'

const plans = [{ name: 'Starter', per: 6, max: 5 }, { name: 'Team', per: 14, max: 25 }, { name: 'Business', per: 26, max: 100 }]

/** A seat slider and billing toggle drive plan prices; the recommendation moves to the best fit. */
export function PricingCalculator() {
  const [seats, setSeats] = useState(8)
  const [yearly, setYearly] = useState(true)
  const [chosen, setChosen] = useState('')
  const best = plans.find((p) => seats <= p.max)!.name
  return (
    <Stack>
      <Slider label="Seats" min={1} max={100} value={seats} onValueChange={setSeats} />
      <Switch label="Bill yearly (2 months free)" checked={yearly} onCheckedChange={setYearly} />
      <Grid min="10rem">
        {plans.map((p) => (
          <div key={p.name} className={kit.panel} style={{ position: 'relative' }}>
            {best === p.name && <motion.span layoutId="recommended" transition={transitions.layout} aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 'var(--radius-panel)', boxShadow: 'inset 0 0 0 2px var(--accent)', pointerEvents: 'none' }} />}
            <Row between><h3 className={kit.heading}>{p.name}</h3>{best === p.name && <Pill tone="accent">Recommended</Pill>}</Row>
            <span className={kit.title}><AnimatedCounter value={Math.round(p.per * seats * (yearly ? 10 / 12 : 1))} prefix="$" /></span>
            <span className={kit.muted}>per month, up to {p.max} seats</span>
            <Button variant={best === p.name ? 'primary' : 'secondary'} disabled={seats > p.max} aria-pressed={chosen === p.name} onClick={() => setChosen(p.name)}>{chosen === p.name ? 'Selected' : `Choose ${p.name}`}</Button>
          </div>
        ))}
      </Grid>
    </Stack>
  )
}
