'use client'
import { CandlestickChart as CandleIcon, ListOrdered } from 'lucide-react'
import { Reorder } from 'motion/react'
import { useState } from 'react'
import { Screen, nav } from './screen-kit'
import { money, seeded } from '../utilities/cx'
import { useInterval } from '../hooks/use-timers'
import { kit, Panel, Pill, Row, Swap } from '../components/kit/kit'
import { CandlestickChart } from '../components/charts/candlestick-chart/candlestick-chart'
import { RecordTable } from '../components/data-display/record-table/record-table'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { NumberField } from '../components/inputs/number-field/number-field'
import { Button } from '../components/actions/button/button'

const symbols = ['ALFA', 'BRVO', 'CHRL', 'DLTA']

function Trade() {
  const [watch, setWatch] = useState(symbols)
  const [symbol, setSymbol] = useState(symbols[0])
  const [side, setSide] = useState('buy')
  const [qty, setQty] = useState(10)
  const [tick, setTick] = useState(0)
  const [orders, setOrders] = useState<{ id: string; symbol: string; side: string; qty: number; price: string }[]>([])
  useInterval(() => setTick(tick + 1), 1500)
  const price = (s: string) => Math.round((100 + symbols.indexOf(s) * 23 + seeded(tick + symbols.indexOf(s) + 2)() * 4) * 100) / 100
  return (
    <div className={kit.split} style={{ ['--split-a' as string]: '3fr' }}>
      <div className={kit.stack}>
        <Panel title={`${symbol} (sample)`} description={<Swap id={price(symbol)}>{money(price(symbol), 'USD', 2)}</Swap>}><CandlestickChart title={`${symbol} price`} /></Panel>
        <Panel title="Orders"><RecordTable key={orders.length} label="Orders" searchable={false} empty="No orders yet." rows={orders} columns={[{ key: 'symbol', label: 'Symbol' }, { key: 'side', label: 'Side' }, { key: 'qty', label: 'Quantity' }, { key: 'price', label: 'Price' }]} /></Panel>
      </div>
      <div className={kit.stack}>
        <Panel title="Order ticket" description="Paper trading only">
          <SegmentedControl label="Side" value={side} onValueChange={setSide} options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
          <NumberField label="Quantity" min={1} max={1000} value={qty} onValueChange={setQty} />
          <span>Estimated {money(price(symbol) * qty, 'USD', 2)}</span>
          <Button onClick={() => setOrders([{ id: String(orders.length + 1), symbol, side, qty, price: money(price(symbol), 'USD', 2) }, ...orders])}>Place {side} order</Button>
        </Panel>
        <Panel title="Watchlist">
          <Reorder.Group axis="y" values={watch} onReorder={setWatch} className={kit.list}>{watch.map((s) => <Reorder.Item key={s} value={s} className={kit.item}><button type="button" className={`${kit.bare} ${kit.grow}`} aria-current={s === symbol} onClick={() => setSymbol(s)}>{s}</button><Pill tone={price(s) > 101 + symbols.indexOf(s) * 23 ? 'success' : 'danger'}>{money(price(s), 'USD', 2)}</Pill></Reorder.Item>)}</Reorder.Group>
        </Panel>
      </div>
    </div>
  )
}

/** A paper-trading terminal with candles, a ticket, watchlist and order history. */
export function MarketTerminal() {
  return <Screen brand="Markets (demo)" items={[
    nav('trade', 'Trade', <CandleIcon size={16} />, <Trade />),
    nav('positions', 'Positions', <ListOrdered size={16} />, <Panel title="Positions"><Row><span>Sample portfolio</span></Row><RecordTable label="Positions" rows={[{ id: '1', symbol: 'ALFA', shares: 40, value: '$4,080' }, { id: '2', symbol: 'CHRL', shares: 12, value: '$1,770' }]} columns={[{ key: 'symbol', label: 'Symbol' }, { key: 'shares', label: 'Shares' }, { key: 'value', label: 'Value' }]} /></Panel>),
  ]} />
}
