'use client'
import { useState, type KeyboardEvent } from 'react'
import { useStream } from '../../hooks/use-timers'
import { AnimatedList, Collapse, kit, Panel, Pill } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const index = [{ group: 'Docs', title: 'Theming tokens' }, { group: 'Docs', title: 'Installing components' }, { group: 'Customers', title: 'Northwind' }, { group: 'Issues', title: 'Token contrast in dark mode' }, { group: 'Issues', title: 'Install fails on Windows' }]

/** Grouped instant results, with Tab streaming a short cited answer on top. */
export function SmartSearch() {
  const [query, setQuery] = useState('')
  const [asked, setAsked] = useState(false)
  const hits = query ? index.filter((i) => i.title.toLowerCase().includes(query.toLowerCase())) : []
  const answer = useStream(asked ? `Found ${hits.length} related item${hits.length === 1 ? '' : 's'}. Start with ${hits[0]?.title ?? 'the docs'} [1].` : '', asked)
  const key = (e: KeyboardEvent) => { if (e.key === 'Tab' && !e.shiftKey && hits.length && !asked) { e.preventDefault(); setAsked(true) } }
  return (
    <Panel title="Search">
      <input className={kit.input} type="search" aria-label="Search docs, customers and issues" placeholder="Search, then Tab to ask" value={query} onChange={(e) => { setQuery(e.target.value); setAsked(false) }} onKeyDown={key} />
      {hits.length > 0 && !asked && <Button size="sm" variant="secondary" onClick={() => setAsked(true)}>Ask about these results</Button>}
      <Collapse open={asked}><p className={kit.tile} aria-live="polite">{answer.text}</p></Collapse>
      {['Docs', 'Customers', 'Issues'].map((g) => { const list = hits.filter((h) => h.group === g); return list.length ? <section key={g} aria-label={g}><h4 className={kit.muted}>{g}</h4><AnimatedList items={list} getKey={(h) => h.title}>{(h) => <div className={kit.item}>{asked && <Pill tone="accent">{hits.indexOf(h) + 1}</Pill>}<span>{h.title}</span></div>}</AnimatedList></section> : null })}
      {query && !hits.length && <p className={kit.muted} role="status">No results.</p>}
    </Panel>
  )
}
