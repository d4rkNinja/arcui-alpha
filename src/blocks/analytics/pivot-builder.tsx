'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Select } from '../../components/inputs/select/select'
import { Switch } from '../../components/inputs/switch/switch'

const facts = [['Europe', 'Web', 'Q1', 40], ['Europe', 'Mobile', 'Q1', 22], ['Asia', 'Web', 'Q1', 31], ['Asia', 'Mobile', 'Q2', 45], ['Europe', 'Web', 'Q2', 52], ['Asia', 'Web', 'Q2', 28]] as const
const dims = [{ value: '0', label: 'Region' }, { value: '1', label: 'Channel' }, { value: '2', label: 'Quarter' }]

export function pivot(rows: number, cols: number, agg: 'sum' | 'count') {
  const rk = [...new Set(facts.map((f) => String(f[rows])))], ck = [...new Set(facts.map((f) => String(f[cols])))]
  const cell = (r: string, c: string) => facts.filter((f) => f[rows] === r && f[cols] === c).reduce((a, f) => a + (agg === 'sum' ? f[3] : 1), 0)
  return { rk, ck, values: rk.map((r) => ck.map((c) => cell(r, c))) }
}

/** Choose dimensions for rows and columns, aggregate, heat shade, swap and export CSV. */
export function PivotBuilder() {
  const [rows, setRows] = useState('0')
  const [cols, setCols] = useState('1')
  const [count, setCount] = useState(false)
  const [csv, setCsv] = useState('')
  const p = pivot(Number(rows), Number(cols), count ? 'count' : 'sum')
  const max = Math.max(...p.values.flat(), 1)
  const grand = p.values.flat().reduce((a, b) => a + b, 0)
  return (
    <Panel title="Pivot">
      <Row wrap><Select label="Rows" value={rows} onValueChange={setRows} options={dims} /><Select label="Columns" value={cols} onValueChange={setCols} options={dims} /><Button variant="secondary" onClick={() => { setRows(cols); setCols(rows) }}>Swap</Button></Row>
      <Switch label="Count records instead of summing" checked={count} onCheckedChange={setCount} />
      <div className={kit.scroll} tabIndex={0} role="region" aria-label="Pivot table">
        <table className={kit.table}>
          <thead><tr><th />{p.ck.map((c) => <th key={c}>{c}</th>)}<th>Total</th></tr></thead>
          <tbody>
            {p.rk.map((r, i) => <motion.tr layout key={r} transition={transitions.layout}><th scope="row">{r}</th>{p.values[i].map((v, j) => <td key={p.ck[j]} style={{ background: `color-mix(in oklab, var(--series-1) ${Math.round((v / max) * 30)}%, transparent)` }}>{v}</td>)}<td>{p.values[i].reduce((a, b) => a + b, 0)}</td></motion.tr>)}
            <tr><th scope="row">Total</th>{p.ck.map((c, j) => <td key={c}>{p.values.reduce((a, v) => a + v[j], 0)}</td>)}<td>{grand}</td></tr>
          </tbody>
        </table>
      </div>
      <Button size="sm" variant="secondary" onClick={() => setCsv([['', ...p.ck].join(','), ...p.rk.map((r, i) => [r, ...p.values[i]].join(','))].join('\n'))}>Export CSV</Button>
      {csv && <pre className={kit.code} tabIndex={0} aria-label="CSV output">{csv}</pre>}
    </Panel>
  )
}
