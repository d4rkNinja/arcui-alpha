'use client'
import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useStream } from '../../../hooks/use-timers'
import { Collapse, kit, Panel, Row, Step } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

const data = [{ k: 'North', v: 420 }, { k: 'South', v: 310 }, { k: 'East', v: 515 }, { k: 'West', v: 270 }]
const sql = 'SELECT region, SUM(amount) AS revenue\nFROM orders\nWHERE quarter = 3\nGROUP BY region;'

/** Ask a question, see the query stream, then read the result as bars or a table. Fixed demo data. */
export function QueryChart({ question = 'Revenue by region last quarter', rows = data, query = sql }: { question?: string; rows?: { k: string; v: number }[]; query?: string }) {
  const [asked, setAsked] = useState(false)
  const [show, setShow] = useState(false)
  const [view, setView] = useState('bars')
  const [text, setText] = useState(question)
  const stream = useStream(query, asked, 4)
  const max = Math.max(...rows.map((r) => r.v), 1)
  const top = [...rows].sort((a, b) => b.v - a.v)[0]
  return (
    <Panel title="Ask your data">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); setAsked(true); setShow(true); stream.restart() }}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Question" value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit">Ask</Button></Row></form>
      {asked && <Button size="sm" variant="ghost" aria-expanded={show} onClick={() => setShow(!show)}>{show ? 'Hide query' : 'Show query'}</Button>}
      <Collapse open={show}><pre className={kit.code} tabIndex={0} aria-label="Generated query">{stream.text}</pre></Collapse>
      {asked && stream.done && (
        <Step id={view}>
          <SegmentedControl label="Result view" value={view} onValueChange={setView} options={[{ value: 'bars', label: 'Bars' }, { value: 'table', label: 'Table' }]} />
          {view === 'bars' ? (
            <div role="img" aria-label={rows.map((r) => `${r.k} ${r.v}`).join(', ')} className={kit.stack}>
              {rows.map((r) => <Row key={r.k}><span style={{ width: '4rem' }}>{r.k}</span><span className={`${kit.grow} ${kit.meter}`}><motion.span className={kit.meterFill} initial={{ scaleX: 0 }} animate={{ scaleX: r.v / max }} transition={transitions.chart} /></span><span className={kit.num}>{r.v}</span></Row>)}
            </div>
          ) : (
            <table className={kit.table}><thead><tr><th>Region</th><th>Revenue</th></tr></thead><tbody>{rows.map((r) => <tr key={r.k}><td>{r.k}</td><td>{r.v}</td></tr>)}</tbody></table>
          )}
          <p role="status">{top.k} leads with {top.v}.</p>
        </Step>
      )}
    </Panel>
  )
}
