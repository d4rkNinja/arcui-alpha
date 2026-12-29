import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, BookOpen, Bookmark, Boxes, ChartNoAxesCombined, ChevronRight, Component, Layers, LayoutTemplate, Menu, PanelsTopLeft, Sparkles, X } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import { SearchField } from '../components/inputs/search-field/search-field'
import { GlideHighlight } from '../design-system/motion/indicator'
import { iconSize } from '../design-system/tokens/tokens'
import { items, type Item } from '../examples/catalog'
import { ItemPage } from './item-page'
import s from './docs.module.css'

const savedKey = 'ui-system-saved-items'
const groups = [
  { title: 'Components', icon: Component, entries: items.filter(i => i.kind === 'component' && i.category !== 'ai') },
  { title: 'Blocks', icon: Boxes, entries: items.filter(i => i.kind === 'block' && !['screens', 'ai'].includes(i.category)) },
  { title: 'Screens', icon: PanelsTopLeft, entries: items.filter(i => i.category === 'screens') },
  { title: 'AI', icon: Sparkles, entries: items.filter(i => i.category === 'ai') },
  { title: 'Charts', icon: ChartNoAxesCombined, entries: items.filter(i => i.kind === 'chart') },
  { title: 'Templates', icon: LayoutTemplate, entries: items.filter(i => i.kind === 'template') },
]

function LibraryNav({ name, saved, close }: { name: string; saved: string[]; close: () => void }) {
  const [filter, setFilter] = useState('')
  const nav = useRef<HTMLElement>(null)
  const query = filter.trim().toLowerCase()
  const results = items.filter(i => (i.title + ' ' + i.category).toLowerCase().includes(query))
  useEffect(() => {
    const pane = nav.current
    const link = pane?.querySelector<HTMLElement>('[aria-current="page"]')
    const list = link?.parentElement
    if (list && link && !query) {
      list.scrollTop = Math.max(0, link.offsetTop - list.clientHeight / 2)
    }
  }, [name, query])
  function list(entries: Item[]) {
    return <div className={s.libraryLinks}>
      <GlideHighlight selector="a:focus-visible" hover="a" className={s.navHighlight} />
      {entries.map(i => <a key={i.name} aria-current={i.name === name ? 'page' : undefined} href={`#/item/${i.name}`} onClick={close}>{i.title}</a>)}
    </div>
  }
  return (
    <nav ref={nav} className={s.libraryNav} aria-label="Library">
      <div className={s.search}><SearchField label="Filter library" placeholder="Search library" value={filter} onValueChange={setFilter} /></div>
      {query ? results.length ? list(results) : <p role="status">No matching items</p> : <>
        <details>
          <summary><Bookmark />Saved<span>{saved.length}</span><ChevronRight /></summary>
          {saved.length ? list(items.filter(i => saved.includes(i.name))) : <p>Save an item to find it here.</p>}
        </details>
        <a href="#/components"><Component />All components</a>
        <hr />
        <a href="#/getting-started"><BookOpen />Documentation</a>
        {groups.map(({ title, icon: Icon, entries }) => (
          <details key={title} open={entries.some(i => i.name === name)}>
            <summary><Icon />{title}<span>{entries.length}</span><ChevronRight /></summary>
            {list(entries)}
          </details>
        ))}
      </>}
    </nav>
  )
}

export function Library({ name, tools }: { name: string; tools: ReactNode }) {
  const [notice, setNotice] = useState(true)
  const [menu, setMenu] = useState(false)
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(savedKey) ?? '[]')
      return items.filter(i => Array.isArray(stored) && stored.includes(i.name)).map(i => i.name)
    } catch { return [] }
  })
  const toggle = () => {
    const next = saved.includes(name) ? saved.filter(id => id !== name) : [...saved, name]
    setSaved(next)
    try { localStorage.setItem(savedKey, JSON.stringify(next)) } catch { /* Session only when storage is unavailable. */ }
  }
  return (
    <div className={s.library} onKeyDown={event => { if (event.key === 'Escape') setMenu(false) }}>
      {notice && <div className={s.announcement}>
        <a href="#/ai-library"><Sparkles size={iconSize.sm} />New AI components<span>Explore the library</span><ArrowRight size={iconSize.sm} /></a>
        <Button variant="ghost" iconOnly size="sm" aria-label="Dismiss announcement" onClick={() => setNotice(false)}><X size={iconSize.sm} /></Button>
      </div>}
      <header className={s.libraryHeader}>
        <div>
          <Button className={s.menuToggle} size="sm" iconOnly variant="ghost" aria-expanded={menu} aria-label="Toggle library" onClick={() => setMenu(!menu)}>
            {menu ? <X size={iconSize.md} /> : <Menu size={iconSize.md} />}
          </Button>
          <a className={s.brand} href="#/"><Layers size={iconSize.lg} />UI System</a>
          {tools}
        </div>
      </header>
      <div className={s.libraryBody} data-open={menu}>
        <LibraryNav key={name} name={name} saved={saved} close={() => setMenu(false)} />
        <main className={s.reader}>
          <ItemPage name={name} saved={saved.includes(name)} toggle={toggle} />
        </main>
      </div>
    </div>
  )
}
