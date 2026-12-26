'use client'
import { useState } from 'react'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Button } from '../../components/actions/button/button'
import { JsonViewer } from '../../components/data-display/json-viewer/json-viewer'

const start = [{ id: 'evt_103', type: 'order.paid', code: 200 }, { id: 'evt_102', type: 'order.created', code: 500 }, { id: 'evt_101', type: 'user.invited', code: 200 }]

/** Delivery history with payload inspection and retries that update the success rate. */
export function WebhookConsole() {
  const [rows, setRows] = useState(start)
  const [open, setOpen] = useState('')
  const rate = Math.round((rows.filter((r) => r.code < 300).length / rows.length) * 100)
  return (
    <Panel title="Webhook deliveries" actions={<Pill tone={rate === 100 ? 'success' : 'warning'}><AnimatedCounter value={rate} suffix="% delivered" /></Pill>}>
      <AnimatedList items={rows} getKey={(r) => r.id} label="Deliveries">
        {(r) => (
          <div>
            <Row>
              <button type="button" className={`${kit.choice} ${kit.grow}`} aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? '' : r.id)}><Pill tone={r.code < 300 ? 'success' : 'danger'}>{r.code}</Pill><span className={kit.grow}>{r.type}</span><span className={kit.mono}>{r.id}</span></button>
              {r.code >= 300 && <Button size="sm" aria-label={`Retry ${r.id}`} onClick={() => setRows(rows.map((x) => (x.id === r.id ? { ...x, code: 200 } : x)))}>Retry</Button>}
            </Row>
            <Collapse open={open === r.id}><JsonViewer data={{ id: r.id, type: r.type, data: { amount: 4200, currency: 'usd' } }} /></Collapse>
          </div>
        )}
      </AnimatedList>
    </Panel>
  )
}
