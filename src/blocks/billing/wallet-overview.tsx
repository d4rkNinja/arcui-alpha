'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { AnimatedList, Collapse, kit, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { MoneyInput } from '../../components/inputs/money-input/money-input'

/** Balance, recent activity and add or send actions in place. */
export function WalletOverview() {
  const [entries, setEntries] = useState([{ id: 1, label: 'Payout', amount: 1200 }, { id: 2, label: 'Software', amount: -240 }])
  const [mode, setMode] = useState<'add' | 'send' | ''>('')
  const [amount, setAmount] = useState(0)
  const balance = 3200 + entries.reduce((a, e) => a + e.amount, 0)
  const invalid = amount <= 0 || (mode === 'send' && amount > balance)
  const submit = () => { setEntries([{ id: Date.now(), label: mode === 'add' ? 'Top up' : 'Transfer', amount: mode === 'add' ? amount : -amount }, ...entries]); setMode(''); setAmount(0) }
  return (
    <Panel title="Wallet" style={{ maxWidth: 'var(--width-panel)' }}>
      <span className={kit.display} role="status"><AnimatedCounter value={balance} prefix="$" /></span>
      <Row><Button onClick={() => setMode('add')} aria-expanded={mode === 'add'}>Add money</Button><Button variant="secondary" onClick={() => setMode('send')} aria-expanded={mode === 'send'}>Send</Button></Row>
      <Collapse open={!!mode}>
        <div className={kit.stack}>
          <MoneyInput label={mode === 'send' ? 'Amount to send' : 'Amount to add'} onValueChange={(minor: number | null) => setAmount((minor ?? 0) / 100)} />
          {mode === 'send' && amount > balance && <p role="alert" className={kit.danger}>That is more than your balance.</p>}
          <Row><Button size="sm" disabled={invalid} onClick={submit}>Confirm</Button><Button size="sm" variant="ghost" onClick={() => setMode('')}>Cancel</Button></Row>
        </div>
      </Collapse>
      <AnimatedList items={entries} getKey={(e) => e.id} label="Recent activity">
        {(e) => <div className={kit.item}><span className={kit.grow}>{e.label}</span><span className={`${kit.num} ${e.amount > 0 ? kit.success : ''}`}>{money(e.amount)}</span></div>}
      </AnimatedList>
    </Panel>
  )
}
