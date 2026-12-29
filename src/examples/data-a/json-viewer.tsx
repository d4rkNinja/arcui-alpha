/** Demo scene: reading the payload of one webhook delivery. */
import { Check } from 'lucide-react'
import { Badge } from '../../components/data-display/badge/badge'
import { JsonViewer } from '../../components/data-display/json-viewer/json-viewer'
import s from './json-viewer.module.css'

const delivery = {
  id: 'evt_9Lm4Tq',
  type: 'invoice.paid',
  created: '2026-03-04T10:12:09Z',
  livemode: false,
  data: {
    invoice: { number: 'INV-2041', total: 174000, currency: 'usd', paid: true, discount: null },
    customer: { id: 'cus_48A', name: 'Northwind Labs', email: 'billing@example.com' },
    lines: [
      { description: 'Team plan, 12 seats', amount: 144000 },
      { description: 'Priority support', amount: 24000 },
      { description: 'Extra storage, 500 GB', amount: 6000 },
    ],
  },
  attempts: Array.from({ length: 64 }, (_, i) => ({
    at: `2026-03-04T10:${String(12 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '39' : '09'}Z`,
    status: i === 63 ? 200 : 503,
    ...(i === 41 ? { error: 'Connection reset by the endpoint' } : {}),
  })),
}

export function JsonViewerDemo() {
  return (
    <div className={s.scene}>
      <header className={s.head}>
        <div>
          <h2 className={s.title}>invoice.paid</h2>
          <p className={s.sub}>Sample webhook delivery to /api/webhooks</p>
        </div>
        <Badge size="lg" tone="success" icon={<Check aria-hidden="true" />}>200 after 64 tries</Badge>
      </header>
      <JsonViewer rootName="event" label="Event payload" data={delivery} defaultExpandDepth={1} maxHeight={360} />
    </div>
  )
}
