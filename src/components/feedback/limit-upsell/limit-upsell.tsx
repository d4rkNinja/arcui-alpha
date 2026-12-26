'use client'
import { useState } from 'react'
import { kit, Mark, Meter, Panel, Row, Step, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'

/** Shown when a limit is reached: usage, price, unlocks, then success, in one stable card. */
export function LimitUpsell({ used = 50, limit = 50, unit = 'exports', monthly = 19, yearly = 15, unlocks = ['500 exports a month', 'Scheduled reports', 'Priority support'], onUpgrade }: { used?: number; limit?: number; unit?: string; monthly?: number; yearly?: number; unlocks?: string[]; onUpgrade?: (billing: string) => void }) {
  const [annual, setAnnual] = useState(true)
  const [state, setState] = useState<'offer' | 'done' | 'later'>('offer')
  return (
    <Panel style={{ maxWidth: 'var(--width-panel)', minHeight: '18rem' }}>
      <Step id={state}>
        {state === 'offer' && (
          <>
            <h3 className={kit.heading}>You used all your {unit}</h3>
            <Meter label={`${used} of ${limit} ${unit}`} value={used} max={limit} tone="warning" />
            <Row between><span className={kit.title}><Swap id={String(annual)}>${annual ? yearly : monthly}</Swap><span className={kit.muted}> per month</span></span><Switch label="Yearly" checked={annual} onCheckedChange={setAnnual} /></Row>
            <ul className={kit.list}>{unlocks.map((u) => <li key={u} className={kit.row}><Mark size="var(--icon-md)" />{u}</li>)}</ul>
            <Row><Button onClick={() => { setState('done'); onUpgrade?.(annual ? 'yearly' : 'monthly') }}>Upgrade</Button><Button variant="ghost" onClick={() => setState('later')}>Maybe later</Button></Row>
          </>
        )}
        {state === 'done' && <><Row><Mark /><h3 className={kit.heading}>You are upgraded</h3></Row><Meter label={`${used} of ${limit * 10} ${unit}`} value={used} max={limit * 10} tone="success" /><p className={kit.muted}>{used} of {limit * 10} {unit} used.</p></>}
        {state === 'later' && <><p>Your {unit} reset next month.</p><Button variant="secondary" onClick={() => setState('offer')}>See the offer again</Button></>}
      </Step>
    </Panel>
  )
}
