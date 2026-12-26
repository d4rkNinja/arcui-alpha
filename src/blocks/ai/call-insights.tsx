'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Meter, Panel, Pill, Row, Step, Swap } from '../../components/kit/kit'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'

const moments = [{ at: 18, type: 'Pricing', quote: 'What does it cost for fifty seats?' }, { at: 46, type: 'Competitor', quote: 'We are also looking at another vendor.' }, { at: 72, type: 'Objection', quote: 'Security review takes us a month.' }]
const next = ['Send the security pack', 'Share a fifty seat quote', 'Book a technical session']

/** Talk time, flagged moments, a summary and next steps that lower deal risk. Sample call. */
export function CallInsights() {
  const [at, setAt] = useState(0)
  const [done, setDone] = useState<string[]>([])
  const risk = 70 - done.length * 15
  return (
    <Panel title="Discovery call" actions={<Pill tone={risk > 40 ? 'warning' : 'success'}>Risk <Swap id={risk}>{risk}%</Swap></Pill>}>
      <Row><span style={{ width: '6rem' }}>You</span><Meter label="Your talk time" value={42} /><span>42%</span></Row>
      <Row><span style={{ width: '6rem' }}>Customer</span><Meter label="Customer talk time" value={58} tone="success" /><span>58%</span></Row>
      <div style={{ position: 'relative', height: 'var(--space-10)', background: 'var(--surface-muted)', borderRadius: 'var(--radius-pill)' }}>
        {moments.map((m, i) => <motion.button key={m.type} type="button" aria-label={`${m.type} at ${m.at} percent`} aria-pressed={at === i} onClick={() => setAt(i)} animate={{ scale: at === i ? 1.3 : 1 }} transition={transitions.gesture} style={{ position: 'absolute', left: `${m.at}%`, top: 'var(--space-2)', width: 'var(--space-6)', height: 'var(--space-6)', border: 0, borderRadius: '50%', background: `var(--series-${i + 1})`, cursor: 'pointer' }} />)}
      </div>
      <Step id={at}><blockquote className={kit.tile} style={{ margin: 0 }}><Pill tone="accent">{moments[at].type}</Pill> “{moments[at].quote}”</blockquote></Step>
      <p className={kit.secondary}>Summary: interested at fifty seats, needs a security review before buying.</p>
      {next.map((n) => <Checkbox key={n} label={n} checked={done.includes(n)} onCheckedChange={(v) => setDone(v === true ? [...done, n] : done.filter((x) => x !== n))} />)}
    </Panel>
  )
}
