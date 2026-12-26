'use client'
import { motion } from 'motion/react'
import { useId, useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { Collapse, kit, Step } from '../../components/kit/kit'
import { Select } from '../../components/inputs/select/select'

export type DocGroup = { title: string; pages: { id: string; title: string; headings: string[] }[] }
const sample: DocGroup[] = [{ title: 'Start', pages: [{ id: 'install', title: 'Installation', headings: ['Requirements', 'Add the registry', 'First component'] }, { id: 'theme', title: 'Theming', headings: ['Tokens', 'Accents'] }] }, { title: 'Guides', pages: [{ id: 'motion', title: 'Motion', headings: ['Presets', 'Reduced motion'] }, { id: 'a11y', title: 'Accessibility', headings: ['Keyboard', 'Announcements'] }] }]

/** Docs layout with a filtering nav tree, version switcher and on-this-page outline. */
export function DocsSidebar({ groups = sample }: { groups?: DocGroup[] }) {
  const uid = useId()
  const pages = groups.flatMap((g) => g.pages)
  const [id, setId] = useState(pages[0].id)
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<string[]>([])
  const [version, setVersion] = useState('v1')
  const [heading, setHeading] = useState(0)
  const page = pages.find((p) => p.id === id)!
  return (
    <div className={kit.split} style={{ ['--split-b' as string]: '3fr' }}>
      <nav aria-label="Documentation" className={kit.panel}>
        <Select label="Version" value={version} onValueChange={setVersion} options={[{ value: 'v1', label: 'Version 1' }, { value: 'v0', label: 'Version 0 (old)' }]} />
        <input className={kit.input} type="search" aria-label="Filter pages" placeholder="Filter pages" value={query} onChange={(e) => setQuery(e.target.value)} />
        {groups.map((g) => {
          const found = g.pages.filter((p) => p.title.toLowerCase().includes(query.toLowerCase()))
          if (!found.length) return null
          const open = !!query || !closed.includes(g.title)
          return (
            <div key={g.title}>
              <button type="button" className={`${kit.bare} ${kit.muted}`} aria-expanded={open} onClick={() => setClosed(open ? [...closed, g.title] : closed.filter((x) => x !== g.title))}>{g.title}</button>
              <Collapse open={open}><ul className={kit.list}>{found.map((p) => <li key={p.id}><button type="button" className={kit.choice} aria-current={p.id === id ? 'page' : undefined} onClick={() => { setId(p.id); setHeading(0) }}>{p.title}</button></li>)}</ul></Collapse>
            </div>
          )
        })}
      </nav>
      <article className={kit.panel}>
        <Step id={id + version}>
          <h3 className={kit.title}>{page.title}</h3>
          <ul className={kit.list} aria-label="On this page">{page.headings.map((h, i) => <li key={h} style={{ position: 'relative', paddingInlineStart: 'var(--space-3)' }}>{heading === i && <motion.span layoutId={`${uid}-h`} transition={transitions.layout} style={{ position: 'absolute', insetBlock: 0, left: 0, width: 'var(--space-1)', background: 'var(--accent)', borderRadius: 'var(--radius-pill)' }} />}<button type="button" className={kit.bare} aria-current={heading === i ? 'location' : undefined} onClick={() => setHeading(i)}>{h}</button></li>)}</ul>
          <h4 className={kit.heading}>{page.headings[heading]}</h4>
          <p className={kit.secondary}>Sample documentation for {page.headings[heading].toLowerCase()} in {version}.</p>
        </Step>
      </article>
    </div>
  )
}
