'use client'
import { FileText, Wallet } from 'lucide-react'
import { Reorder } from 'motion/react'
import { useState } from 'react'
import { Screen, nav } from './screen-kit'
import { money } from '../utilities/cx'
import { kit, Panel, Pill, Row, Swap } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'
import { Dialog, DialogContent, DialogTrigger } from '../components/overlays/dialog/dialog'
import { WalletOverview } from '../blocks/billing/wallet-overview'

type Line = { id: number; what: string; qty: number; rate: number }
type Invoice = { id: string; client: string; status: 'Draft' | 'Sent' | 'Paid'; lines: Line[] }
const seed: Invoice[] = [{ id: 'INV-104', client: 'Northwind', status: 'Draft', lines: [{ id: 1, what: 'Design', qty: 10, rate: 90 }, { id: 2, what: 'Build', qty: 24, rate: 110 }] }, { id: 'INV-103', client: 'Globex', status: 'Sent', lines: [{ id: 3, what: 'Audit', qty: 6, rate: 100 }] }]
export const invoiceTotal = (lines: { qty: number; rate: number }[], tax = 0.1) => lines.reduce((a, l) => a + l.qty * l.rate, 0) * (1 + tax)

function Studio() {
  const [invoices, setInvoices] = useState(seed)
  const [id, setId] = useState(seed[0].id)
  const [history, setHistory] = useState<Invoice[][]>([])
  const inv = invoices.find((i) => i.id === id)!
  const patch = (p: Partial<Invoice>) => { setHistory([...history.slice(-10), invoices]); setInvoices(invoices.map((i) => (i.id === id ? { ...i, ...p } : i))) }
  const line = (lid: number, p: Partial<Line>) => patch({ lines: inv.lines.map((l) => (l.id === lid ? { ...l, ...p } : l)) })
  return (
    <div className={kit.split} style={{ ['--split-b' as string]: '2fr' }}>
      <Panel title="Invoices">{(['Draft', 'Sent', 'Paid'] as const).map((s) => <section key={s} className={kit.stack}><span className={kit.muted}>{s}</span>{invoices.filter((i) => i.status === s).map((i) => <button key={i.id} type="button" className={kit.choice} aria-current={i.id === id} onClick={() => setId(i.id)}><span className={kit.grow}>{i.client}</span><span>{money(invoiceTotal(i.lines))}</span></button>)}</section>)}</Panel>
      <Panel title={`${inv.id} for ${inv.client}`} actions={<Pill tone={inv.status === 'Paid' ? 'success' : inv.status === 'Sent' ? 'accent' : 'neutral'}>{inv.status}</Pill>}>
        <Reorder.Group axis="y" values={inv.lines} onReorder={(lines) => patch({ lines })} className={kit.list}>
          {inv.lines.map((l) => (
            <Reorder.Item key={l.id} value={l} className={`${kit.item} ${kit.wrap}`}>
              <input className={`${kit.input} ${kit.grow}`} aria-label="Description" value={l.what} onChange={(e) => line(l.id, { what: e.target.value })} />
              <input className={kit.input} style={{ width: '5rem' }} type="number" min="0" aria-label={`Quantity for ${l.what}`} value={l.qty} onChange={(e) => line(l.id, { qty: Math.max(0, Number(e.target.value)) })} />
              <input className={kit.input} style={{ width: '6rem' }} type="number" min="0" aria-label={`Rate for ${l.what}`} value={l.rate} onChange={(e) => line(l.id, { rate: Math.max(0, Number(e.target.value)) })} />
              <Button size="sm" variant="ghost" aria-label={`Remove ${l.what}`} onClick={() => patch({ lines: inv.lines.filter((x) => x.id !== l.id) })}>Remove</Button>
            </Reorder.Item>
          ))}
        </Reorder.Group>
        <Row wrap><Button size="sm" variant="secondary" onClick={() => patch({ lines: [...inv.lines, { id: Date.now(), what: 'New item', qty: 1, rate: 0 }] })}>Add line</Button>{history.length > 0 && <Button size="sm" variant="ghost" onClick={() => { setInvoices(history[history.length - 1]); setHistory(history.slice(0, -1)) }}>Undo</Button>}</Row>
        <Row between><span>Total with 10% tax</span><span className={kit.title} role="status"><Swap id={invoiceTotal(inv.lines)}>{money(invoiceTotal(inv.lines), 'USD', 2)}</Swap></span></Row>
        <Row>
          {inv.status === 'Draft' && <Dialog><DialogTrigger asChild><Button>Send invoice</Button></DialogTrigger><DialogContent title={`Send ${inv.id}`} description={`To ${inv.client}. Demo: nothing is emailed.`}><Button onClick={() => patch({ status: 'Sent' })}>Confirm send</Button></DialogContent></Dialog>}
          {inv.status === 'Sent' && <Button onClick={() => patch({ status: 'Paid' })}>Record payment</Button>}
        </Row>
      </Panel>
    </div>
  )
}

/** Invoices grouped by status with in-place editing, sending, payments and undo. */
export function Invoicing() {
  return <Screen brand="Invoices" items={[
    nav('invoices', 'Invoices', <FileText size={16} />, <Studio />),
    nav('balance', 'Balance', <Wallet size={16} />, <WalletOverview />),
  ]} />
}
