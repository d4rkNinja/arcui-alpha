'use client'
import { useState, type FormEvent } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { AnimatedList, kit, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const phases = ['Parsing', 'Chunking', 'Embedding', 'Indexed']
const chunks = [{ text: 'Refunds are issued within 5 business days.', source: 'policy.md' }, { text: 'Teams can add seats at any time.', source: 'billing.md' }, { text: 'Export is available as CSV or JSON.', source: 'data.md' }]
export const rank = (query: string) => {
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2)
  return chunks.map((c) => ({ ...c, matched: words.filter((w) => c.text.toLowerCase().includes(w)) })).filter((c) => c.matched.length).sort((a, b) => b.matched.length - a.matched.length)
}

/** Add sources, watch them index, then test which chunks a question retrieves and why. */
export function KnowledgeBase() {
  const [sources, setSources] = useState([{ name: 'policy.md', phase: 3 }])
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  useInterval(() => setSources((s) => s.map((x) => (x.phase < 3 ? { ...x, phase: x.phase + 1 } : x))), sources.some((s) => s.phase < 3) ? 700 : null)
  const results = rank(query)
  return (
    <Panel title="Knowledge base">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (name.trim() && !sources.some((s) => s.name === name.trim())) { setSources([...sources, { name: name.trim(), phase: 0 }]); setName('') } }}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Source name or URL" placeholder="Add a file or URL" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit">Add source</Button></Row></form>
      <AnimatedList items={sources} getKey={(s) => s.name} label="Sources">{(s) => <div className={kit.item}><span className={`${kit.grow} ${kit.truncate}`}>{s.name}</span><Pill tone={s.phase === 3 ? 'success' : 'accent'}><Swap id={s.phase}>{phases[s.phase]}</Swap></Pill></div>}</AnimatedList>
      <input className={kit.input} type="search" aria-label="Test a question" placeholder="Test a question, e.g. when are refunds issued" value={query} onChange={(e) => setQuery(e.target.value)} />
      <AnimatedList items={results} getKey={(r) => r.source} label="Retrieved chunks">{(r) => <div className={kit.tile}><span>{r.text}</span><Row wrap><Pill>{r.source}</Pill><span className={kit.muted}>matched: {r.matched.join(', ')}</span></Row></div>}</AnimatedList>
      {query && !results.length && <p className={kit.muted} role="status">No chunk matches.</p>}
    </Panel>
  )
}
