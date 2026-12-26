'use client'
import { Reorder } from 'motion/react'
import { useState } from 'react'
import { Collapse, kit, Panel, Row } from '../../components/kit/kit'
import { WorkspaceSwitcher } from '../../components/navigation/workspace-switcher/workspace-switcher'
import { Button } from '../../components/actions/button/button'

const projects: Record<string, string[]> = { Website: ['Home page', 'Pricing'], Product: ['Editor', 'Billing'], Research: ['Interviews'] }

/** Workspace switcher, live search, draggable favourites and inline projects. */
export function WorkspaceSidebar() {
  const [favs, setFavs] = useState(['Roadmap', 'Design review', 'Launch plan'])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string[]>(['Website'])
  const match = (s: string) => s.toLowerCase().includes(query.toLowerCase())
  const move = (i: number) => { const next = [...favs]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setFavs(next) }
  return (
    <Panel style={{ maxWidth: 'var(--width-popover)' }}>
      <WorkspaceSwitcher />
      <input className={kit.input} type="search" aria-label="Search sidebar" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
      <nav aria-label="Favourites" className={kit.stack}>
        <span className={kit.muted}>Favourites</span>
        <Reorder.Group axis="y" values={favs} onReorder={setFavs} className={kit.list}>
          {favs.map((f, i) => <Reorder.Item key={f} value={f} className={kit.item} style={{ cursor: 'grab', display: match(f) ? undefined : 'none' }}><span className={kit.grow}>{f}</span><Button size="sm" variant="ghost" iconOnly disabled={!i} aria-label={`Move ${f} up`} onClick={() => move(i)}>↑</Button></Reorder.Item>)}
        </Reorder.Group>
      </nav>
      <nav aria-label="Projects" className={kit.stack}>
        <span className={kit.muted}>Projects</span>
        {Object.entries(projects).filter(([p, pages]) => match(p) || pages.some(match)).map(([p, pages]) => (
          <div key={p}>
            <button type="button" className={kit.choice} aria-expanded={open.includes(p) || !!query} onClick={() => setOpen(open.includes(p) ? open.filter((x) => x !== p) : [...open, p])}>{p}</button>
            <Collapse open={open.includes(p) || !!query}><ul className={kit.list}>{pages.filter((x) => match(x) || match(p)).map((x) => <li key={x}><Row style={{ paddingInlineStart: 'var(--space-6)' }}>{x}</Row></li>)}</ul></Collapse>
          </div>
        ))}
      </nav>
    </Panel>
  )
}
